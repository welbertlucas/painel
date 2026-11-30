// Marketing > Concorrência: tipos e agrupamentos da tela (sem React). O servidor está em server/anunciosConcorrentes.js. Pedido do dono, 29/11/2026.

import type { InstagramConcorrencia } from "@/lib/instagramConcorrentes";

export type Praca = "nacional" | "df" | "goiania" | "salvador";
export interface AnuncioConcorrente {
  /** Números do anúncio e da página na Biblioteca de Anúncios (ausentes nas leituras antigas). */
  id?: string | null; paginaId?: string | null;
  pagina: string; rede: string | null; praca: Praca; nacional: boolean; titulo: string | null; texto: string; desde: string | null;
  precos: string[]; inauguracao: boolean; versoes: number; novo: boolean;
}
export interface PaginaMonitorada { nome: string; praca: Praca }
export interface RespostaConcorrencia { em: string | null; anuncios: AnuncioConcorrente[]; podeEditar: boolean; paginas?: PaginaMonitorada[]; instagram?: InstagramConcorrencia | null }

export const ROTULO_PRACA: Record<Praca, string> = { nacional: "Nacional", df: "DF e Entorno", goiania: "Goiânia", salvador: "Salvador" };

const recentes = (a: AnuncioConcorrente, b: AnuncioConcorrente) => Number(b.novo) - Number(a.novo) || (b.desde ?? "").localeCompare(a.desde ?? "");

/** Separa a tela em três blocos: inaugurações nas nossas praças, campanhas nacionais (por rede) e promoções locais (por praça). */
export function blocosDaConcorrencia(anuncios: AnuncioConcorrente[]) {
  const inauguracoes = anuncios.filter((a) => a.inauguracao && a.praca !== "nacional").sort(recentes);
  const inauguracoesFora = anuncios.filter((a) => a.inauguracao && a.praca === "nacional").length;
  const nacionais = new Map<string, AnuncioConcorrente[]>();
  for (const a of anuncios.filter((x) => x.nacional && x.praca === "nacional" && !x.inauguracao)) {
    const r = a.rede ?? a.pagina;
    if (!nacionais.has(r)) nacionais.set(r, []);
    nacionais.get(r)!.push(a);
  }
  const locais = new Map<Praca, AnuncioConcorrente[]>();
  for (const a of anuncios.filter((x) => !x.nacional && !x.inauguracao)) {
    if (!locais.has(a.praca)) locais.set(a.praca, []);
    locais.get(a.praca)!.push(a);
  }
  return {
    inauguracoes, inauguracoesFora,
    nacionais: [...nacionais.entries()].map(([rede, xs]) => ({ rede, anuncios: xs.sort(recentes) })).sort((a, b) => a.rede.localeCompare(b.rede)),
    locais: (["df", "goiania", "salvador"] as Praca[]).filter((p) => locais.has(p)).map((p) => ({ praca: p, anuncios: locais.get(p)!.sort((a, b) => a.pagina.localeCompare(b.pagina) || recentes(a, b)) })),
  };
}

/** Texto do anúncio com os preços destacados (para a tela: pedaços de texto e de preço). */
export function pedacosComPreco(texto: string): { t: string; preco: boolean }[] {
  const out: { t: string; preco: boolean }[] = [];
  const re = /R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?/g;
  let i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(texto))) { if (m.index > i) out.push({ t: texto.slice(i, m.index), preco: false }); out.push({ t: m[0], preco: true }); i = m.index + m[0].length; }
  if (i < texto.length) out.push({ t: texto.slice(i), preco: false });
  return out;
}

// ---------- Tela no estilo da aba Instagram (pedido do dono, 29/11/2026) ----------

/** Links para o original na Biblioteca de Anúncios da Meta (só números: nada vindo de fora entra no endereço sem conferir). */
const soNumero = (x: string | null | undefined) => (x && /^\d{5,25}$/.test(x) ? x : null);
export const linkDoAnuncio = (id: string | null | undefined) => (soNumero(id) ? `https://www.facebook.com/ads/library/?id=${soNumero(id)}` : null);
export const linkDaPagina = (paginaId: string | null | undefined) =>
  soNumero(paginaId) ? `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&view_all_page_id=${soNumero(paginaId)}` : null;

