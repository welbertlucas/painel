import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { anexarOntem, montarFoto } from "../../../server/fotoDiaria.js";
import { quadroDesdeOntem } from "@/data/desdeOntem";
import { DesdeOntem, comLinhaDeOntem, linhasDeOntem } from "@/components/executiva/DesdeOntem";
import type { KpiSpec } from "@/components/kpi/KpiGrid";
import type { UnitData } from "@/data/dashboardData";
import type { MonthView } from "@/data/kpiView";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");
/** O formato de moeda usa espaço que não quebra entre "R$" e o número. */
const esp = (t: string | undefined) => t?.replace(/\u00a0/g, " ");
// 05/12 às 01h (Brasília) = 04h UTC: a carga desta madrugada
const geradoHoje = "2026-12-05T04:00:00.000Z";

describe("foto de ontem na consolidação (servidor)", () => {
  const foto = { mes: "2026-12", dia: "2026-12-04", dados: "2026-12-04", units: { A: { recebimento: 100 }, B: { recebimento: 50 } } };
  const corrente = () => ({ month: "2026-12", generatedAt: geradoHoje, units: [{ name: "A", recebimento: 130 }, { name: "B" }, { name: "C", ontem: { dia: "x" } }] });

  it("põe a foto de ontem em cada unidade que a tem e tira das outras", () => {
    const c = corrente();
    expect(anexarOntem(c, foto, "2026-12-05")).toBe(2);
    expect(c.units[0]).toMatchObject({ ontem: { dia: "2026-12-04", recebimento: 100 } });
    expect(c.units[2]).not.toHaveProperty("ontem");
  });

  it("não compara dois dias como se fossem um: EVO que falhou hoje, foto feita com dados velhos, outro mês ou sem foto", () => {
    const velho = { ...corrente(), generatedAt: "2026-12-04T04:00:00.000Z" };
    expect(anexarOntem(velho, foto, "2026-12-05")).toBe(0);
    expect(anexarOntem(corrente(), { ...foto, dados: "2026-12-03" }, "2026-12-05")).toBe(0);
    expect(anexarOntem(corrente(), { ...foto, mes: "2026-11", dia: "2026-11-30" }, "2026-12-01")).toBe(0);
    expect(anexarOntem(corrente(), null, "2026-12-05")).toBe(0);
    // foto antiga, sem a marca `dados`: vale
    const { dados: _d, ...antiga } = foto;
    expect(anexarOntem(corrente(), antiga, "2026-12-05")).toBe(2);
  });

  it("a foto guarda os alunos ativos, as partes do Total de Vendas e o dia dos dados", () => {
    const f = montarFoto({ month: "2026-12", generatedAt: geradoHoje, units: [{ name: "A", ativosFim: 900, vendasManuais: 10, vendasRecorrentes: 20, vendasOnlineContratos: 5 }] }, "2026-12-05");
    expect(f.dados).toBe("2026-12-05");
    expect(f.units.A).toEqual({ ativosFim: 900, vendasManuais: 10, vendasRecorrentes: 20, vendasOnlineContratos: 5 });
  });
});

