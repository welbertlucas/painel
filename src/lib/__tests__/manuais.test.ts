import { beforeEach, describe, expect, it } from "vitest";
import { SECOES, agruparPorSecao, lerNomeDeLogo, logosPorUnidade, mesmaUnidade, type Manual } from "../manuais";
// @ts-expect-error módulo JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulo JS do servidor
import { LIMITES, SECOES as SECOES_SERVIDOR, apagarManual, baixarParte, editarManual, enviarParte, lerManuais } from "../../../server/manuais.js";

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

describe("seções e descrição dos manuais", () => {
  it("o dono escolhe a seção e escreve a descrição; os outros só leem", async () => {
    await enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "marca" }, pdf(100));
    const novo = await editarManual(dono, { id: ID, secao: "logos", descricao: "  Logos   para\nimprimir " });
    expect(novo).toMatchObject({ secao: "logos", descricao: "Logos para imprimir" });
    expect((await lerManuais(gestor)).arquivos[0]).toMatchObject({ secao: "logos", descricao: "Logos para imprimir" });
    await expect(editarManual(gestor, { id: ID, secao: "logos", descricao: "x" })).rejects.toMatchObject({ status: 403 });
  });
  it("recusa seção de outra aba, descrição longa e arquivo que não existe", async () => {
    await enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "a.pdf", aba: "marca" }, pdf(100));
    await expect(editarManual(dono, { id: ID, secao: "equipe", descricao: "" })).rejects.toThrow(/seção inválida/);
    await expect(editarManual(dono, { id: ID, secao: "", descricao: "x".repeat(201) })).rejects.toThrow(/até 200/);
    await expect(editarManual(dono, { id: "22222222-2222-4222-8222-222222222222", secao: "", descricao: "" })).rejects.toMatchObject({ status: 404 });
    expect((await editarManual(dono, { id: ID, secao: "", descricao: "" })).secao).toBe("");
  });
  it("as seções da tela e do servidor são as mesmas", () => {
    for (const aba of ["funcionamento", "marca"] as const) expect(SECOES[aba].map((s) => s.id)).toEqual(SECOES_SERVIDOR[aba]);
  });
  it("agrupa na ordem das seções e deixa quem não tem seção em Outros, no fim", () => {
    const m = (id: string, secao?: string) => ({ id, nome: id, aba: "marca", secao, tamanho: 1, partes: 1, tipo: "application/pdf", enviadoPor: "x", enviadoEm: "2026-12-10T00:00:00Z" }) as Manual;
    const g = agruparPorSecao([m("a"), m("b", "placas"), m("c", "identidade"), m("d", "inexistente")], "marca");
    expect(g.map((x) => [x.id, x.arquivos.map((a) => a.id)])).toEqual([["identidade", ["c"]], ["placas", ["b"]], ["outros", ["a", "d"]]]);
  });
});

describe("logos das unidades", () => {
  it("lê unidade, forma e cor pelo nome do arquivo", () => {
    expect(lerNomeDeLogo("Ceilândia - empilhada - preta.png")).toEqual({ unidade: "Ceilândia", forma: "empilhada", cor: "preta" });
    expect(lerNomeDeLogo("Planaltina-DF - horizontal - branca.png")).toEqual({ unidade: "Planaltina-DF", forma: "horizontal", cor: "branca" });
    expect(lerNomeDeLogo("Santa Maria - empilhada - preta.pdf")).toBeNull();
    expect(lerNomeDeLogo("logo qualquer.png")).toBeNull();
  });
  it("agrupa por unidade em ordem alfabética, empilhada e preta primeiro, e ignora o que não é da galeria", () => {
    const m = (nome: string, aba: Manual["aba"] = "unidades") => ({ id: nome, nome, aba, tamanho: 1, partes: 1, tipo: "image/png", enviadoPor: "x", enviadoEm: "2026-12-10T00:00:00Z" }) as Manual;
    const g = logosPorUnidade([
      m("Gama - horizontal - branca.png"), m("Águas Lindas - empilhada - branca.png"), m("Gama - empilhada - preta.png"), m("Gama - horizontal - preta.png"),
      m("Brand Book.pdf", "marca"), m("Gama - empilhada - branca.png", "marca"), m("fora do padrão.png"),
    ]);
    expect(g.map((u) => u.unidade)).toEqual(["Águas Lindas", "Gama"]);
    expect(g[1].logos.map((l) => `${l.forma}-${l.cor}`)).toEqual(["empilhada-preta", "horizontal-preta", "horizontal-branca"]);
  });
  it("casa a unidade do cadastro com o nome da logo mesmo com sufixo de estado diferente, sem misturar cidades homônimas", () => {
    expect(mesmaUnidade("Águas Lindas-GO", "Águas Lindas")).toBe(true);
    expect(mesmaUnidade("Águas Lindas", "Águas Lindas-GO")).toBe(true);
    expect(mesmaUnidade("aguas lindas - go", "Águas Lindas-GO")).toBe(true);
    expect(mesmaUnidade("Gama", " gama ")).toBe(true);
    expect(mesmaUnidade("Planaltina-GO", "Planaltina-DF")).toBe(false);
    expect(mesmaUnidade("Planaltina-GO", "Planaltina")).toBe(true);
    expect(mesmaUnidade("Águas Claras Pro", "Águas Claras Metrópole")).toBe(false);
    expect(mesmaUnidade("Novo Gama-GO", "Gama")).toBe(false);
  });
  it("o dono pode enviar na aba das unidades; outra aba continua inválida", async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(50, 1)]);
    const r = await enviarParte(dono, { id: ID, parte: 0, partes: 1, nome: "Gama - empilhada - preta.png", aba: "unidades" }, png);
    expect(r).toMatchObject({ aba: "unidades" });
    await expect(enviarParte(dono, { id: "33333333-3333-4333-8333-333333333333", parte: 0, partes: 1, nome: "a.png", aba: "outra" }, png)).rejects.toThrow(/aba inválida/);
  });
});
