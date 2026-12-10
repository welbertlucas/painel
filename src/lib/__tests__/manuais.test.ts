import { beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulo JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulo JS do servidor
import { LIMITES, apagarManual, baixarParte, enviarParte, lerManuais } from "../../../server/manuais.js";

const dono = { papel: "dono", nome: "Dono" };
const gestor = { papel: "unidades", nome: "Gestor" };
const pdf = (n: number) => { const b = Buffer.alloc(n, 1); Buffer.from("%PDF-1.4").copy(b); return b; };
const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  const mem = new Map<string, unknown>();
  definirArmazem({
    ler: async (c: string) => mem.get(c) ?? null,
    gravar: async (c: string, d: unknown) => { mem.set(c, d); },
    gravarBytes: async (c: string, b: Buffer) => { mem.set(c, b); },
    lerBytes: async (c: string) => (mem.get(c) as Buffer) ?? null,
    apagar: async (c: string) => { mem.delete(c); },
  });
});

describe("manuais (servidor)", () => {
  it("o dono envia um arquivo grande em partes e qualquer pessoa logada lê e baixa", async () => {
    const total = LIMITES.parte * 2 + 1000;
    const inteiro = pdf(total);
    const partes = [inteiro.subarray(0, LIMITES.parte), inteiro.subarray(LIMITES.parte, LIMITES.parte * 2), inteiro.subarray(LIMITES.parte * 2)];
    for (let p = 0; p < 3; p += 1) {
      const r = await enviarParte(dono, { id: ID, parte: p, partes: 3, nome: "Brand Book.pdf", aba: "marca" }, partes[p]);
      expect(r === null).toBe(p < 2);
    }
    const lista = await lerManuais(gestor);
    expect(lista.arquivos).toHaveLength(1);
    expect(lista.arquivos[0]).toMatchObject({ nome: "Brand Book.pdf", aba: "marca", tamanho: total, partes: 3 });
    expect(lista.podeEnviar).toBe(false);
    expect((await lerManuais(dono)).podeEnviar).toBe(true);
    const juntos = Buffer.concat([(await baixarParte(gestor, { id: ID, parte: 0 })).bytes, (await baixarParte(gestor, { id: ID, parte: 1 })).bytes, (await baixarParte(gestor, { id: ID, parte: 2 })).bytes]);
    expect(juntos.equals(inteiro)).toBe(true);
  });

  it("quem não é dono não envia nem apaga", async () => {
    await expect(enviarParte(gestor, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "marca" }, pdf(100))).rejects.toMatchObject({ status: 403 });
    await enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "marca" }, pdf(100));
    await expect(apagarManual(gestor, { id: ID })).rejects.toMatchObject({ status: 403 });
  });

  it("sem login não lê nem baixa", async () => {
    await expect(lerManuais(null)).rejects.toMatchObject({ status: 403 });
    await expect(baixarParte(null, { id: ID, parte: 0 })).rejects.toMatchObject({ status: 403 });
  });

  it("recusa tipo errado, conteúdo que não bate com o nome e aba inválida", async () => {
    await expect(enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.exe", aba: "marca" }, pdf(10))).rejects.toThrow(/só entram/);
    await expect(enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "marca" }, Buffer.from("MZ......"))).rejects.toThrow(/não é do tipo/);
    await expect(enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "outra" }, pdf(10))).rejects.toThrow(/aba inválida/);
  });

  it("apagar remove o arquivo da lista e do armazenamento", async () => {
    await enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "funcionamento" }, pdf(100));
    await apagarManual(dono, { id: ID });
    expect((await lerManuais(dono)).arquivos).toHaveLength(0);
    await expect(baixarParte(dono, { id: ID, parte: 0 })).rejects.toMatchObject({ status: 404 });
  });
});
