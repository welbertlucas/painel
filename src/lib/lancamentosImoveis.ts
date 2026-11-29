// Lançamentos imobiliários perto do ponto (Estudos de ponto): filtro da área de 10 min e resumo (sem React). Pedido do dono, 29/11/2026.
// Os lançamentos vêm da cidade inteira (server/lancamentosImoveis.js); aqui ficam só os de dentro da área.

export interface Lancamento {
  id: string; nome: string; preco: number; area: number | null; bairro: string | null; c: [number, number] | null;
  /** Dia em que entrou no ZAP (AAAA-MM-DD). */ desde: string | null; url: string | null;
}
export interface RespostaLancamentos {
  cidade?: string; uf?: string; em: string | null; lancamentos: Lancamento[]; total: number;
  estado?: "rodando" | "pronta" | "falhou"; busca?: string; semSaldo?: boolean; renovaEm?: string | null; semCidade?: boolean;
}
export interface LancamentoNaArea extends Lancamento { km: number; recente: boolean }

/** Quantos lançamentos entram na página do PDF. */
export const MAX_LANCAMENTOS_PDF = 15;
/** "Recente": entrou no ZAP nos últimos 12 meses. */
export const MESES_RECENTE = 12;

const kmEntre = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

/** Os lançamentos de dentro da área, do mais perto para o mais longe. Os sem posição no mapa não entram (`semLocal` conta quantos). */
export function lancamentosNaArea(lancs: Lancamento[], { c, dentro, agora = Date.now() }: { c: [number, number]; dentro: (lat: number, lng: number) => boolean; agora?: number }) {
  const corte = agora - MESES_RECENTE * 30.44 * 864e5;
  const semLocal = lancs.filter((l) => !l.c).length;
  const itens: LancamentoNaArea[] = lancs.filter((l): l is Lancamento & { c: [number, number] } => !!l.c && dentro(l.c[0], l.c[1]))
    .map((l) => ({ ...l, km: Math.round(kmEntre(c, l.c) * 10) / 10, recente: !!l.desde && Date.parse(l.desde) >= corte }))
    .sort((a, b) => a.km - b.km);
  return { itens, semLocal };
}

const milReais = (x: number) => (x >= 1e6 ? `R$ ${(x / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} milhão${x >= 2e6 ? "ões" : ""}`.replace("milhãoões", "milhões") : `R$ ${Math.round(x / 1000).toLocaleString("pt-BR")} mil`);
export const precoCurto = milReais;

/** Frase do resumo (tela e PDF). */
export function resumoDosLancamentos(r: Pick<RespostaLancamentos, "cidade" | "em" | "total" | "semCidade">, itens: LancamentoNaArea[]) {
  if (r.semCidade) return "Não deu para saber a cidade do ponto, então os lançamentos não foram buscados.";
  const data = r.em ? new Date(r.em).toLocaleDateString("pt-BR") : "";
  if (!itens.length) return `Nenhum lançamento à venda na área de 10 minutos do ponto (${r.total} na cidade de ${r.cidade}, busca de ${data}).`;
  const precos = itens.map((i) => i.preco).sort((a, b) => a - b);
  const recentes = itens.filter((i) => i.recente).length;
  return `${itens.length} ${itens.length === 1 ? "lançamento" : "lançamentos"} à venda na área de 10 minutos do ponto (de ${r.total} na cidade de ${r.cidade}), `
    + `${precos.length === 1 ? `a partir de ${milReais(precos[0])}` : `com preço inicial de ${milReais(precos[0])} a ${milReais(precos[precos.length - 1])}`}`
    + `${recentes ? `; ${recentes} ${recentes === 1 ? "entrou" : "entraram"} no ZAP nos últimos 12 meses` : ""}. Prédio novo é gente nova morando na região nos próximos anos (busca de ${data}).`;
}
export const NOTA_LANCAMENTOS = "Lançamentos (prédios novos e na planta) à venda no ZAP Imóveis / Viva Real, na cidade inteira; aqui só os da área de 10 minutos. O ZAP não informa quantos apartamentos cada prédio tem nem a data de entrega: a conta é em lançamentos. Preço inicial anunciado. Guardado por 30 dias.";
