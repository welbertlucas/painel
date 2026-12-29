import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error módulo JS do servidor
import { unitMonth, hojeBR } from "../../../server/evo.js";
import { mergeEvo } from "@/data/dashboardData";
import { month, unit } from "./helpers";

const titulo = (o: Record<string, unknown>) => ({ ammount: 100, ammountPaid: 0, idMemberPayer: 1, cancellationDate: null, chargeDate: null, ...o });

function evoComTitulos(vencendo: unknown[], pagos: unknown[] = []) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes("dueDateStart") ? vencendo : pagos), { status: 200 })));
}

beforeEach(() => { process.env.EVO_DNS = "x"; process.env.EVO_TOKEN = "y"; });
afterEach(() => vi.unstubAllGlobals());

describe("unitMonth: faturamento só do que já venceu", () => {
  const titulos = [
    titulo({ idMemberPayer: 1, dueDate: "2026-11-02T00:00:00", chargeDate: "2026-11-02T10:00:00", ammountPaid: 100 }),
    titulo({ idMemberPayer: 2, dueDate: "2026-11-03T00:00:00" }), // venceu e não pagou: inadimplente
    titulo({ idMemberPayer: 3, dueDate: "2026-11-05T00:00:00" }), // vence hoje: conta no faturamento, ainda não é atraso
    titulo({ idMemberPayer: 4, dueDate: "2026-11-20T00:00:00", ammount: 300 }), // ainda vai vencer: só na previsão
  ];

  it("no mês em andamento separa faturamento (até hoje) da previsão (mês inteiro)", async () => {
    evoComTitulos(titulos);
    const r = await unitMonth(5, "2026-11", "2026-11-05");
    expect(r.faturamento).toBe(300);
    expect(r.previsaoFaturamento).toBe(600);
    expect(r.pagantes).toBe(2); // 1 e 2 (o título de hoje ainda não está em atraso)
    expect(r.inadimplentes).toBe(1);
  });

  it("em mês fechado faturamento e previsão são iguais", async () => {
    evoComTitulos(titulos);
    const r = await unitMonth(5, "2026-11", "2026-12-10");
    expect(r.faturamento).toBe(600);
    expect(r.previsaoFaturamento).toBe(600);
  });

  it("cobrança de saldo devedor fica fora do faturamento, mas a inadimplência continua olhando para ela", async () => {
    evoComTitulos([
      titulo({ idMemberPayer: 1, dueDate: "2026-11-02T00:00:00", chargeDate: "2026-11-02T10:00:00", ammountPaid: 100 }),
      titulo({ idMemberPayer: 2, dueDate: "2026-11-03T00:00:00", ammount: 80, source: "Outstanding balance charge" }),
    ]);
    const r = await unitMonth(5, "2026-11", "2026-11-05");
    expect(r.faturamento).toBe(100);
    expect(r.previsaoFaturamento).toBe(100);
    expect(r.titulosVencidos).toBe(1);
    expect(r.inadimplentes).toBe(1); // quem ficou devendo continua inadimplente
  });

  it("hojeBR usa o horário de Brasília", () => {
    expect(hojeBR(Date.parse("2026-11-06T02:00:00Z"))).toBe("2026-11-05");
  });
});

