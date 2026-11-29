import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { entradaDoRoboHyrox, hyroxPerto, lerPaginaHyrox, regiaoDoPonto } from "../../../server/hyroxAcademias.js";
// @ts-expect-error módulos JS do servidor
import { ehSoConsulta } from "../../../api/_auth.js";
import { leituraHyrox, mesmaAcademia, ofertaHyrox } from "@/lib/hyroxAcademias";
import { tabelaDeModalidades } from "@/lib/modalidadesProcuradas";

// Academias, CEPs e lugares INVENTADOS, no formato que a página do Hyrox mostrou no teste de 29/11/2026 (a lista aparece duas vezes).
const BLOCO = [
  "Bairro Teste", "Radius: 15 mi", "All gymsView map", "4 gyms within 15 mi",
  "ALFA SPORT CENTRO DE TREINAMENTO LTDA", "11111000, Cidade Teste4.5 mi",
  "Beta Gym Lago Azul", "22222-100, Cidade Teste UF5.0 mi",
  "ZETA CF", "33333009, SETOR TRECHO 38.2 mi",
  "CROSSFIT OMEGA", "44444-640, Cidade Teste15 mi",
].join("\n");
const PAGINA = `${BLOCO}\n${BLOCO}`;

const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
function apifyFalsa({ usado = 0.8, limite = 5, texto = PAGINA } = {}) {
  const pedidos: { url: string; metodo: string; corpo?: any }[] = [];
  let conferencias = 0;
  const fetcher = async (url: string, op: any = {}) => {
    pedidos.push({ url, metodo: op.method ?? "GET", corpo: op.body ? JSON.parse(op.body) : undefined });
    const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
    if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: limite }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-11-30T23:59:59.999Z" } } });
    if (url.includes("/acts/apify~website-content-crawler/runs")) return ok({ data: { id: "RunHyrox123" } });
    if (url.includes("/actor-runs/RunHyrox123")) return ok({ data: { status: ++conferencias >= 2 ? "SUCCEEDED" : "RUNNING", defaultDatasetId: "DadosHyrox", usageTotalUsd: 0.006 } });
    if (url.includes("/datasets/DadosHyrox/items")) return ok([{ text: texto }]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetcher, pedidos };
}
const PONTO: [number, number] = [-10.3312, -40.1187];

describe("Hyrox: leitura da página e cruzamento pelo nome", () => {
  it("lê a lista uma vez só, em km, separando a distância colada no fim da cidade", () => {
    const r = lerPaginaHyrox(PAGINA)!;
    expect(r.raioKm).toBe(24);
    expect(r.academias.map((a: any) => [a.nome, a.cep, a.cidade, a.km])).toEqual([
      ["ALFA SPORT CENTRO DE TREINAMENTO LTDA", "11111000", "Cidade Teste", 7.2],
      ["Beta Gym Lago Azul", "22222-100", "Cidade Teste UF", 8],
      ["ZETA CF", "33333009", "SETOR TRECHO 3", 13.2],
      ["CROSSFIT OMEGA", "44444-640", "Cidade Teste", 24.1],
    ]);
    expect(lerPaginaHyrox("2 gyms within 25 km\nGym A\n55555-000, Lugar3,4 km\nGym B\n55555-001, Lugar12 km")!.academias.map((a: any) => a.km)).toEqual([3.4, 12]);
    // formato em km, com a distância numa linha só dela (como a página aparece lida do Brasil)
    const emKm = "Regiao\nRadius: 25 km\nAll gyms\n3 gyms within 25 km\nAlfa Studio LTDA\n11111240, Cidade Teste\n1,1 km\nBETA CROSS\n22222-100, cidade teste\n3,4 km\nGAMA HYROX\n33333-157, Outra Cidade\n15 km";
    expect(lerPaginaHyrox(emKm)!.academias.map((a: any) => [a.nome, a.cidade, a.km])).toEqual([["Alfa Studio LTDA", "Cidade Teste", 1.1], ["BETA CROSS", "cidade teste", 3.4], ["GAMA HYROX", "Outra Cidade", 15]]);
    expect(entradaDoRoboHyrox([-10.35, -40.1]).softWaitForSelector).toBe("main li h3");
    expect(lerPaginaHyrox("Bairro\nNo gyms found")).toEqual({ raioKm: 25, total: 0, academias: [] });
    expect(lerPaginaHyrox("página fora do ar")).toBeNull();
  });

  it("mesma academia: palavras que identificam batem; genéricas sozinhas não", () => {
    expect(mesmaAcademia("ALFA SPORT CENTRO DE TREINAMENTO LTDA", "Alfa Sport CT")).toBe(true);
    expect(mesmaAcademia("Beta Gym Lago Azul", "Academia Beta - Lago Azul")).toBe(true);
    expect(mesmaAcademia("ZETA CF", "CrossFit Zeta")).toBe(true);
    expect(mesmaAcademia("CROSSFIT OMEGA", "CrossFit Zeta")).toBe(false);
    expect(mesmaAcademia("CrossFit", "CrossFit Zeta")).toBe(false);
    expect(mesmaAcademia("Academia Fitness", "Academia Beta")).toBe(false);
  });

  it("oferta: quantas concorrentes da área são parceiras; a linha Hyrox sai de 'não medido' e entra na conta de oportunidade", () => {
    const hyrox = lerPaginaHyrox(PAGINA)!.academias;
    const concorrentes = [{ nome: "Alfa Sport CT" }, { nome: "Academia Qualquer" }, { nome: "Smart Exemplo" }, { nome: "CrossFit Zeta" }];
    const o = ofertaHyrox(concorrentes, hyrox);
    expect([o.n, o.de, o.naArea.map((h) => h.nome), o.foraDaArea.length]).toEqual([2, 4, ["ALFA SPORT CENTRO DE TREINAMENTO LTDA", "ZETA CF"], 2]);
    expect(leituraHyrox({ academias: hyrox, raioKm: 24 }, o)).toMatch(/^4 academias parceiras do Hyrox num raio de 24 km; a mais perto é ALFA .* \(cerca de 7,2 km\)\. 2 delas estão entre as concorrentes da área/);
    expect(leituraHyrox({ academias: [], raioKm: 24 }, null)).toMatch(/nenhuma academia parceira/);

    const termos = { "muay thai": { buscas: 900, tendencia: null }, pilates: { buscas: 900, tendencia: null }, hyrox: { buscas: 1000, tendencia: "subindo" as const } };
    const porServico = { lutas: 3, pilates: 3 };
    const sem = tabelaDeModalidades({ termos, moradores: null }, { consultadas: 20, porServico }).find((l) => l.id === "hyrox")!;
    expect(sem.oferta).toBeNull();
    const zero = tabelaDeModalidades({ termos, moradores: null }, { consultadas: 20, porServico }, { n: 0, de: 20 }).find((l) => l.id === "hyrox")!;
    expect(zero).toMatchObject({ oferta: { n: 0, de: 20 }, oportunidade: true }); // 1.000 buscas para nenhuma oferecendo; mediana das outras 225
  });
});

