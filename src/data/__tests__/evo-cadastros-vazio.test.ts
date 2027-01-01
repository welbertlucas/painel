import { describe, it, expect, vi } from "vitest";

// No dia 1º de madrugada o EVO responde o relatório de cadastros sem conteúdo (204)
vi.mock("../../../server/evo.js", () => ({
  evoBuffer: async () => Buffer.alloc(0),
  fetchAll: async () => [],
  hojeBR: () => "2026-03-01",
}));

// @ts-expect-error módulo JS do servidor
const { linhasDoMes } = await import("../../../server/prospects.js");

describe("relatório de cadastros vazio", () => {
  it("no mês em andamento vale como nenhum cadastro", async () => {
    expect(await linhasDoMes("2026-03", "2026-03-01")).toEqual([]);
  });
  it("em mês fechado é erro, para não zerar o que já está gravado", async () => {
    await expect(linhasDoMes("2026-02", "2026-02-28")).rejects.toThrow("vazio");
  });
});
