// Modalidades procuradas na cidade (Estudos de ponto): junta os termos por modalidade, compara com a oferta das concorrentes da área e
// marca as oportunidades (sem React). Os termos são os de server/modalidadesCidade.js (TERMOS); o teste confere que batem.

export interface RespostaModalidades {
  cidade?: string; uf?: string; em: string | null; moradores?: number | null;
  termos: Record<string, { buscas: number; tendencia: "subindo" | "estável" | "caindo" | null }>;
  estado?: "rodando" | "pronta" | "falhou" | "adiada" | "nao-reconhecida"; busca?: string;
  adiada?: boolean; tentarEm?: string; semSaldo?: boolean; renovaEm?: string | null; semCidade?: boolean; naoReconhecida?: boolean;
}
/** `servico`: o id da modalidade nas concorrentes (ROTULO_SERVICO); null quando o Atlas não mede a oferta (Hyrox). */
export const MODALIDADES: { id: string; rotulo: string; termos: string[]; servico: string | null; aviso?: string }[] = [
  { id: "lutas", rotulo: "Lutas", termos: ["muay thai", "jiu jitsu", "boxe", "aula de luta"], servico: "lutas", aviso: "inclui quem procura escola de luta" },
  { id: "pilates", rotulo: "Pilates", termos: ["pilates", "aula de pilates", "studio de pilates"], servico: "pilates" },
  { id: "cross", rotulo: "Cross", termos: ["crossfit", "cross training"], servico: "cross" },
  { id: "natacao", rotulo: "Natação / hidroginástica", termos: ["natação", "aula de natação", "hidroginástica"], servico: "natacao", aviso: "depende de piscina; inclui escola de natação infantil" },
  { id: "bike", rotulo: "Bike / spinning", termos: ["spinning", "aula de spinning", "bike indoor"], servico: "bike" },
  { id: "danca", rotulo: "Dança", termos: ["aula de dança", "zumba", "fitdance", "ritmos"], servico: "danca" },
  { id: "hyrox", rotulo: "Hyrox", termos: ["hyrox", "treino hyrox", "academia hyrox"], servico: null, aviso: "a oferta nas concorrentes não é medida" },
  { id: "yoga", rotulo: "Yoga", termos: ["yoga", "aula de yoga"], servico: "yoga" },
  { id: "funcional", rotulo: "Funcional", termos: ["treino funcional", "funcional"], servico: "funcional" },
  { id: "coletivas", rotulo: "Aulas coletivas / ginástica", termos: ["aulas coletivas", "ginástica"], servico: "coletivas" },
];
export const TERMOS_REFERENCIA = ["academia", "musculação", "academia 24 horas"];
/** Até esta parte das concorrentes consultadas oferecendo, a oferta conta como "pouca". */
export const POUCA_OFERTA = 0.15;
/** Entre as N modalidades mais procuradas é que se procura oportunidade. */
export const TOPO = 4;
/** Somando as modalidades, menos que isto por mês: volumes baixos demais para uma leitura firme. */
export const VOLUME_BAIXO = 500;
/** "Em alta" só com volume que importe (ginástica, 320 buscas subindo, é mais ginástica artística que aula de academia). */
export const EM_ALTA_MINIMO = 500;

export interface LinhaModalidade {
  id: string; rotulo: string; buscas: number; porMil: number | null; tendencia: "subindo" | "estável" | "caindo" | null;
  oferta: { n: number; de: number } | null; oportunidade: boolean; emAlta: boolean; aviso?: string;
}

/**
 * Tabela das modalidades, da mais procurada para a menos. `oferta`: quantas concorrentes consultadas oferecem cada modalidade (resumoServicos);
 * null quando os horários e serviços da área ainda não foram buscados.
 */
export function tabelaDeModalidades(r: Pick<RespostaModalidades, "termos" | "moradores">, oferta: { consultadas: number; porServico: Record<string, number> } | null): LinhaModalidade[] {
  const linhas = MODALIDADES.map((m) => {
    const ts = m.termos.map((t) => r.termos[t]).filter(Boolean);
    const buscas = ts.reduce((a, t) => a + t.buscas, 0);
    // tendência: a do termo mais buscado da modalidade
    const principal = ts.reduce<(typeof ts)[number] | null>((a, t) => (!a || t.buscas > a.buscas ? t : a), null);
    return {
      id: m.id, rotulo: m.rotulo, buscas, porMil: r.moradores ? Math.round((buscas / r.moradores) * 1000 * 10) / 10 : null, tendencia: principal?.buscas ? principal.tendencia : null,
      oferta: m.servico && oferta && oferta.consultadas > 0 ? { n: oferta.porServico[m.servico] ?? 0, de: oferta.consultadas } : null,
      oportunidade: false, emAlta: false, ...(m.aviso ? { aviso: m.aviso } : {}),
    };
  }).sort((a, b) => b.buscas - a.buscas);
  linhas.forEach((l, i) => {
    l.oportunidade = i < TOPO && l.buscas > 0 && !!l.oferta && l.oferta.n / l.oferta.de <= POUCA_OFERTA;
    l.emAlta = l.tendencia === "subindo" && l.buscas >= EM_ALTA_MINIMO;
  });
  return linhas;
}

const num = (x: number) => x.toLocaleString("pt-BR");
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** Frases de leitura da tabela (tela e PDF). */
export function leituraDeModalidades(r: Pick<RespostaModalidades, "cidade" | "em" | "termos" | "moradores">, linhas: LinhaModalidade[]): string[] {
  const total = linhas.reduce((a, l) => a + l.buscas, 0);
  const data = r.em ? new Date(r.em).toLocaleDateString("pt-BR") : "";
  const t: string[] = [];
  const topo = linhas.filter((l) => l.buscas > 0).slice(0, 3).map((l) => `${l.rotulo.toLowerCase()} (${num(l.buscas)})`);
  t.push(`Em ${r.cidade}, as modalidades mais buscadas no Google por mês são ${lista(topo)}${r.termos.academia ? `; a palavra "academia" tem ${num(r.termos.academia.buscas)} buscas por mês` : ""} (média dos últimos 12 meses, busca de ${data}).`);
  const op = linhas.filter((l) => l.oportunidade);
  if (op.length) t.push(`Oportunidade: ${lista(op.map((l) => l.rotulo.toLowerCase()))} ${op.length === 1 ? "está" : "estão"} entre as mais procuradas e com pouca oferta encontrada nas concorrentes da área.`);
  const alta = linhas.filter((l) => l.emAlta);
  if (alta.length) t.push(`Em alta: ${lista(alta.map((l) => l.rotulo.toLowerCase()))} (procura subindo no último ano).`);
  if (total < VOLUME_BAIXO) t.push(`Os volumes desta cidade são baixos (${num(total)} buscas por mês somando as modalidades) e o Google arredonda números pequenos: a leitura serve só como indicação.`);
  return t;
}
export const NOTA_MODALIDADES = "Buscas por mês no Google da cidade inteira (o Google não divulga por bairro), somando os jeitos de buscar de cada modalidade; mostram interesse, não matrícula garantida. \"Oferta\" é o que foi encontrado nas concorrentes mais próximas (nome, site e Google): nem toda academia mostra as modalidades, então pouca oferta quer dizer pouca oferta encontrada. Fonte: Planejador de Palavras-chave do Google Ads, lido pela Apify; moradores: Censo 2022 (IBGE).";