describe("Hyrox: busca na Apify, trava de saldo e guardado", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  it("para a Apify vai só a posição arredondada; sem iniciar não gasta; guarda 90 dias por região", async () => {
    expect(regiaoDoPonto(PONTO)).toEqual([-10.35, -40.1]);
    expect(entradaDoRoboHyrox(regiaoDoPonto(PONTO)).startUrls[0].url).toBe("https://hyrox-training-finder.hyrox.com/gyms?lat=-10.35&lng=-40.10&label=Regiao");
    const { fetcher, pedidos } = apifyFalsa();
    const agora = Date.parse("2026-11-29T12:00:00Z");
    expect(await hyroxPerto({ c: PONTO }, { fetcher, agora })).toEqual({ em: null, raioKm: null, academias: [] });
    expect(pedidos).toHaveLength(0);
    expect(await hyroxPerto({ c: PONTO, iniciar: true }, { fetcher, agora })).toMatchObject({ busca: "RunHyrox123", estado: "rodando" });
    expect(JSON.stringify(pedidos)).not.toContain("10.3312");
    expect((await hyroxPerto({ c: PONTO, busca: "RunHyrox123" }, { fetcher, agora })).estado).toBe("rodando");
    const r = await hyroxPerto({ c: PONTO, busca: "RunHyrox123" }, { fetcher, agora });
    expect(r).toMatchObject({ estado: "pronta", raioKm: 24 });
    expect(r.academias).toHaveLength(4);
    expect([...mem.m.keys()]).toContain("estudos/hyrox/-10.35_-40.10.json");
    // outro ponto na mesma região usa o guardado; depois de 90 dias busca de novo
    const n = pedidos.length;
    expect((await hyroxPerto({ c: [-10.34, -40.11], iniciar: true }, { fetcher, agora: agora + 89 * 864e5 })).academias).toHaveLength(4);
    expect(pedidos).toHaveLength(n);
    expect((await hyroxPerto({ c: PONTO, iniciar: true }, { fetcher, agora: agora + 91 * 864e5 })).busca).toBe("RunHyrox123");
  });

  it("limite do mês, página sem lista e posição inválida", async () => {
    expect(await hyroxPerto({ c: PONTO, iniciar: true }, { fetcher: apifyFalsa({ usado: 3.99 }).fetcher })).toMatchObject({ semSaldo: true });
    const { fetcher } = apifyFalsa({ texto: "página fora do ar" });
    await hyroxPerto({ c: PONTO, iniciar: true }, { fetcher });
    await hyroxPerto({ c: PONTO, busca: "RunHyrox123" }, { fetcher });
    expect(await hyroxPerto({ c: PONTO, busca: "RunHyrox123" }, { fetcher })).toMatchObject({ estado: "falhou", em: null });
    await expect(hyroxPerto({ c: [0, 0] }, { fetcher })).rejects.toThrow();
  });

  it("ler o guardado é consulta; disparar a busca não", () => {
    const req = (body: object) => ({ query: { modulo: "estudos" }, body });
    expect(ehSoConsulta(req({ acao: "hyrox-academias", c: PONTO }))).toBe(true);
    expect(ehSoConsulta(req({ acao: "hyrox-academias", c: PONTO, iniciar: true }))).toBe(false);
  });
});
