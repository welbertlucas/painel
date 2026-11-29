// Marketing > Concorrência: tipos e agrupamentos da tela (sem React). O servidor está em server/anunciosConcorrentes.js. Pedido do dono, 29/11/2026.

export type Praca = "nacional" | "df" | "goiania" | "salvador";
export interface AnuncioConcorrente {
  pagina: string; rede: string | null; praca: Praca; nacional: boolean; titulo: string | null; texto: string; desde: string | null;
  precos: string[]; inauguracao: boolean; versoes: number; novo: boolean;
}
export interface PaginaMonitorada { nome: string; praca: Praca }
export interface RespostaConcorrencia { em: string | null; anuncios: AnuncioConcorrente[]; podeEditar: boolean; paginas?: PaginaMonitorada[] }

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
