// Contas das abas Campanhas e Anúncios no estilo da aba Instagram (pedido do dono, 29/11/2026): faixa de números do topo,
// um cartão por unidade, alertas agrupados por tipo, resumo dos anúncios e resumo por objetivo. Sem React.
import { type Anuncio, type Campanha, type FotoCampanhas, contatosDoAnuncio, investimentoDoMes, mesAnterior, nomeDoObjetivo, pctDoFaturamento } from "@/data/campanhas";

const contatosDe = (r: { leads: number; conversas: number } | null | undefined) => (r ? r.leads + r.conversas : 0);
const custo = (inv: number, contatos: number) => (contatos > 0 ? inv / contatos : null);

/** Números do mês escolhido e do mês anterior (para a variação). */
export function kpisDoMes(foto: FotoCampanhas | null | undefined, month: string, unit: string | null, faturamentoDe: (nome: string) => number | undefined) {
  const mes = foto?.meses?.[month];
  const inv = investimentoDoMes(mes, unit);
  if (!mes || !inv) return null;
  const ant = investimentoDoMes(foto?.meses?.[mesAnterior(month)], unit);
  const contatos = contatosDe(inv), contatosAnt = ant ? contatosDe(ant) : null;
  const compras = inv.compras ?? 0;
  return {
    investido: inv.investimento, investidoAnt: ant?.investimento ?? null,
    contatos, contatosAnt,
    custo: custo(inv.investimento, contatos), custoAnt: ant && contatosAnt != null ? custo(ant.investimento, contatosAnt) : null,
    pctFat: pctDoFaturamento(mes, unit, faturamentoDe),
    compras, custoVenda: compras > 0 ? inv.investimento / compras : null, temPixel: inv.compras != null,
  };
}

/** Variação em % (null sem base). */
export const variacao = (agora: number | null, antes: number | null) => (agora == null || antes == null || antes === 0 ? null : ((agora - antes) / antes) * 100);

export interface CartaoUnidadeMeta {
  nome: string; investimento: number; contatos: number; custo: number | null; compras: number; pct: number | null;
  investimentoAnt: number | null; custoAnt: number | null;
}
/** Um cartão por unidade com investimento no mês (sem a Institucional) e o custo médio por contato da rede. */
export function cartoesUnidadesMeta(foto: FotoCampanhas | null | undefined, month: string, faturamentoDe: (nome: string) => number | undefined) {
  const mes = foto?.meses?.[month];
  const ant = foto?.meses?.[mesAnterior(month)];
  const cartoes: CartaoUnidadeMeta[] = Object.entries(mes?.unidades ?? {})
    .filter(([n, v]) => n !== "Rede" && v.investimento > 0)
    .map(([nome, v]) => {
      const c = contatosDe(v), va = ant?.unidades?.[nome];
      return {
        nome, investimento: v.investimento, contatos: c, custo: custo(v.investimento, c), compras: v.compras ?? 0,
        pct: pctDoFaturamento(mes, nome, faturamentoDe),
        investimentoAnt: va ? va.investimento : null, custoAnt: va ? custo(va.investimento, contatosDe(va)) : null,
      };
    });
  const inv = cartoes.reduce((s, c) => s + (c.contatos > 0 ? c.investimento : 0), 0), cont = cartoes.reduce((s, c) => s + c.contatos, 0);
  return { cartoes, media: custo(inv, cont) };
}
export type OrdemUnidadesMeta = "investido" | "custo" | "contatos";
export const ROTULO_ORDEM_UNIDADES: Record<OrdemUnidadesMeta, string> = { investido: "Investido", custo: "Custo por contato", contatos: "Contatos" };
export function ordenarUnidadesMeta(cs: CartaoUnidadeMeta[], ordem: OrdemUnidadesMeta) {
  const xs = [...cs];
  if (ordem === "custo") return xs.sort((a, b) => (a.custo ?? Infinity) - (b.custo ?? Infinity));
  if (ordem === "contatos") return xs.sort((a, b) => b.contatos - a.contatos);
  return xs.sort((a, b) => b.investimento - a.investimento);
}

export interface AlertaDaTela { quem: string; gravidade: "critico" | "atencao"; titulo: string; fato: string; acao: string; campanha?: string }
/** Alertas agrupados por tipo: os com crítico primeiro, depois os mais numerosos. */
export function gruposDeAlertas(lista: AlertaDaTela[]) {
  const porTitulo = new Map<string, AlertaDaTela[]>();
  for (const a of lista) { if (!porTitulo.has(a.titulo)) porTitulo.set(a.titulo, []); porTitulo.get(a.titulo)!.push(a); }
  return [...porTitulo.entries()].map(([titulo, alertas]) => ({
    titulo, alertas, n: alertas.length, critico: alertas.some((a) => a.gravidade === "critico"),
    unidades: [...new Set(alertas.map((a) => a.quem))],
  })).sort((a, b) => Number(b.critico) - Number(a.critico) || b.n - a.n || a.titulo.localeCompare(b.titulo, "pt-BR"));
}

/** Números do topo da aba Anúncios: campanhas no ar (7 dias) e anúncios (30 dias). */
export function kpisDosAnuncios(campanhas: Campanha[], anuncios: Anuncio[], minContatos = 5) {
  const investido7d = campanhas.reduce((s, c) => s + c.gasto7d, 0);
  const contatos7d = campanhas.reduce((s, c) => s + c.leads7d + c.conversas7d, 0);
  const avaliados = anuncios.filter((a) => contatosDoAnuncio(a) >= minContatos).map((a) => ({ a, custo: a.gasto30d / contatosDoAnuncio(a) })).sort((x, y) => x.custo - y.custo);
  return {
    campanhas: campanhas.length, investido7d, contatos7d, custo7d: custo(investido7d, contatos7d),
    anuncios: anuncios.length, comContato: anuncios.filter((a) => contatosDoAnuncio(a) > 0).length,
    menorCusto: avaliados[0] ? { valor: avaliados[0].custo, nome: avaliados[0].a.nome, unidade: avaliados[0].a.unidade } : null,
  };
}

/** Campanhas no ar por objetivo (vendas, engajamento, tráfego...): quantas, quanto gastaram em 7 dias e o custo por contato. */
export function porObjetivo(campanhas: Campanha[]) {
  const m = new Map<string, { objetivo: string; rotulo: string; n: number; gasto: number; contatos: number }>();
  for (const c of campanhas) {
    const k = c.objetivo ?? "—";
    const g = m.get(k) ?? { objetivo: k, rotulo: nomeDoObjetivo(c.objetivo), n: 0, gasto: 0, contatos: 0 };
    g.n++; g.gasto += c.gasto7d; g.contatos += c.leads7d + c.conversas7d;
    m.set(k, g);
  }
  return [...m.values()].map((g) => ({ ...g, custo: custo(g.gasto, g.contatos) })).sort((a, b) => b.gasto - a.gasto);
}
