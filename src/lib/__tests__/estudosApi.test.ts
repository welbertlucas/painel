import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { hyroxPerto } from "../../../server/hyroxAcademias.js";
import { ESPERA_FILA_MS, postEstudosComFila } from "@/lib/estudosApi";
import { PedirCenso } from "@/components/estudos/PedirCenso";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
afterEach(() => { vi.unstubAllGlobals(); definirArmazem(null); delete process.env.APIFY_TOKEN; });

describe("limite de 5 buscas ao mesmo tempo na Apify", () => {
  it("o servidor responde 429 (espere) quando a Apify recusa por excesso de buscas simultâneas", async () => {
    const m = new Map<string, unknown>();
    definirArmazem({ async ler(c: string) { return m.get(c) ?? null; }, async gravar(c: string, d: unknown) { m.set(c, d); }, async listar() { return []; }, async apagar() {} });
    process.env.APIFY_TOKEN = "token-de-teste";
    const fetcher = async (url: string) => {
      if (url.endsWith("/users/me/limits")) return { ok: true, status: 200, json: async () => ({ data: { limits: { maxMonthlyUsageUsd: 5 }, current: { monthlyUsageUsd: 0.5 } } }) };
      return { ok: false, status: 402, json: async () => ({ error: { type: "concurrent-runs-limit-exceeded", message: "By launching this job you will exceed your limit of 5 concurrent Actor runs." } }) };
    };
    await expect(hyroxPerto({ c: [-10.3, -40.1], iniciar: true }, { fetcher })).rejects.toMatchObject({ status: 429 });
  });

  it("a tela espera e tenta de novo sozinha, sem mostrar erro; outros erros aparecem", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({ error: "espere" }, 429)).mockResolvedValueOnce(json({ error: "espere" }, 429)).mockResolvedValueOnce(json({ ok: 1 }));
    vi.stubGlobal("fetch", f);
    const esperas: number[] = [];
    expect(await postEstudosComFila({ acao: "x" }, { esperar: async (ms) => { esperas.push(ms); } })).toEqual({ ok: 1 });
    expect(esperas).toEqual([ESPERA_FILA_MS, ESPERA_FILA_MS]);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Posição inválida." }, 400)));
    await expect(postEstudosComFila({ acao: "x" }, { esperar: async () => {} })).rejects.toThrow("Posição inválida.");
  });
});

describe("Censo: aviso do mapa", () => {
  it("compacto e sem pedido em andamento: o aviso com o botão de buscar (o pedido automático sai depois de abrir a tela)", () => {
    const html = renderToString(createElement(PedirCenso, { c: [-12.2, -38.9], aoChegar: () => {}, automatico: true, compacto: true }));
    expect(html).toContain("Sem dados do Censo nesta região");
    expect(html).toContain("Buscar o Censo desta cidade");
  });
});
