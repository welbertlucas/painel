import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo do servidor sem tipos
import { coortesDevedores } from "../../../server/cobrancas.js";
import { CobrancasRecusa, historicoRecuperacao } from "@/components/CobrancasRecusa";
import type { UnitData } from "@/data/dashboardData";

const c = (recuperadas: number, abertas: number, valorRecuperado: number, valorAberto: number) =>
  ({ falhas: recuperadas + abertas, recuperadas, abertas, valorRecuperado, valorAberto });

describe("cobranças pelo vencimento original", () => {
  it("põe a dívida paga depois no mês em que venceu, não no do pagamento", () => {
    const r = coortesDevedores([
      { debtStatus: "paid", debtAmount: 100, originalDueDate: "2026-10-27", dueDate: "2026-11-30" },
      { debtStatus: "open", debtAmount: 50, originalDueDate: "2026-11-05", dueDate: "2026-11-05" },
      { debtStatus: "canceled", debtAmount: 70, originalDueDate: "2026-11-05" },
      { debtStatus: "paid", debtAmount: 10, originalDueDate: "2026-08-01", dueDate: "2026-11-01" },
    ], ["2026-10", "2026-11"]);
    expect(r["2026-10"]).toEqual(c(1, 0, 100, 0));
    expect(r["2026-11"]).toEqual(c(0, 1, 0, 50));
  });

  it("monta o histórico até o mês escolhido e marca os que ainda recebem", () => {
    const meses = ["2026-09", "2026-10", "2026-11", "2026-12"].map((month) => ({ month, c: c(1, 1, 10, 10) }));
    const h = historicoRecuperacao(meses, "2026-11", "2026-12-28");
    expect(h.map((x) => [x.mes, x.recebendo])).toEqual([["2026-09", false], ["2026-10", false], ["2026-11", true]]);
  });

  it("mostra quantidade e valor recuperados; sem o cálculo novo, não mostra percentual", () => {
    const antiga = c(9, 1, 900, 100);
    const card = (total: unknown) => renderToString(<CobrancasRecusa total={total as UnitData} monthLabel="nov" partial={false} unitLabel="Rede" />);
    const nova = card({ cobrancas: antiga, cobrancasCoorte: c(3, 1, 600, 400) });
    expect(nova).toContain("75,0%");
    expect(nova).toContain("60,0%");
    const velha = card({ cobrancas: antiga });
    expect(velha).not.toContain("90,0%");
    expect(velha).toContain("—");
  });
});