describe("unitMonth: recebimento é o dinheiro que cai no mês, como no EVO", () => {
  const pago = (o: Record<string, unknown>) => titulo({ status: { name: "received" }, paymentType: { name: "Credit card" }, ammountPaid: 97, ...o });
  const caixa = [
    pago({ chargeDate: "2026-10-05T10:00:00", receivingDate: "2026-11-04T00:00:00" }), // vendido no mês anterior, cai neste
    pago({ paymentType: { name: "Pix" }, ammountPaid: 100, chargeDate: "2026-11-02T10:00:00", receivingDate: "2026-11-02T00:00:00" }),
    pago({ paymentType: { name: "Deposit" }, ammountPaid: 40, idMemberPayer: null, receivingDate: "2026-11-02T00:00:00" }), // lançado sem aluno (transferência entre contas): não é pagamento de cliente
    pago({ paymentType: { name: "Sales credit" }, receivingDate: "2026-11-03T00:00:00" }), // crédito do aluno: não é dinheiro novo
    pago({ receivingDate: "2026-11-20T00:00:00" }), // ainda vai cair
    pago({ cancellationDate: "2026-11-02", receivingDate: "2026-11-02T00:00:00" }),
    pago({ status: { name: "open" }, receivingDate: "2026-11-02T00:00:00" }),
  ];

  it("soma até hoje, sem crédito, cancelado nem em aberto", async () => {
    evoComTitulos([], caixa);
    const r = await unitMonth(5, "2026-11", "2026-11-05");
    expect(r.recebimento).toBe(197);
    expect(r.titulosPagos).toBe(2);
    expect(r.baseRecebimento).toBe(1);
    expect(r.semanas[0].recebimento).toBe(197);
    const urls = vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes("receivingDateStart=2026-11-01&receivingDateEnd=2026-11-05"))).toBe(true);
  });
});

describe("mergeEvo: previsão de faturamento", () => {
  it("traz a previsão por unidade e refaz o total", () => {
    const data = [month("2026-11", [unit("Gama"), unit("Itapoã")])];
    mergeEvo(data, [{ month: "2026-11", units: [
      { name: "Gama", faturamento: 10, recebimento: 1, previsaoFaturamento: 40 },
      { name: "Itapoã", faturamento: 20, recebimento: 1, previsaoFaturamento: 50 },
    ] }]);
    expect(data[0].total.faturamento).toBe(30);
    expect(data[0].total.previsaoFaturamento).toBe(90);
  });
});

describe("mergeEvo: um só faturamento (o Total de Vendas do EVO)", () => {
  it("o faturamento da unidade vira recepção + cartão recorrente + online; a previsão e o faturamento por títulos seguem guardados para a projeção", () => {
    const data = [month("2026-11", [unit("Gama"), unit("Itapoã")])];
    mergeEvo(data, [{ month: "2026-11", units: [
      { name: "Gama", faturamento: 174, recebimento: 150, previsaoFaturamento: 200, vendasManuais: 100, vendasRecorrentes: 50, vendasOnlineContratos: 11 },
      { name: "Itapoã", faturamento: 20, recebimento: 15, previsaoFaturamento: 30, vendasManuais: 5, vendasRecorrentes: 5, vendasOnlineContratos: 0 },
    ] }]);
    expect(data[0].units.map((u) => u.faturamento)).toEqual([161, 10]);
    expect(data[0].total.faturamento).toBe(171);
    expect(data[0].units.map((u) => [u.previsaoFaturamento, u.faturamentoTitulos])).toEqual([[200, 174], [30, 20]]);
    expect(data[0].total.previsaoFaturamento).toBe(230);
    expect(data[0].total.faturamentoTitulos).toBe(194); // o que já venceu pelos títulos: base de "o que ainda vai vencer" (230 - 194)
    expect(data[0].total.recebimento).toBe(165); // o recebimento não muda
  });

  it("sem vendas lidas no mês, ou lidas zeradas com cobrança existindo, fica a conta antiga dos títulos", () => {
    const data = [month("2024-05", [unit("Gama"), unit("Itapoã"), unit("Asa Norte")])];
    mergeEvo(data, [{ month: "2024-05", units: [
      { name: "Gama", faturamento: 90, recebimento: 80, previsaoFaturamento: 90 }, // mês antigo, sem vendas
      { name: "Itapoã", faturamento: 70, recebimento: 60, previsaoFaturamento: 70, vendasManuais: 0, vendasRecorrentes: 0, vendasOnlineContratos: 0 }, // vendas zeradas
      { name: "Asa Norte", faturamento: 0, recebimento: 0, previsaoFaturamento: 0, vendasManuais: 0, vendasRecorrentes: 0, vendasOnlineContratos: 0 }, // nada de nada
    ] }]);
    expect(data[0].units.map((u) => u.faturamento)).toEqual([90, 70, 100000]); // a unidade sem nada no EVO fica com o que a planilha tinha
    expect(data[0].units[0].previsaoFaturamento).toBe(90); // a previsão continua onde a conta antiga vale
  });
});
