// Estudos de ponto > Preço das concorrentes: contas da tela e do PDF (sem React). Os preços vêm do servidor (server/precosRedes.js),
// lidos toda semana dos sites das próprias redes. Pedido do dono, 30/11/2026.
import type { Geometria } from "@/lib/estudoPonto";

export interface PlanoRede { nome: string; mensal: number; promo: number | null; promoTexto: string | null; fidelidade: number | null }
export interface UnidadeRede { id: string; rede: string; nome: string; cidade: string | null; uf: string | null; c: [number, number]; km: number; planos: PlanoRede[]; prevenda?: boolean; url?: string; /** Posição achada pelo endereço (a rede não publica latitude e longitude). */ aprox?: boolean }
export interface RedeLida { id: string; rede: string; site: string; em: string | null; total: number }
export interface RespostaPrecos { redes: RedeLida[]; unidades: UnidadeRede[] }

/** Raio (km) que cobre a área de deslocamento a partir do ponto, para pedir ao servidor só as unidades por perto (até 40 km). */
export function raioDaArea(c: [number, number], g: Geometria) {
  const pols = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let mx = 0;
  for (const p of pols) for (const [lng, lat] of p[0]) mx = Math.max(mx, Math.hypot((lat - c[0]) * 110.6, (lng - c[1]) * 111.32 * Math.cos((c[0] * Math.PI) / 180)));
  return Math.min(40, Math.ceil((mx + 0.5) * 10) / 10);
}

/** Menor mensalidade cheia da unidade (o plano de entrada, sem a promoção do começo). */
export const menorMensal = (u: Pick<UnidadeRede, "planos">) => Math.min(...u.planos.map((p) => p.mensal));
/** Maior mensalidade cheia da unidade (o plano mais completo). */
export const maiorMensal = (u: Pick<UnidadeRede, "planos">) => Math.max(...u.planos.map((p) => p.mensal));
/** A promoção de entrada mais barata da unidade, curta ("R$ 49,90 no 1º mês"), ou null. */
export function promoDeEntrada(u: Pick<UnidadeRede, "planos">) {
  const p = u.planos.filter((x) => x.promo != null).sort((a, b) => a.promo! - b.promo!)[0];
  return p ? textoDaPromo(p) : null;
}
/** A promoção de entrada em texto: "R$ 9,90 no 1º mês", "1º mês grátis" ou "grátis: pague em março" (sem repetir "grátis" quando a rede já diz). */
function textoDaPromo(p: Pick<PlanoRede, "promo" | "promoTexto">) {
  const t = p.promoTexto?.toLowerCase() ?? "";
  if (p.promo === 0) return !t ? "grátis" : /gr[aá]tis/.test(t) ? t : `grátis: ${t}`;
  return `${reais(p.promo!)}${t ? ` ${t}` : ""}`;
}
/** Planos do mais barato para o mais caro. */
export const planosOrdenados = (u: Pick<UnidadeRede, "planos">) => u.planos.slice().sort((a, b) => a.mensal - b.mensal);

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const reais = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "R$ 129,90 (R$ 99,90 nos 2 primeiros meses)" ou "R$ 129,90". */
export const textoDoPlano = (p: PlanoRede) => `${reais(p.mensal)}${p.promo != null ? ` (${textoDaPromo(p)})` : ""}`;

