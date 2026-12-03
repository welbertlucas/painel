import { describe, expect, it } from "vitest";
// @ts-expect-error módulo JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulo JS do servidor
import { anotarSemResposta, lerSemResposta, ARQUIVO_SEM_RESPOSTA } from "../../../server/kairos.js";

const memoria = () => {
  const m = new Map<string, unknown>();
  return { m, async ler(c: string) { return (m.get(c) as unknown) ?? null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); } };
};

describe("Kairós: perguntas sem resposta", () => {
  it("guarda a pergunta mais nova primeiro, cortada, com o nome de quem perguntou", async () => {
    const mem = memoria(); definirArmazem(mem);
    expect(await anotarSemResposta("   ", { nome: "Ana" })).toBe(false);
    await anotarSemResposta("primeira  pergunta", { nome: "Ana" }, new Date("2026-12-02T10:00:00Z"));
    await anotarSemResposta("x".repeat(500), { nome: "Beto" }, new Date("2026-12-02T11:00:00Z"));
    const itens = await lerSemResposta();
    expect(itens).toHaveLength(2);
    expect(itens[0]).toMatchObject({ nome: "Beto", em: "2026-12-02T11:00:00.000Z" });
    expect(itens[0].pergunta).toHaveLength(300);
    expect(itens[1]).toMatchObject({ pergunta: "primeira pergunta", nome: "Ana" });
  });
  it("marca a pergunta cuja resposta não ajudou", async () => {
    const mem = memoria(); definirArmazem(mem);
    await anotarSemResposta("onde vejo as diárias", { nome: "Ana" }, new Date("2026-12-02T12:00:00Z"), "nao-ajudou");
    await anotarSemResposta("previsão do tempo", { nome: "Ana" }, new Date("2026-12-02T12:01:00Z"), "qualquer");
    const itens = await lerSemResposta();
    expect(itens[1]).toMatchObject({ pergunta: "onde vejo as diárias", naoAjudou: true });
    expect(itens[0].naoAjudou).toBeUndefined();
  });

  it("fica só com as 200 últimas", async () => {
    const mem = memoria(); definirArmazem(mem);
    mem.m.set(ARQUIVO_SEM_RESPOSTA, { itens: Array.from({ length: 200 }, (_, i) => ({ pergunta: `p${i}`, em: "", nome: "" })) });
    await anotarSemResposta("nova", { nome: "Ana" });
    const itens = await lerSemResposta();
    expect(itens).toHaveLength(200);
    expect(itens[0].pergunta).toBe("nova");
    expect(itens.at(-1).pergunta).toBe("p198");
  });
});
