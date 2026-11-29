import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { avisosDeAcademiasNovas, vigiarAcademias, INTERVALO_DIAS } from "../../../server/academiasNovas.js";
// @ts-expect-error módulos JS do servidor
import { ehSoConsulta } from "../../../api/_auth.js";
// @ts-expect-error módulos JS do servidor
import despertador from "../../../api/despertador.js";
import { avisosPorMes } from "@/components/AcademiasNovas";

// Unidades, academias e posições INVENTADAS. O Google é simulado.
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const UNIDADES = [{ id: "1", nome: "Unidade Alfa", c: [-10, -40] }, { id: "2", nome: "Unidade Beta", c: [-11, -41] }];
const DIA = 864e5, T0 = Date.parse("2026-12-01T11:15:00Z");

/** Google falso: `listas[unidade]` são os ids de cada rodada; detalhes inventados a ~1 km. */
function googleFalso(listas: Record<string, string[]>, { falhaEm = null as string | null } = {}) {
  const pedidos: { url: string; corpo?: any }[] = [];
  const nomes: Record<string, string> = { "places/nova1": "Academia Nova Um", "places/nova2": "Smart Fit Teste", "places/wg": "World Gym Teste", "places/longe": "Academia Longe" };
  const fetcher = async (url: string, op: any = {}) => {
    const corpo = op.body ? JSON.parse(op.body) : undefined;
    pedidos.push({ url, corpo });
    if (url.includes("computeInsights")) {
      const lat = corpo.filter.locationFilter.circle.latLng.latitude;
      const u = lat === -10 ? "1" : "2";
      if (falhaEm === u) return { ok: false, json: async () => ({ error: { message: "fora do ar" } }) };
      return { ok: true, json: async () => ({ placeInsights: listas[u].map((place) => ({ place })) }) };
    }
    const id = url.split("/v1/")[1];
    const longe = id === "places/longe";
    const base = id === "places/nova2" ? [-11, -41] : [-10, -40]; // a Smart Fit nova fica perto da Unidade Beta; as outras, da Alfa
    return { ok: true, json: async () => ({ displayName: { text: nomes[id] ?? "Outra" }, formattedAddress: "Rua Inventada, 1", location: { latitude: base[0] + (longe ? 0.05 : 0.009), longitude: base[1] } }) };
  };
  return { fetcher, pedidos };
}

