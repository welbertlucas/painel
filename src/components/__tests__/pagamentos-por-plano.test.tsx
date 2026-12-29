import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { somarFormasPorTipo } from "../../../server/pagamentos.js";
// @ts-expect-error módulo JS do servidor
import { tipoPorVenda } from "../../../server/vendas.js";
import { PagamentosPorPlano } from "@/components/unidades/PagamentosPorPlano";
import { pagamentosPorPlano } from "@/data/contratosAtivos";
import type { UnitData } from "@/data/dashboardData";

const cobranca = (idSale: number, forma: string, valor: number) => ({ idSale, idMemberPayer: 1, ammountPaid: valor, paymentType: { name: forma } });

describe("forma de pagamento por tipo de plano (servidor)", () => {
  const vendas = [
    { idSale: 1, saleItens: [{ idMembership: 7, item: "WG 30" }] },
    { idSale: 2, saleItens: [{ idMembership: 8, item: "WG LOCAL ANUAL" }] },
    { idSale: 3, saleItens: [{ item: "CAMISETA" }] },
  ];
  it("liga cada cobrança paga ao tipo do plano da venda e soma por forma", () => {
    const tipos = tipoPorVenda(vendas, new Map());
    const r = somarFormasPorTipo([cobranca(1, "Pix", 100), cobranca(1, "Credit card", 189.9), cobranca(1, "Credit card", 189.9), cobranca(2, "Cash", 50), cobranca(3, "Debit card", 40), cobranca(99, "Pix", 10)], tipos);
    expect(r["WG 30"]).toEqual({ "Pix e depósito": [1, 100], "Cartão de crédito": [2, 379.8] });
    expect(r["WG Local"]).toEqual({ Dinheiro: [1, 50] });
    expect(r["Produtos e taxas"]).toEqual({ "Cartão de débito": [1, 40] });
    expect(r["Sem plano identificado"]).toEqual({ "Pix e depósito": [1, 10] });
  });
  it("ignora cobrança não paga ou cancelada; conta lançada sem aluno entra, como no EVO", () => {
    const tipos = tipoPorVenda(vendas, new Map());
    const r = somarFormasPorTipo([cobranca(1, "Pix", 0), { ...cobranca(1, "Pix", 5), cancellationDate: "2026-12-01" }, { ...cobranca(1, "Pix", 5), idMemberPayer: null }], tipos);
    expect(Object.values(r)).toEqual([{ "Pix e depósito": [1, 5] }]);
  });
  it("não guarda nenhum dado de aluno", () => {
    const r = somarFormasPorTipo([cobranca(1, "Pix", 10)], tipoPorVenda(vendas, new Map()));
    expect(JSON.stringify(r)).not.toMatch(/idMember|payer|cpf|email/i);
  });
});

describe("forma de pagamento por tipo de plano (tela)", () => {
  const units = [
    { name: "Gama", pagamentosPorTipo: { "WG 30": { "Pix e depósito": [3, 300], "Cartão de crédito": [7, 1300] }, "WG Local": { Dinheiro: [1, 99] } } },
    { name: "Itapoã", pagamentosPorTipo: { "WG 30": { "Pix e depósito": [1, 100], Boleto: [1, 50] } } },
  ] as unknown as UnitData[];
  it("soma as unidades e põe o WG 30 primeiro", () => {
    const l = pagamentosPorPlano(units)!;
    expect(l.map((x) => x.tipo)).toEqual(["WG 30", "WG Local"]);
    expect(l[0]).toMatchObject({ cobrancas: 12, valor: 1750 });
    expect(l[0].formas[0]).toMatchObject({ forma: "Cartão de crédito", cobrancas: 7 });
  });
  it("com uma unidade em foco, só os números dela", () => {
    expect(pagamentosPorPlano(units, "Itapoã")!.map((x) => x.tipo)).toEqual(["WG 30"]);
  });
  it("mês sem o dado não mostra nada", () => {
    expect(pagamentosPorPlano([{ name: "Gama" } as UnitData])).toBeNull();
    expect(renderToString(<PagamentosPorPlano units={[{ name: "Gama" } as UnitData]} monthLabel="dezembro de 2026" />)).toBe("");
  });
  it("mostra a legenda das cinco formas, uma barra por tipo e só as formas com cobrança na tabela", () => {
    const html = renderToString(<PagamentosPorPlano units={units} monthLabel="dezembro de 2026" />).replace(/<!-- -->/g, "");
    for (const f of ["Cartão de crédito", "Cartão de débito", "Pix e depósito", "Dinheiro", "Outras"]) expect(html).toContain(f);
    expect(html).toContain("WG 30");
    expect(html).toContain("12 cobranças");
    expect(html).toContain("Ver cobranças e valores");
    expect(html).not.toContain("R$ 0,00");
  });
});
