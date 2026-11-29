import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { cartoesUnidadesMeta, gruposDeAlertas, kpisDoMes, kpisDosAnuncios, ordenarUnidadesMeta, porObjetivo, variacao } from "@/data/marketingPainel";
import type { Anuncio, Campanha, FotoCampanhas } from "@/data/campanhas";

// Números INVENTADOS; nomes de unidade genéricos.
const r = (investimento: number, leads: number, conversas: number, x: object = {}) => ({ investimento, impressoes: 1000, cliques: 10, leads, conversas, ...x });
const FOTO = {
  geradoEm: "2026-11-29T10:00:00Z", campanhas: [], erros: [],
  meses: {
    "2026-10": { geradoEm: "", erros: [], unidades: { "Unidade A": r(1000, 50, 50), "Unidade B": r(500, 10, 0) } },
    "2026-11": { geradoEm: "", erros: [], unidades: { "Unidade A": r(1200, 60, 60, { compras: 4 }), "Unidade B": r(600, 5, 5), "Unidade C": r(300, 0, 0) } },
  },
} as unknown as FotoCampanhas;
const camp = (x: Partial<Campanha>): Campanha => ({ id: "1", unidade: "Unidade A", conta: "c", nome: "C", objetivo: "OUTCOME_ENGAGEMENT", inicio: null, fim: null, orcamentoDiario: null, gasto7d: 0, impressoes7d: 0, cliques7d: 0, leads7d: 0, conversas7d: 0, ...x });
const an = (x: Partial<Anuncio>): Anuncio => ({ id: "a", unidade: "Unidade A", conta: "c", nome: "AD", campanha: "C", gasto30d: 0, impressoes30d: 0, cliques30d: 0, leads30d: 0, conversas30d: 0, imagem: null, ...x } as Anuncio);

describe("marketing: contas das abas Campanhas e Anúncios", () => {
  it("números do mês com a variação contra o anterior", () => {
    const k = kpisDoMes(FOTO, "2026-11", null, () => undefined)!;
    expect(k).toMatchObject({ investido: 2100, investidoAnt: 1500, contatos: 130, contatosAnt: 110, compras: 4 });
    expect(k.custo).toBeCloseTo(2100 / 130);
    expect(variacao(k.investido, k.investidoAnt)).toBeCloseTo(40);
    expect(variacao(10, null)).toBeNull();
    expect(kpisDoMes(FOTO, "2026-09", null, () => undefined)).toBeNull();
  });
  it("cartões por unidade, média da rede e ordem", () => {
    const { cartoes, media } = cartoesUnidadesMeta(FOTO, "2026-11", () => undefined);
    expect(cartoes.map((c) => c.nome).sort()).toEqual(["Unidade A", "Unidade B", "Unidade C"]);
    expect(media).toBeCloseTo(1800 / 130); // a C (sem contato) fica fora da média
    expect(cartoes.find((c) => c.nome === "Unidade C")).toMatchObject({ contatos: 0, custo: null, investimentoAnt: null });
    expect(ordenarUnidadesMeta(cartoes, "investido").map((c) => c.nome)).toEqual(["Unidade A", "Unidade B", "Unidade C"]);
    expect(ordenarUnidadesMeta(cartoes, "custo")[0].nome).toBe("Unidade A");
    expect(ordenarUnidadesMeta(cartoes, "contatos").at(-1)!.nome).toBe("Unidade C");
  });
  it("alertas agrupados por tipo: crítico primeiro, depois os mais numerosos", () => {
    const a = (titulo: string, quem: string, gravidade: "critico" | "atencao" = "atencao") => ({ titulo, quem, gravidade, fato: "f", acao: "a" });
    const g = gruposDeAlertas([a("Pixel", "A"), a("Pixel", "B"), a("Pixel", "B"), a("Sem campanha", "C", "critico"), a("Custo alto", "A")]);
    expect(g.map((x) => [x.titulo, x.n, x.critico])).toEqual([["Sem campanha", 1, true], ["Pixel", 3, false], ["Custo alto", 1, false]]);
    expect(g[1].unidades).toEqual(["A", "B"]);
  });
  it("aba Anúncios: números do topo e resumo por objetivo", () => {
    const cs = [camp({ gasto7d: 200, leads7d: 10, conversas7d: 10 }), camp({ id: "2", objetivo: "OUTCOME_SALES", gasto7d: 300 }), camp({ id: "3", gasto7d: 100, conversas7d: 5 })];
    const as = [an({ gasto30d: 100, conversas30d: 20, nome: "Barato" }), an({ id: "b", gasto30d: 100, conversas30d: 5 }), an({ id: "c", gasto30d: 50, conversas30d: 2 }), an({ id: "d", gasto30d: 80 })];
    const k = kpisDosAnuncios(cs, as);
    expect(k).toMatchObject({ campanhas: 3, investido7d: 600, contatos7d: 25, anuncios: 4, comContato: 3, menorCusto: { valor: 5, nome: "Barato" } });
    const o = porObjetivo(cs);
    expect(o.map((g) => [g.objetivo, g.n, g.gasto, g.contatos])).toEqual([["OUTCOME_ENGAGEMENT", 2, 300, 25], ["OUTCOME_SALES", 1, 300, 0]]);
    expect(o[1].custo).toBeNull();
  });
  it("faixa de números: item com clique vira botão com a dica; sem clique, não", async () => {
    const { FaixaKpi } = await import("@/components/FaixaKpi");
    const html = renderToString(createElement(FaixaKpi, { rotulo: "x", itens: [{ id: "a", rotulo: "Inaugurações", valor: "4", aoClicar: () => {}, dicaClique: "Ver as inaugurações" }, { id: "b", rotulo: "Outro", valor: "1" }] }));
    expect(html).toContain("<button");
    expect(html).toContain("Ver as inaugurações");
    expect(html.match(/<button/g)).toHaveLength(1);
  });
  it("as telas novas não quebram antes de carregar", async () => {
    const { FaixaMeta, UnidadesMeta } = await import("@/components/marketing/PainelMeta");
    const { FaixaAnuncios, ObjetivosCampanhas } = await import("@/components/marketing/PainelAnuncios");
    expect(renderToString(createElement(FaixaMeta, { unit: null, month: "2026-11" }))).toBe("");
    expect(renderToString(createElement(UnidadesMeta, { unit: null, month: "2026-11" }))).toContain("Carregando");
    expect(renderToString(createElement(UnidadesMeta, { unit: "Unidade A", month: "2026-11" }))).toBe("");
    expect(renderToString(createElement(FaixaAnuncios, { unit: null }))).toBe("");
    expect(renderToString(createElement(ObjetivosCampanhas, { unit: null }))).toContain("Carregando");
  });
});