describe("academias novas perto das unidades", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); });
  afterEach(() => { definirArmazem(null); });

  it("a 1ª rodada só monta a referência; a seguinte avisa só as novas (sem World Gym e sem as de fora do raio)", async () => {
    const g1 = googleFalso({ 1: ["places/a", "places/b"], 2: ["places/c"] });
    expect(await vigiarAcademias(UNIDADES, { chave: "k", fetcher: g1.fetcher, agora: T0 })).toEqual({ rodou: true, unidades: 2, base: 2, novas: 0 });
    expect(g1.pedidos.every((p) => p.url.includes("computeInsights"))).toBe(true); // sem detalhes na base
    expect(g1.pedidos[0].corpo.filter.typeFilter).toEqual({ includedPrimaryTypes: ["gym", "fitness_center"] });
    expect((await avisosDeAcademiasNovas()).avisos).toEqual([]);

    // chamada de novo antes de 25 dias: não roda
    expect((await vigiarAcademias(UNIDADES, { chave: "k", fetcher: g1.fetcher, agora: T0 + 3 * DIA })).rodou).toBe(false);

    const g2 = googleFalso({ 1: ["places/a", "places/b", "places/nova1", "places/wg", "places/longe"], 2: ["places/c", "places/nova2"] });
    expect(await vigiarAcademias(UNIDADES, { chave: "k", fetcher: g2.fetcher, agora: T0 + 31 * DIA })).toMatchObject({ rodou: true, base: 0, novas: 2 });
    expect(g2.pedidos.filter((p) => p.url.includes("places.googleapis.com")).map((p) => p.url.split("/v1/")[1]).sort()).toEqual(["places/longe", "places/nova1", "places/nova2", "places/wg"]);
    const r = await avisosDeAcademiasNovas();
    expect(r.avisos).toEqual([
      { mes: "2027-01", unidade: "Unidade Alfa", nome: "Academia Nova Um", endereco: "Rua Inventada, 1", km: 1, rede: null },
      { mes: "2027-01", unidade: "Unidade Beta", nome: "Smart Fit Teste", endereco: "Rua Inventada, 1", km: expect.any(Number), rede: "Smart Fit" },
    ]);
    // quem tem acesso por unidade vê só a sua
    expect((await avisosDeAcademiasNovas({ unidadesPermitidas: ["Unidade Beta"] })).avisos.map((a: any) => a.nome)).toEqual(["Smart Fit Teste"]);
  });

  it("falha do Google numa unidade não para as outras; sem chave não roda", async () => {
    const g = googleFalso({ 1: ["places/a"], 2: ["places/c"] }, { falhaEm: "1" });
    expect(await vigiarAcademias(UNIDADES, { chave: "k", fetcher: g.fetcher, agora: T0 })).toMatchObject({ rodou: true, base: 1 });
    expect([...mem.m.keys()]).toContain("alertas/academias-perto/2.json");
    expect([...mem.m.keys()]).not.toContain("alertas/academias-perto/1.json");
    await expect(vigiarAcademias(UNIDADES, { chave: "", fetcher: g.fetcher, agora: T0 + INTERVALO_DIAS * 2 * DIA })).rejects.toThrow(/não foi configurada/);
  });

  it("avisos com mais de 12 meses saem da lista", async () => {
    await mem.gravar("alertas/academias-novas.json", { ultimaRodada: "2025-11-01T11:15:00Z", avisos: [{ mes: "2025-10", unidade: "Unidade Alfa", id: "x", nome: "Velha", endereco: "", km: 1, rede: null }, { mes: "2026-11", unidade: "Unidade Alfa", id: "y", nome: "Recente", endereco: "", km: 1, rede: null }] });
    await vigiarAcademias(UNIDADES, { chave: "k", fetcher: googleFalso({ 1: [], 2: [] }).fetcher, agora: T0 });
    expect((await avisosDeAcademiasNovas()).avisos.map((a: any) => a.nome)).toEqual(["Recente"]);
  });

  it("ler os avisos é consulta; o despertador só roda com o segredo da Vercel", async () => {
    expect(ehSoConsulta({ query: { modulo: "estudos" }, body: { acao: "academias-novas" } })).toBe(true);
    process.env.CRON_SECRET = "segredo-de-teste";
    const res: any = { code: 0, body: null, status(c: number) { this.code = c; return this; }, json(b: unknown) { this.body = b; return this; } };
    await despertador({ headers: { authorization: "Bearer errado" }, query: { rotina: "academias-novas" } }, res);
    expect(res.code).toBe(401);
    delete process.env.CRON_SECRET;
  });

  it("tela: agrupa por mês (mais recente primeiro) e filtra pela unidade escolhida", async () => {
    const avisos = [
      { mes: "2027-01", unidade: "Unidade Beta", nome: "B", endereco: "", km: 1.5, rede: null },
      { mes: "2027-02", unidade: "Unidade Alfa", nome: "A2", endereco: "", km: 0.8, rede: "Bluefit" },
      { mes: "2027-02", unidade: "Unidade Alfa", nome: "A1", endereco: "", km: 0.3, rede: null },
    ];
    expect(avisosPorMes(avisos, null).map((g) => [g.mes, g.lista.map((a) => a.nome)])).toEqual([["2027-02", ["A1", "A2"]], ["2027-01", ["B"]]]);
    expect(avisosPorMes(avisos, "Unidade Beta").map((g) => g.mes)).toEqual(["2027-01"]);
    const { AcademiasNovas } = await import("@/components/AcademiasNovas");
    expect(renderToString(createElement(AcademiasNovas, { unit: null }))).toBe(""); // antes de carregar, nada
  });
});
