import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { VouchersUsados } from "@/components/ContratosVendidos";
import { somarVouchers, somarVouchersResumo, type UnitData } from "@/data/dashboardData";
// @ts-expect-error módulo JS do servidor
import { resumirVendas } from "../../../server/vendas.js";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");

describe("vouchers nas vendas", () => {
  const venda = (voucher: string | null, o: Record<string, unknown> = {}, item: Record<string, unknown> = {}) => ({
    idBranch: 5, saleSource: 1, registrationKind: "enrollment",
    saleItens: [{ item: "WG REDE | 169,90", idMembership: 9, saleValue: 25, valueNextMonth: 169.9, discount: 144.9, voucher, ...item }],
    ...o,
  });

  it("conta os contratos com voucher, junta maiúsculas e minúsculas e deixa de fora a recorrência", () => {
    const u = Object.values(resumirVendas([
      venda("CUPOMTESTE"), venda("cupomteste"), venda("OUTROCUPOM", {}, { saleValue: 109, valueNextMonth: 109, discount: 20 }),
      venda(null),
      venda("CUPOMTESTE", { saleSource: 11 }), // recorrência automática: não conta
      venda("CUPOMDIARIA", {}, { idMembership: null, item: "DIARIA", saleValue: 15 }), // item avulso, sem contrato: não conta
    ]))[0] as { vouchersUsados: unknown[]; vouchersResumo: number[] };
    expect(u.vouchersUsados).toEqual([["CUPOMTESTE", 2, 50, 339.8, 289.8], ["OUTROCUPOM", 1, 109, 109, 20]]);
    expect(u.vouchersResumo).toEqual([3, 159, 448.8, 309.8, 2]);
  });

  it("mês sem nenhum voucher grava lista vazia (e não some)", () => {
    const u = Object.values(resumirVendas([venda(null)]))[0] as { vouchersUsados: unknown[]; vouchersResumo: number[] };
    expect(u.vouchersUsados).toEqual([]);
    expect(u.vouchersResumo).toEqual([0, 0, 0, 0, 0]);
  });

  it("a rede soma o mesmo código das unidades", () => {
    const us = [
      { vouchersUsados: [["CUPOMTESTE", 10, 250, 1699, 1449], ["TERCEIRO", 2, 200, 200, 0]], vouchersResumo: [12, 450, 1899, 1449, 2] },
      { vouchersUsados: [["CUPOMTESTE", 5, 125, 849.5, 724.5]], vouchersResumo: [5, 125, 849.5, 724.5, 1] },
      {},
    ] as Pick<UnitData, "vouchersUsados" | "vouchersResumo">[];
    expect(somarVouchers(us)).toEqual([["CUPOMTESTE", 15, 375, 2548.5, 2173.5], ["TERCEIRO", 2, 200, 200, 0]]);
    expect(somarVouchersResumo(us)).toEqual([17, 575, 2748.5, 2173.5, 3]);
  });

  it("mostra os vouchers, a parte das vendas e os valores", () => {
    const total = {
      vendasContratos: 100,
      vouchersUsados: [["CUPOMTESTE", 20, 500, 3398, 2898], ["OUTROCUPOM", 5, 545, 545, 100]],
      vouchersResumo: [25, 1045, 3943, 2998, 2],
    } as unknown as UnitData;
    const h = limpo(renderToString(<VouchersUsados total={total} monthLabel="Novembro de 2026" partial={false} unitLabel="Rede" />));
    expect(h).toContain("Vouchers usados");
    expect(h).toContain("CUPOMTESTE");
    expect(h).toContain("1º");
    expect(h).toContain("20 vendas");
    expect(h).toContain("25%");
    expect(h).toMatch(/R\$\s3\.943/);
  });

  it("explica quando o mês ainda não tem vouchers e quando não houve nenhum", () => {
    const antes = limpo(renderToString(<VouchersUsados total={{} as UnitData} monthLabel="Out" partial={false} unitLabel="Rede" />));
    expect(antes).toContain("próxima atualização");
    const nenhum = limpo(renderToString(<VouchersUsados total={{ vouchersUsados: [], vouchersResumo: [0, 0, 0, 0, 0] } as unknown as UnitData} monthLabel="Out" partial={false} unitLabel="Rede" />));
    expect(nenhum).toContain("Nenhum contrato foi vendido com voucher");
  });
});