export type TipoOferta = "primeiro-mes" | "mes-gratis" | "matricula" | "experimental" | "pre-venda";
export const ROTULO_OFERTA: Record<TipoOferta, string> = {
  "primeiro-mes": "1º mês", "mes-gratis": "Mês grátis", matricula: "Matrícula isenta", experimental: "Aula experimental", "pre-venda": "Pré-venda",
};
const REGRAS_OFERTA: [TipoOferta, RegExp][] = [
  ["primeiro-mes", /(1[ºo°]|primeiro)\s*m[eê]s|primeira mensalidade/],
  ["mes-gratis", /m[eê]s(es)?\s+(de treino\s+)?gr[aá]tis|pague\s+\d+\s*(meses)?\s*(e|,)?\s*treine\s+\d+|ganh[ae]\s+(mais\s+)?\d+\s+m[eê]s/],
  ["matricula", /matr[ií]cula\s+(isenta|gr[aá]tis|zero|zerada)|isen[cç][aã]o\s+(total\s+)?(na|da|de)\s+matr[ií]cula|sem\s+(taxa\s+de\s+)?matr[ií]cula/],
  ["experimental", /aula\s+experimental|\d+\s+dias\s+gr[aá]tis|dia\s+gr[aá]tis|free\s*pass|experimente\s+(por|gr[aá]tis)/],
  ["pre-venda", /pr[eé][\s-]?venda|membro\s+fundador|founder/],
];
/** Tipos de oferta citados no anúncio (regras fixas pelo texto; o texto pode vir com letras "estilizadas"). */
export function ofertasDoTexto(texto: string): TipoOferta[] {
  const t = String(texto ?? "").normalize("NFKC").toLowerCase();
  return REGRAS_OFERTA.filter(([, re]) => re.test(t)).map(([tipo]) => tipo);
}
const valorDoPreco = (p: string) => Number(p.replace(/[^\d,]/g, "").replace(",", "."));
/** Valor citado que não é preço: "R$ 60 de cashback", "R$ 50 de desconto", "R$ 100 OFF", "R$ 30 de crédito/bônus". */
const NAO_EH_PRECO = /^\s*(de\s+)?(cashback|desconto|off\b|cr[eé]dito|b[oô]nus|brinde|economia)/i;
/** Menor preço citado no anúncio. Ignora valores abaixo de R$ 5 e os que são cashback, desconto, crédito ou bônus. */
export function menorPrecoDoAnuncio(a: Pick<AnuncioConcorrente, "precos"> & { texto?: string; titulo?: string | null }): number | null {
  let vs: number[];
  if (a.texto != null) {
    const t = `${a.titulo ?? ""} ${a.texto}`.normalize("NFKC");
    vs = [...t.matchAll(/R\$\s?(\d{1,3}(?:\.\d{3})*(?:,\d{2})?)/g)].filter((m) => !NAO_EH_PRECO.test(t.slice(m.index! + m[0].length, m.index! + m[0].length + 25))).map((m) => valorDoPreco(m[1]));
  } else vs = (a.precos ?? []).map(valorDoPreco);
  vs = vs.filter((v) => Number.isFinite(v) && v >= 5);
  return vs.length ? Math.min(...vs) : null;
}
export const reais = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));

