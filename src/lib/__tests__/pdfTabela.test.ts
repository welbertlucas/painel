import { describe, expect, it } from "vitest";
import { cortarParaCaber } from "@/lib/estudoPdf";

// Nomes INVENTADOS. Célula de tabela do PDF que não cabe na coluna (pedido do dono, 30/11/2026: nomes passavam por cima da coluna ao lado).
const medir = (s: string) => s.length; // 1 unidade por letra

describe("PDF: texto de tabela que não cabe na coluna", () => {
  it("o que cabe fica igual", () => {
    expect(cortarParaCaber("Academia Teste (rede)", 30, medir)).toBe("Academia Teste (rede)");
  });

  it("o que não cabe leva reticências e nunca passa da largura", () => {
    const r = cortarParaCaber("Academia Teste com Nome Muito Comprido", 20, medir);
    expect(r.endsWith("…")).toBe(true);
    expect(medir(r)).toBeLessThanOrEqual(20);
  });

  it("mantém o (rede) no fim e corta o nome antes dele", () => {
    const r = cortarParaCaber("Academia Teste - Avenida Muito Comprida (rede)", 30, medir);
    expect(r).toMatch(/… \(rede\)$/);
    expect(medir(r)).toBeLessThanOrEqual(30);
  });

  it("parênteses com número (contagem de queixas) não são guardados no fim", () => {
    expect(cortarParaCaber("estacionamento (4), atendimento (3), aparelhos (2)", 25, medir)).not.toMatch(/… \(2\)$/);
  });

  it("número nunca é cortado", () => {
    expect(cortarParaCaber("112.920", 3, medir)).toBe("112.920");
  });
});
