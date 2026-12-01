import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { curvaDaSemana, entradaDoRobo, idDaApify, picoDasAcademias, tetoDaBusca } from "../../../server/picoAcademias.js";
// @ts-expect-error módulos JS do servidor
import * as acesso from "../../../server/acesso.js";
// @ts-expect-error módulos JS do servidor
import { chaveDaBusca } from "../../../server/pois.js";
// @ts-expect-error módulos JS do servidor
import { COORDENADAS_UNIDADES, UNIT_NAMES } from "../../../server/units.js";
// @ts-expect-error módulos JS do servidor
import { criarTokenUsuario } from "../../../api/_auth.js";
// @ts-expect-error módulos JS do servidor
import usuarios from "../../../api/usuarios.js";
// @ts-expect-error módulos JS do servidor
import royaltiesApi from "../../../api/royalties.js";
import { linhaPico, picoDaArea, quadroDaArea, textoDias, type Semana } from "@/lib/picoAcademias";

// Academias e pessoas INVENTADAS; a Apify é simulada (nenhuma chamada de verdade).
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const A = "places/ChIJaaaaaaaaaaaaaaaaaaaaaaa", B = "places/ChIJbbbbbbbbbbbbbbbbbbbbbbb", NOVO = "places/ExemploIdNovoFormatoDoGoogle123";
/** Semana com pico às 18h e 19h de segunda a quarta. */
const semana = (): Semana => Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => ([1, 2, 3].includes(d) && (h === 18 || h === 19) ? 100 : h >= 6 && h <= 22 ? 40 : 0)));
const histograma = (s: Semana) => Object.fromEntries(["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((k, d) => [k, s[d].map((v, h) => ({ hour: h, occupancyPercent: v }))]));

/** Apify de mentira: saldo usado, uma busca que termina na segunda conferência e o que foi pedido. */
function apifyFalsa({ usado = 0.06, limite = 5, itens = null as unknown[] | null } = {}) {
  const pedidos: { url: string; metodo: string; corpo?: any }[] = [];
  let conferencias = 0;
  const fetcher = async (url: string, op: any = {}) => {
    pedidos.push({ url, metodo: op.method ?? "GET", corpo: op.body ? JSON.parse(op.body) : undefined });
    const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
    if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: limite }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-11-30T23:59:59.999Z" } } });
    if (url.includes("/acts/compass~crawler-google-places/runs")) return ok({ data: { id: "RunExemplo123" } });
    if (url.includes("/actor-runs/RunExemplo123")) return ok({ data: { status: ++conferencias >= 2 ? "SUCCEEDED" : "RUNNING", defaultDatasetId: "DadosExemplo", usageTotalUsd: 0.012 } });
    if (url.includes("/datasets/DadosExemplo/items") && itens) return ok(itens);
    if (url.includes("/datasets/DadosExemplo/items")) return ok([{ placeId: idDaApify(A), title: "Academia Exemplo", location: { lat: -10.123456, lng: -40.654321 }, popularTimesHistogram: histograma(semana()) }, { placeId: idDaApify(B), popularTimesHistogram: null }]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetcher, pedidos };
}

describe("horários de pico: contas da tela", () => {
  it("lê o histograma da Apify em 7 dias × 24 horas e reconhece quando não há dados", () => {
    const c = curvaDaSemana(histograma(semana()));
    expect(c).toHaveLength(7);
    expect(c[1][18]).toBe(100);
    expect(curvaDaSemana(null)).toBeNull();
    expect(curvaDaSemana({ Mo: [] })).toBeNull();
  });
  it("resume quando a academia lota e se a manhã é forte", () => {
    expect(linhaPico({ dias: semana() })).toBe("lota seg a qua às 18h–19h");
    const manha = semana(); manha[2][8] = 75;
    expect(linhaPico({ dias: manha })).toBe("lota seg a qua às 18h–19h · manhã forte");
    expect(linhaPico({ semDados: true })).toBe("sem horário de pico no Google");
    expect(textoDias([1, 3])).toBe("seg e qua");
  });
  it("o quadro da área é a média das academias com dados", () => {
    const { media, n } = quadroDaArea([{ dias: semana() }, { semDados: true }, null]);
    expect(n).toBe(1);
    expect(picoDaArea(media).util).toEqual({ dia: 1, hora: 18 });
  });
  it("só ids clássicos vão para a Apify; a entrada não liga nenhum extra pago", () => {
    expect(idDaApify(A)).toBe("ChIJaaaaaaaaaaaaaaaaaaaaaaa");
    expect(idDaApify(NOVO)).toBeNull();
    const e = entradaDoRobo(["ChIJaaaaaaaaaaaaaaaaaaaaaaa"]);
    expect(e).toMatchObject({ scrapePlaceDetailPage: true, maxReviews: 0, maxImages: 0, scrapeContacts: false, enableCompetitorAnalysis: false, maximumLeadsEnrichmentRecords: 0 });
    expect(tetoDaBusca(20)).toBe(0.5);
    expect(tetoDaBusca(100)).toBe(0.9);
  });
});

describe("horários de pico: busca, trava de saldo e guardado", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  it("sem iniciar, não fala com a Apify; com iniciar, dispara só as que faltam e guarda o resultado", async () => {
    const { fetcher, pedidos } = apifyFalsa();
    const r0 = await picoDasAcademias({ ids: [A, B, NOVO] }, { fetcher });
    expect(pedidos).toHaveLength(0);
    expect(r0.faltam).toBe(2); // o id no formato novo não vai para a Apify
    const r1 = await picoDasAcademias({ ids: [A, B, NOVO], iniciar: true }, { fetcher });
    expect(r1).toMatchObject({ busca: "RunExemplo123", estado: "rodando" });
    const run = pedidos.find((p) => p.metodo === "POST")!;
    expect(run.url).toContain("maxTotalChargeUsd=0.5");
    expect(run.corpo.placeIds).toEqual([idDaApify(A), idDaApify(B)]);
    expect((await picoDasAcademias({ ids: [A, B, NOVO], busca: "RunExemplo123" }, { fetcher })).estado).toBe("rodando");
    const r3 = await picoDasAcademias({ ids: [A, B, NOVO], busca: "RunExemplo123" }, { fetcher });
    expect(r3.estado).toBe("pronta");
    expect(r3.porId[A].dias[1][18]).toBe(100);
    expect(r3.porId[B]).toEqual({ semDados: true });
    // nome e posição vão junto (a camada "Movimento da região" usa); sem eles, nada muda
    expect(r3.porId[A]).toMatchObject({ nome: "Academia Exemplo", c: [-10.12346, -40.65432] });
    expect(r3.faltam).toBe(0);
    // guardado: a curva, o nome e a posição do lugar no Google (dados públicos do estabelecimento, para a camada "Movimento da região"); sem endereço; a mesma academia não é buscada de novo
    expect(Object.keys(mem.m.get("estudos/pico/ChIJaaaaaaaaaaaaaaaaaaaaaaa.json") as object).sort()).toEqual(["c", "dias", "em", "id", "nome"]);
    const antes = pedidos.length;
    expect((await picoDasAcademias({ ids: [A, B], iniciar: true }, { fetcher })).busca).toBeUndefined();
    expect(pedidos.length).toBe(antes);
  });

  it("academia que não volta da Apify não é pedida de novo a cada abertura (antes gastava saldo toda vez)", async () => {
    // a busca trouxe A e não B (lugar fechado): B fica "sem dados" já, e a próxima abertura não chama a Apify
    const g = apifyFalsa({ itens: [{ placeId: idDaApify(A), popularTimesHistogram: histograma(semana()) }] });
    await picoDasAcademias({ ids: [A, B], iniciar: true }, { fetcher: g.fetcher });
    await picoDasAcademias({ ids: [A, B], busca: "RunExemplo123" }, { fetcher: g.fetcher });
    const r = await picoDasAcademias({ ids: [A, B], busca: "RunExemplo123" }, { fetcher: g.fetcher });
    expect(r.porId[B]).toEqual({ semDados: true });
    expect(r.faltam).toBe(0);
    const antes = g.pedidos.length;
    expect((await picoDasAcademias({ ids: [A, B], iniciar: true }, { fetcher: g.fetcher })).busca).toBeUndefined();
    expect(g.pedidos.length).toBe(antes);
  });

  it("busca que não trouxe nada de ninguém pode ter sido falha: só na 2ª vazia seguida a academia conta como sem dados", async () => {
    const rodar = async () => {
      const g = apifyFalsa({ itens: [] });
      await picoDasAcademias({ ids: [B], iniciar: true }, { fetcher: g.fetcher });
      await picoDasAcademias({ ids: [B], busca: "RunExemplo123" }, { fetcher: g.fetcher }); // ainda rodando
      await picoDasAcademias({ ids: [B], busca: "RunExemplo123" }, { fetcher: g.fetcher }); // terminou sem trazer nada
      mem.m.delete("estudos/pico-buscas/RunExemplo123.json"); // a próxima busca usa o mesmo número de mentira
    };
    await rodar();
    expect((await picoDasAcademias({ ids: [B] }, { fetcher: apifyFalsa().fetcher })).faltam).toBe(1); // 1ª vazia: ainda pode pedir de novo
    await rodar();
    const r = await picoDasAcademias({ ids: [B] }, { fetcher: apifyFalsa().fetcher });
    expect(r).toMatchObject({ faltam: 0, porId: { [B]: { semDados: true } } });
  });

  it("não busca se passaria de 80% do limite do mês; com pouca folga, busca só o que cabe", async () => {
    const cheio = apifyFalsa({ usado: 3.999 });
    const r = await picoDasAcademias({ ids: [A, B], iniciar: true }, { fetcher: cheio.fetcher });
    expect(r).toMatchObject({ semSaldo: true, renovaEm: "2026-11-30T23:59:59.999Z" });
    expect(cheio.pedidos.some((p) => p.metodo === "POST")).toBe(false);
    const pouco = apifyFalsa({ usado: 3.993 }); // folga de US$ 0,007: cabe 1 academia
    const r2 = await picoDasAcademias({ ids: [A, B], iniciar: true }, { fetcher: pouco.fetcher });
    expect(r2).toMatchObject({ busca: "RunExemplo123", semSaldo: true });
    expect(pouco.pedidos.find((p) => p.metodo === "POST")!.corpo.placeIds).toHaveLength(1);
  });

  it("recusa ids fora do formato, mais de 20 e busca sem chave configurada", async () => {
    const { fetcher } = apifyFalsa();
    await expect(picoDasAcademias({ ids: ["https://exemplo.com"] }, { fetcher })).rejects.toThrow();
    await expect(picoDasAcademias({ ids: Array.from({ length: 21 }, (_, i) => `places/ChIJ${String(i).padStart(23, "x")}`) }, { fetcher })).rejects.toThrow();
    delete process.env.APIFY_TOKEN;
    await expect(picoDasAcademias({ ids: [A], iniciar: true }, { fetcher })).rejects.toMatchObject({ status: 503 });
  });
});

describe("API de estudos: horários de pico", () => {
  const res = () => {
    const r: any = { headers: {} as Record<string, string>, code: 200, body: undefined };
    r.setHeader = (k: string, v: string) => { r.headers[k] = v; };
    r.status = (c: number) => { r.code = c; return r; };
    r.json = (b: unknown) => { r.body = b; return r; };
    r.end = () => r;
    return r;
  };
  const chama = async (h: any, req: any) => { const r = res(); await h({ headers: {}, query: {}, ...req }, r); return r; };
  const com = (token: string, extra: any = {}) => ({ headers: { authorization: `Bearer ${token}` }, ...extra });
  beforeEach(() => { process.env.DASHBOARD_PASSWORD = "senha-unica-de-teste"; delete process.env.APIFY_TOKEN; definirArmazem(memoria()); acesso.limparCache(); acesso.limparFreio(); });
  afterEach(() => { delete process.env.DASHBOARD_PASSWORD; delete process.env.SESSAO_SEGREDO; definirArmazem(null); acesso.limparCache(); });

  it("todos veem o que já foi buscado; só quem faz estudos dispara uma busca nova", async () => {
    const dono = await acesso.criarDono({ nome: "Dono", email: "dono@exemplo.com", senha: "senha-do-dono-123" });
    const tokenDono = criarTokenUsuario(dono.id).token;
    const criar = async (nome: string, email: string, papel: string, extra: any = {}) => {
      const c = (await chama(usuarios, com(tokenDono, { method: "POST", body: { acao: "criar", nome, email, papel, ...extra } }))).body;
      await acesso.definirNovaSenha(c.usuario.id, c.senhaProvisoria, "senha-propria-de-teste-1");
      return criarTokenUsuario(c.usuario.id).token;
    };
    const master = await criar("Ana Master", "ana@exemplo.com", "master");
    const uni = await criar("Caio Gama", "caio@exemplo.com", "unidades", { unidades: ["Gama"] });
    const gama = COORDENADAS_UNIDADES[Object.entries(UNIT_NAMES).find(([, n]) => n === "Gama")![0]];
    // busca de academias da área já guardada (como se o Google tivesse respondido)
    const { gravarJson } = await import("../../../server/armazem.js" as string);
    await gravarJson(chaveDaBusca(gama, 2, "academias"), { em: new Date().toISOString(), categoria: "academias", rotulo: "Academias", c: gama, raioKm: 2, total: 1, lugares: [{ id: A, nome: "Academia Exemplo", endereco: "", c: gama, km: 0.1, rede: null }] });
    const api = (token: string, body: any) => chama(royaltiesApi, com(token, { method: "POST", query: { modulo: "estudos" }, body }));
    const pedido = { acao: "pico-academias", c: gama, raioKm: 2, ids: [A] };
    expect((await api(uni, pedido)).code).toBe(200);
    expect((await api(master, pedido)).body.porId).toEqual({ [A]: null });
    expect((await api(uni, { ...pedido, iniciar: true })).code).toBe(403);
    expect((await api(master, { ...pedido, iniciar: true })).code).toBe(403);
    expect((await api(tokenDono, { ...pedido, iniciar: true })).code).toBe(503); // sem chave da Apify no teste
    expect((await api(master, { ...pedido, ids: [B] })).code).toBe(400); // academia fora da busca da área
  });
});