export interface CartaoConcorrente {
  rede: string; anuncios: AnuncioConcorrente[]; n: number; novos: number; paginas: string[]; pracas: Praca[];
  menorPreco: number | null; ofertas: Partial<Record<TipoOferta, number>>; inauguracoes: number; maisRecente: string | null; paginaId: string | null;
}
const nomeDaRede = (a: AnuncioConcorrente) => a.rede ?? a.pagina;
/** Um cartão por rede (páginas da marca e das unidades juntas). */
export function cartoesDaConcorrencia(anuncios: AnuncioConcorrente[]): CartaoConcorrente[] {
  const porRede = new Map<string, AnuncioConcorrente[]>();
  for (const a of anuncios) { const r = nomeDaRede(a); if (!porRede.has(r)) porRede.set(r, []); porRede.get(r)!.push(a); }
  return [...porRede.entries()].map(([rede, xs]) => {
    const ofertas: Partial<Record<TipoOferta, number>> = {};
    for (const a of xs) for (const t of ofertasDoTexto(`${a.titulo ?? ""} ${a.texto}`)) ofertas[t] = (ofertas[t] ?? 0) + 1;
    const precos = xs.map(menorPrecoDoAnuncio).filter((v): v is number => v != null);
    const datas = xs.map((a) => a.desde).filter((d): d is string => !!d).sort();
    // o link da Biblioteca vai para a página com mais anúncios da rede
    const contaPag = new Map<string, number>();
    for (const a of xs) if (a.paginaId) contaPag.set(a.paginaId, (contaPag.get(a.paginaId) ?? 0) + 1);
    return {
      rede, anuncios: [...xs].sort(recentes), n: xs.length, novos: xs.filter((a) => a.novo).length,
      paginas: [...new Set(xs.map((a) => a.pagina))], pracas: [...new Set(xs.map((a) => a.praca))],
      menorPreco: precos.length ? Math.min(...precos) : null, ofertas,
      inauguracoes: xs.filter((a) => a.inauguracao && a.praca !== "nacional").length,
      maisRecente: datas.at(-1) ?? null, paginaId: [...contaPag.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    };
  });
}
export type OrdemConcorrentes = "anuncios" | "preco" | "recentes";
export const ROTULO_ORDEM_CONCORRENTES: Record<OrdemConcorrentes, string> = { anuncios: "Anúncios", preco: "Menor preço", recentes: "Mais recentes" };
export function ordenarCartoes(cs: CartaoConcorrente[], ordem: OrdemConcorrentes): CartaoConcorrente[] {
  const xs = [...cs];
  if (ordem === "preco") return xs.sort((a, b) => (a.menorPreco ?? Infinity) - (b.menorPreco ?? Infinity) || b.n - a.n);
  if (ordem === "recentes") return xs.sort((a, b) => (b.maisRecente ?? "").localeCompare(a.maisRecente ?? "") || b.n - a.n);
  return xs.sort((a, b) => b.n - a.n || a.rede.localeCompare(b.rede));
}

/** Números do topo. */
export function resumoDaConcorrencia(anuncios: AnuncioConcorrente[]) {
  const cs = cartoesDaConcorrencia(anuncios);
  const precos = cs.map((c) => c.menorPreco).filter((v): v is number => v != null);
  const menor = precos.length ? Math.min(...precos) : null;
  return {
    anuncios: anuncios.length, paginas: new Set(anuncios.map((a) => a.pagina)).size, redes: cs.length,
    inauguracoes: anuncios.filter((a) => a.inauguracao && a.praca !== "nacional").length,
    novos: anuncios.filter((a) => a.novo).length,
    menorEntrada: menor, redesNoMenor: cs.filter((c) => c.menorPreco === menor).map((c) => c.rede),
  };
}

/** Praças que aparecem nos anúncios (para os botões de filtro), na ordem da tela. */
export const pracasPresentes = (anuncios: AnuncioConcorrente[]) =>
  (["df", "goiania", "salvador"] as Praca[]).filter((p) => anuncios.some((a) => a.praca === p));
/** Filtro da tela: praça (as campanhas nacionais ficam fora quando se escolhe uma praça) e "só novos". */
export const filtrarAnuncios = (anuncios: AnuncioConcorrente[], praca: Praca | null, soNovos: boolean) =>
  anuncios.filter((a) => (!praca || a.praca === praca) && (!soNovos || a.novo));

/** Anúncios em destaque: inaugurações nas nossas praças primeiro, depois os mais recentes com preço. */
export function anunciosEmDestaque(anuncios: AnuncioConcorrente[], n = 6): AnuncioConcorrente[] {
  const inaug = anuncios.filter((a) => a.inauguracao && a.praca !== "nacional").sort(recentes);
  const comPreco = anuncios.filter((a) => !inaug.includes(a) && menorPrecoDoAnuncio(a) != null).sort(recentes);
  // uma por rede antes de repetir rede
  const out: AnuncioConcorrente[] = [];
  for (const lista of [inaug, comPreco]) for (const a of lista) if (out.length < n && !out.some((x) => nomeDaRede(x) === nomeDaRede(a))) out.push(a);
  for (const a of [...inaug, ...comPreco]) if (out.length < n && !out.includes(a)) out.push(a);
  return out;
}