export interface ResumoPrecos {
  unidades: number; redes: string[]; menor: number | null; maior: number | null; mediana: number | null;
  /** Unidades com a menor mensalidade abaixo, igual ou acima do ticket (só com ticket). */
  abaixo: number; iguais: number; acima: number; comPromo: number; prevenda: number;
}
/** Resumo das unidades da área: faixa da menor mensalidade de cada uma e a posição do ticket da World Gym nessa faixa. */
export function resumoPrecos(itens: UnidadeRede[], ticket: number | null): ResumoPrecos {
  const menores = itens.map(menorMensal);
  const t = ticket ?? null;
  return {
    unidades: itens.length, redes: [...new Set(itens.map((u) => u.rede))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    menor: menores.length ? Math.min(...menores) : null, maior: menores.length ? Math.max(...menores) : null, mediana: mediana(menores),
    abaixo: t == null ? 0 : menores.filter((v) => v < t - 0.5).length, iguais: t == null ? 0 : menores.filter((v) => Math.abs(v - t) <= 0.5).length, acima: t == null ? 0 : menores.filter((v) => v > t + 0.5).length,
    comPromo: itens.filter((u) => u.planos.some((p) => p.promo != null)).length, prevenda: itens.filter((u) => u.prevenda).length,
  };
}

/** Unidades das redes dentro da área (as de fora ficam de fora da tela e do PDF), das mais perto para as mais longe. */
export const unidadesNaArea = (res: RespostaPrecos | null, dentro: (lat: number, lng: number) => boolean) =>
  (res?.unidades ?? []).filter((u) => dentro(u.c[0], u.c[1])).sort((a, b) => a.km - b.km);

/** Data mais antiga das leituras das redes (para avisar quando o dado está velho). */
export function leituraMaisAntiga(redes: RedeLida[]) {
  const ds = redes.map((r) => r.em).filter((x): x is string => !!x).sort();
  return ds[0] ?? null;
}
const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

/** Frase de leitura da seção (tela e PDF). */
export function leituraPrecos(itens: UnidadeRede[], res: RespostaPrecos, ticket: number | null, rotuloArea: string) {
  const lidas = res.redes.filter((r) => r.em);
  if (!lidas.length) return "Os preços das redes ainda não foram lidos. A primeira leitura roda na próxima quarta-feira.";
  if (!itens.length) return `Nenhuma unidade ${lidas.length === 1 ? `da ${lidas[0].rede}` : `das ${lidas.length} redes acompanhadas`} fica ${rotuloArea}.`;
  const r = resumoPrecos(itens, ticket);
  // o valor do meio só ajuda com 4 unidades ou mais e quando fica entre o menor e o maior
  const meio = r.unidades >= 4 && r.mediana != null && r.mediana > r.menor! + 0.5 && r.mediana < r.maior! - 0.5 ? ` (valor do meio: ${reais(r.mediana)})` : "";
  const faixa = r.menor === r.maior ? `${reais(r.menor!)}` : `de ${reais(r.menor!)} a ${reais(r.maior!)}${meio}`;
  const partes = [`${r.unidades === 1 ? "Uma unidade" : `${r.unidades} unidades`} ${r.redes.length === 1 ? `da ${r.redes[0]}` : `de ${r.redes.length} redes (${r.redes.join(", ")})`} ${r.unidades === 1 ? "fica" : "ficam"} ${rotuloArea}. O plano mais barato de cada uma custa ${faixa} por mês, sem contar a promoção do começo.`];
  if (ticket != null) {
    const un = (n: number) => (n === 1 ? "1 unidade" : `${n} unidades`);
    const pos = r.acima === r.unidades ? "abaixo do plano mais barato de todas elas" : r.abaixo === r.unidades ? "acima do plano mais barato de todas elas"
      : r.iguais === r.unidades ? "igual ao plano mais barato de todas elas"
      : [r.abaixo ? `acima do plano mais barato de ${un(r.abaixo)}` : "", r.iguais ? `igual ao de ${un(r.iguais)}` : "", r.acima ? `abaixo do de ${un(r.acima)}` : ""].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " e $1");
    partes.push(`O ticket sugerido para a World Gym, ${reais(ticket)}, fica ${pos}.`);
  }
  if (r.comPromo) partes.push(`${r.comPromo === r.unidades ? (r.unidades === 1 ? "Ela está" : "Todas estão") : r.comPromo === 1 ? "Uma está" : `${r.comPromo} estão`} com promoção de entrada na data da leitura.`);
  if (r.prevenda) partes.push(`${r.prevenda === 1 ? "Uma está" : `${r.prevenda} estão`} em pré-venda (ainda não abriu).`);
  return partes.join(" ");
}

/** Rodapé com a fonte e a data de leitura de cada rede. */
export function fontePrecos(res: RespostaPrecos) {
  const lidas = res.redes.filter((r) => r.em);
  const datas = [...new Set(lidas.map((r) => r.em!).sort().map(data))];
  const falta = res.redes.filter((r) => !r.em).map((r) => r.rede);
  return `Fonte: sites das próprias redes (${lidas.map((r) => r.site).join(", ")}), ${datas.length === 1 ? `lidos em ${datas[0]}` : `lidos entre ${datas[0]} e ${datas[datas.length - 1]}`}.`
    + " Preço de tabela publicado na internet: não inclui convênios, planos corporativos nem a negociação no balcão."
    + (falta.length ? ` Sem leitura: ${falta.join(", ")}.` : "");
}
