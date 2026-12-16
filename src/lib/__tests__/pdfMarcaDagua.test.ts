import { describe, expect, it, vi } from "vitest";

const sessao = vi.hoisted(() => ({ usuario: null as unknown }));
vi.mock("@/lib/auth", async (original) => ({ ...(await original<typeof import("@/lib/auth")>()), getUsuario: () => sessao.usuario }));

import { gerarPdfDoEstudo, marcaDoPdf, type ConteudoPdf } from "@/lib/estudoPdf";

// Conteúdo e e-mails INVENTADOS.
const conteudo: ConteudoPdf = { arquivo: "x.pdf", cabecalho: "X", foto: null, paginas: [{ titulo: "Página", subtitulo: "Exemplo", numeros: [], secoes: [{ titulo: "Outra", novaPagina: true, linhas: [{ texto: "a" }] }] }] };
const texto = async () => new TextDecoder("latin1").decode(await ((await gerarPdfDoEstudo(conteudo, "blob")) as Blob).arrayBuffer());

describe("marca d'água do PDF dos estudos", () => {
  it("só o dono fica sem marca, inclusive em 'ver como'", () => {
    expect(marcaDoPdf({ email: "dono@exemplo.com", papel: "dono" })).toBeNull();
    expect(marcaDoPdf({ email: "dono@exemplo.com", papel: "master", papelReal: "dono" })).toBeNull();
    expect(marcaDoPdf({ email: "m@exemplo.com", papel: "master" })).toBe("m@exemplo.com");
    expect(marcaDoPdf({ email: "u@exemplo.com", papel: "unidades" })).toBe("u@exemplo.com");
    expect(marcaDoPdf(null)).toBeNull();
  });
  it("escreve o e-mail no rodapé e no meio de todas as páginas", async () => {
    sessao.usuario = { email: "m@exemplo.com", papel: "master" };
    const pdf = await texto();
    expect(pdf.split("Exportado por m@exemplo.com").length - 1).toBe(2);
    expect(pdf.split("(m@exemplo.com").length - 1).toBe(2);
  });
  it("o PDF do dono sai limpo", async () => {
    sessao.usuario = { email: "dono@exemplo.com", papel: "dono" };
    expect(await texto()).not.toContain("exemplo.com");
  });
});
