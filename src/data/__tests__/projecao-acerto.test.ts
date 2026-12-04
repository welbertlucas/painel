import { afterEach, describe, expect, it } from "vitest";
import { dashboardData } from "@/data/dashboardData";
import { acertoDaPrevisao } from "@/data/projecaoMes";
import { month, unit } from "@/data/__tests__/helpers";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { FaturamentoProjecao } from "@/components/FaturamentoProjecao";

afterEach(() => { dashboardData.length = 0; });

// Total de vendas por semana (dias 1–7, 8–14, 15–21, 22–28, 29 em diante). Mês "normal": metade vendida até o dia 14, 3/4 até o dia 21.
const normal = [25, 25, 25, 25, 0];
const sem = (v: number[]) => v.map((totalVendas) => ({ totalVendas })) as never;
const mesCom = (ym: string, v: number[]) => month(ym, [unit("A", { faturamento: 100, semanas: sem(v) }), unit("B", { faturamento: 100, semanas: sem(v) })]);

describe("projetado × realizado", () => {
  it("refaz a previsão dos meses fechados nos dias 14 e 21 e mede o erro contra o fechamento", () => {
    dashboardData.push(
      mesCom("2026-05", normal), mesCom("2026-06", normal), mesCom("2026-07", normal), mesCom("2026-08", normal), mesCom("2026-09", normal),
      mesCom("2026-10", [30, 30, 20, 20, 0]), // vendeu mais cedo que o normal: a previsão exagera
    );
    const r = acertoDaPrevisao("2026-11", "A");
    // maio não tem meses anteriores para comparar: fica de fora
    expect(r.map((l) => l.mes)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10"]);
    const out = r.at(-1)!;
    expect(out.real).toBe(100);
    expect(out.previsoes[0]).toMatchObject({ dia: 14 });
    expect(out.previsoes[0].valor).toBeCloseTo(120); // 60 vendidos ÷ 50% = 120
    expect(out.previsoes[0].erroPct).toBeCloseTo(20);
    expect(out.previsoes[1].valor).toBeCloseTo(106.667, 2); // 80 ÷ 75%
    expect(r[3].previsoes.map((p) => p.erroPct)).toEqual([0, 0]); // setembro seguiu a curva normal
  });

  it("na rede, soma as unidades e compara com o faturamento total do mês", () => {
    dashboardData.push(mesCom("2026-08", normal), mesCom("2026-09", normal), mesCom("2026-10", [30, 30, 20, 20, 0]));
    const r = acertoDaPrevisao("2026-11", null);
    expect(r.at(-1)!.real).toBe(200);
    expect(r.at(-1)!.previsoes[0].valor).toBeCloseTo(240);
  });

  it("sem vendas por semana, não mostra nada", () => {
    dashboardData.push(month("2026-10", [unit("A")]));
    expect(acertoDaPrevisao("2026-11", "A")).toEqual([]);
  });
});

describe("cartão da previsão", () => {
  it("mostra embaixo quanto a previsão acertou nos meses passados", () => {
    dashboardData.push(mesCom("2026-08", normal), mesCom("2026-09", normal), mesCom("2026-10", [30, 30, 20, 20, 0]));
    const total = unit("A", { faturamento: 60 });
    const html = renderToString(createElement(FaturamentoProjecao, { total, month: "2026-11", partial: true, unit: "A", atualizadoEm: "2026-11-15T09:00:00Z" })).replace(/<!-- -->/g, "");
    expect(html).toContain("Quanto a previsão acertou nos meses passados");
    expect(html).toContain("Previsão no dia 14");
    expect(html).toContain("(+20,0%)");
  });
});
