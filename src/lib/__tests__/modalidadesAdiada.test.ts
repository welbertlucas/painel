import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { avisoDaAdiada } from "@/lib/modalidadesProcuradas";

// Cidade inventada. O dia do robô vira às 00:00 UTC (21h em Brasília).
const LIBERA = "2026-11-30T00:00:00.000Z";

describe("modalidades: aviso da busca adiada", () => {
  it("antes do horário: diz hoje/amanhã e a hora de Brasília, sem botão", () => {
    const tarde = Date.parse("2026-11-29T18:00:00Z"); // 15h em Brasília
    expect(avisoDaAdiada("Cidade Exemplo", LIBERA, tarde)).toEqual({ liberada: false, texto: expect.stringMatching(/^A busca das modalidades de Cidade Exemplo libera hoje às 21h:/) });
    const madrugada = Date.parse("2026-11-29T02:00:00Z"); // 23h do dia 28 em Brasília
    expect(avisoDaAdiada("Cidade Exemplo", LIBERA, madrugada).texto).toMatch(/libera amanhã às 21h/);
  });
  it("depois do horário: liberada (a tela mostra o botão); sem data, o texto antigo", () => {
    expect(avisoDaAdiada("Cidade Exemplo", LIBERA, Date.parse(LIBERA) + 1000)).toMatchObject({ liberada: true, texto: expect.stringMatching(/já pode ser feita/) });
    expect(avisoDaAdiada(undefined, undefined)).toMatchObject({ liberada: false, texto: expect.stringMatching(/fica para amanhã/) });
  });
  it("tela: antes de carregar, nada de botão", async () => {
    const { SecaoModalidades } = await import("@/components/estudos/modalidades");
    const html = renderToString(createElement(SecaoModalidades, { c: [-10.3, -40.1], pois: null, podeBuscar: true }));
    expect(html).toContain("Carregando");
    expect(html).not.toContain("Buscar agora");
  });
});
