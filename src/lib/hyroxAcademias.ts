// Cruzamento das academias parceiras do Hyrox (server/hyroxAcademias.js) com as concorrentes da área do ponto, pelo nome (sem React).
// Pedido do dono, 29/11/2026: a linha "Hyrox" das Modalidades procuradas passa de "não medido" para "X de Y".

export interface AcademiaHyrox { nome: string; cep: string | null; cidade: string | null; /** Distância da região (posição arredondada), não do ponto exato. */ km: number }
export interface RespostaHyrox {
  em: string | null; raioKm: number | null; academias: AcademiaHyrox[];
  estado?: "rodando" | "pronta" | "falhou"; busca?: string; semSaldo?: boolean; renovaEm?: string | null;
}

/** Palavras que não identificam a academia (tipo de negócio, razão social, ligação). */
const VAZIAS = new Set([
  "academia", "academias", "ltda", "me", "eireli", "epp", "sa", "centro", "de", "da", "do", "das", "dos", "e", "a", "o", "the",
  "treinamento", "ct", "gym", "fitness", "fit", "studio", "estudio", "training", "club", "clube", "unidade", "box", "hyrox", "sport", "sports",
]);
/** Palavras que sobram mas não bastam sozinhas para dizer que é a mesma academia. */
const GENERICAS = new Set(["crossfit", "cross", "brasil", "brasilia", "sul", "norte", "centro", "park"]);

const palavras = (nome: string) => nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ")
  .filter(Boolean).map((p) => (p === "cf" ? "crossfit" : p));
const nucleo = (nome: string) => palavras(nome).filter((p) => !VAZIAS.has(p));

/**
 * A mesma academia? Todas as palavras que identificam a de nome mais curto aparecem na outra, e pelo menos uma delas não é genérica
 * ("Health Sport Centro de Treinamento Ltda" = "Health Sport CT"; "Gama CF" = "CrossFit Gama"; "CrossFit Harpia" ≠ "CrossFit Gama").
 */
export function mesmaAcademia(a: string, b: string) {
  const [x, y] = [nucleo(a), nucleo(b)].sort((p, q) => p.length - q.length);
  if (!x.length || !x.some((p) => p.length >= 3 && !GENERICAS.has(p))) return false;
  const ys = new Set(y);
  return x.every((p) => ys.has(p));
}

/**
 * Oferta de Hyrox nas concorrentes da área: das `concorrentes` (as mesmas que entram na conta das outras modalidades), quantas são parceiras
 * do Hyrox; e as academias Hyrox da região que não estão entre elas (para conferir).
 */
export function ofertaHyrox(concorrentes: { nome: string }[], hyrox: AcademiaHyrox[]) {
  const usadas = new Set<number>();
  let n = 0;
  for (const c of concorrentes) {
    const i = hyrox.findIndex((h, k) => !usadas.has(k) && mesmaAcademia(c.nome, h.nome));
    if (i >= 0) { usadas.add(i); n++; }
  }
  return { n, de: concorrentes.length, naArea: hyrox.filter((_, k) => usadas.has(k)), foraDaArea: hyrox.filter((_, k) => !usadas.has(k)) };
}

/** Frase sobre as academias Hyrox da região, para a tela e o PDF. */
export function leituraHyrox(r: Pick<RespostaHyrox, "academias" | "raioKm">, o: ReturnType<typeof ofertaHyrox> | null) {
  const raio = r.raioKm ?? 25;
  if (!r.academias.length) return `O buscador oficial do Hyrox não tem nenhuma academia parceira num raio de ${raio} km desta região.`;
  const perto = r.academias[0];
  const base = `${r.academias.length} ${r.academias.length === 1 ? "academia parceira" : "academias parceiras"} do Hyrox num raio de ${raio} km; a mais perto é ${perto.nome} (cerca de ${perto.km.toLocaleString("pt-BR")} km).`;
  if (!o) return base;
  return o.n ? `${base} ${o.n === 1 ? "Uma delas está" : `${o.n} delas estão`} entre as concorrentes da área: ${o.naArea.map((h) => h.nome).join(", ")}.` : `${base} Nenhuma delas está entre as concorrentes da área.`;
}
export const NOTA_HYROX = "Hyrox: academias parceiras oficiais (buscador público do Hyrox), comparadas pelo nome com as concorrentes da área; quem oferece treino no estilo Hyrox sem ser parceira não aparece. Distâncias contadas da região (posição arredondada), aproximadas.";