describe("quadro do desde ontem", () => {
  const ontemA = { dia: "2026-12-04", faturamento: 999, vendasManuais: 600, vendasRecorrentes: 300, vendasOnlineContratos: 100, recebimento: 800, vendasOnline: 100, cancelados: 3, oportunidades: 20, conversoes: 5, inadimplentes: 10, inadimplenciaPerc: 10, pagantes: 100, aVencer: 50, naoRenovados: 10, ativosFim: 1000, cartaoAbertas: 7 };
  const a = { name: "A", faturamento: 1200, faturamentoTitulos: 1100, recebimento: 900, vendasOnline: 130, cancelados: 5, oportunidades: 26, conversoes: 6, inadimplentes: 9, inadimplenciaPerc: 9, pagantes: 100, aVencer: 50, naoRenovados: 12, ativosFim: 1002, cobrancas: { falhas: 0, recuperadas: 0, abertas: 9, valorAberto: 0, valorRecuperado: 0 }, ontem: ontemA } as unknown as UnitData;
  const b = { name: "B", faturamento: 10, recebimento: 10 } as unknown as UnitData;

  it("o que entrou no dia: hoje menos a foto, com o faturamento pela mesma conta do painel", () => {
    const q = quadroDesdeOntem([a, b])!;
    expect(q.dia).toBe("2026-12-04");
    expect(q.doDia).toEqual({ faturamento: 200, recebimento: 100, vendasOnline: 30, cancelados: 2, conversoes: 1, oportunidades: 6 });
    expect([q.unidades, q.esperadas]).toEqual([1, 2]);
  });

  it("números de nível: inadimplência e cartões caem é melhor; ativos e renovação sobem é melhor", () => {
    const q = quadroDesdeOntem([a])!;
    expect(q.niveis.map((n) => [n.chave, n.antes, n.agora, n.situacao])).toEqual([
      ["inadimplencia", 10, 9, "melhorou"],
      ["ativos", 1000, 1002, "melhorou"],
      ["cartoes", 7, 9, "piorou"],
      ["renovacao", 80, 76, "piorou"],
    ]);
  });

  it("foto antiga (sem ativos nem as partes do Total de Vendas): some o que não dá para comparar", () => {
    const { ativosFim: _x, vendasManuais: _m, vendasRecorrentes: _r, vendasOnlineContratos: _o, ...antiga } = ontemA;
    const q = quadroDesdeOntem([{ ...a, ontem: antiga } as UnitData])!;
    expect(q.doDia.faturamento).toBeNull();
    expect(q.niveis.map((n) => n.chave)).toEqual(["inadimplencia", "cartoes", "renovacao"]);
  });

  it("inadimplência pela conta do cartão: média simples das unidades, não o total de inadimplentes sobre o total de pagantes", () => {
    const grande = { ...a, name: "G", pagantes: 900, inadimplentes: 90, inadimplenciaPerc: 10, ontem: { ...ontemA, pagantes: 900, inadimplentes: 99, inadimplenciaPerc: 11 } } as unknown as UnitData;
    const pequena = { ...a, name: "P", pagantes: 100, inadimplentes: 30, inadimplenciaPerc: 30, ontem: { ...ontemA, pagantes: 100, inadimplentes: 30, inadimplenciaPerc: 30 } } as unknown as UnitData;
    const n = quadroDesdeOntem([grande, pequena])!.niveis.find((x) => x.chave === "inadimplencia")!;
    // média simples: (11 + 30) / 2 = 20,5 → (10 + 30) / 2 = 20; ponderada daria 12,9 → 12
    expect([n.antes, n.agora, n.situacao]).toEqual([20.5, 20, "melhorou"]);
  });

  it("foto sem a porcentagem de inadimplência: não compara a inadimplência", () => {
    const { inadimplenciaPerc: _p, ...semPerc } = ontemA;
    expect(quadroDesdeOntem([{ ...a, ontem: semPerc } as UnitData])!.niveis.map((n) => n.chave)).not.toContain("inadimplencia");
  });

  it("sem foto de ontem, nada", () => {
    expect(quadroDesdeOntem([b])).toBeNull();
  });

  it("linhas dos cartões e resumo do topo", () => {
    const q = quadroDesdeOntem([a, b]);
    const l = linhasDeOntem(q);
    expect(esp(l.Faturamento?.text)).toBe("ontem (04/12): +R$ 200");
    expect(l.Churn?.text).toBe("ontem (04/12): +2 cancelamentos");
    expect(l["Conversão de cadastros"]?.text).toBe("ontem (04/12): 1 conversão, 6 cadastros");
    const spec = comLinhaDeOntem({ title: "Faturamento", kind: "flow", pick: () => 0, fmt: String, extra: [{ text: "antes", tone: "neutral" }] }, l.Faturamento) as KpiSpec;
    expect((spec.extra as (v: MonthView) => { text: string }[])({} as MonthView).map((d) => esp(d.text))).toEqual(["antes", "ontem (04/12): +R$ 200"]);
    // inadimplência e renovação: etiqueta no próprio cartão, colorida mesmo no mês em andamento
    expect(l["Inadimplência"]).toEqual({ text: "−1,0 p.p. vs. ontem", tone: "good", manterTom: true });
    expect(l["Renovação"]).toEqual({ text: "−4,0 p.p. vs. ontem", tone: "bad", manterTom: true });
    // a linha do topo fica só com o que não tem cartão no Overview
    const h = limpo(renderToString(<DesdeOntem quadro={q} />));
    expect(h).toContain("Desde ontem (04/12)");
    expect(h).toMatch(/Alunos ativos .*1\.002.*\+2/);
    expect(h).toMatch(/Cartões recusados em aberto .*9.*\+2/);
    expect(h).not.toContain("Inadimplência");
    expect(h).not.toContain("Renovação<");
    expect(h).toContain("Soma de 1 de 2 unidades");
    expect(renderToString(<DesdeOntem quadro={null} />)).toBe("");
  });

  it("taxa igual a ontem vira etiqueta neutra; sem número solto nem soma parcial, a linha do topo some", () => {
    const igual = { ...a, inadimplentes: 10, inadimplenciaPerc: 10, naoRenovados: 10, cobrancas: undefined, ativosFim: undefined } as unknown as UnitData;
    const q = quadroDesdeOntem([igual])!;
    expect(q.niveis.map((n) => n.chave)).toEqual(["inadimplencia", "renovacao"]);
    expect(linhasDeOntem(q)["Inadimplência"]).toEqual({ text: "igual a ontem", tone: "neutral", manterTom: true });
    expect(renderToString(<DesdeOntem quadro={q} />)).toBe("");
  });
});
