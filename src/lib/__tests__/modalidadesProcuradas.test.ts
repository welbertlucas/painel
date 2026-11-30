import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { TERMOS, entradaDoRoboModalidades, lerLinhas, modalidadesDaCidade, moradoresDaCidade } from "../../../server/modalidadesCidade.js";
// @ts-expect-error módulos JS do servidor
import * as acesso from "../../../server/acesso.js";
// @ts-expect-error módulos JS do servidor
import { criarTokenUsuario } from "../../../api/_auth.js";
// @ts-expect-error módulos JS do servidor
import usuarios from "../../../api/usuarios.js";
// @ts-expect-error módulos JS do servidor
import royaltiesApi from "../../../api/royalties.js";
import { MODALIDADES, TERMOS_REFERENCIA, leituraDeModalidades, tabelaDeModalidades, type RespostaModalidades } from "@/lib/modalidadesProcuradas";

// Cidades e pessoas INVENTADAS; os volumes de "Cidade Grande" são os do teste de Goiânia de 28/11/2026. A Apify e o IBGE são simulados.
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const PONTO: [number, number] = [-16.68, -49.26];
const CIDADE = { cidade: "Cidade Grande", uf: "GO" };
const VOLUMES: Record<string, [number, string]> = {
  academia: [22200, "flat"], "musculação": [260, "rising"], "academia 24 horas": [140, "flat"], crossfit: [2900, "falling"], "cross training": [140, "rising"],
  "muay thai": [4400, "flat"], "jiu jitsu": [3600, "flat"], boxe: [720, "flat"], "aula de luta": [30, "rising"], "aula de dança": [170, "flat"], zumba: [140, "flat"],
  fitdance: [390, "flat"], ritmos: [390, "flat"], pilates: [3600, "flat"], "aula de pilates": [110, "flat"], "studio de pilates": [90, "flat"], yoga: [720, "flat"],
  "aula de yoga": [40, "falling"], spinning: [1600, "flat"], "aula de spinning": [260, "flat"], "bike indoor": [170, "flat"], "treino funcional": [210, "flat"],
  funcional: [390, "flat"], "natação": [1900, "flat"], "aula de natação": [170, "flat"], "hidroginástica": [390, "flat"], "aulas coletivas": [10, "flat"],
  "ginástica": [320, "rising"], hyrox: [1000, "rising"], "treino hyrox": [30, "rising"], "academia hyrox": [10, "rising"],
};
const linhasDoRobo = () => [...Object.entries(VOLUMES).map(([keyword, [v, t]]) => ({ keyword, avgMonthlySearches: v, trendDirection: t, status: "delivered" })), { status: "run_summary", _summary: true }];

/** Apify e IBGE de mentira. `limiteDoDia`: o robô responde que a busca grátis do dia já foi usada. */
function servicosFalsos({ usado = 0.8, limite = 5, limiteDoDia = false } = {}) {
  const pedidos: { url: string; metodo: string; corpo?: any }[] = [];
  let conferencias = 0;
  const fetcher = async (url: string, op: any = {}) => {
    pedidos.push({ url, metodo: op.method ?? "GET", corpo: op.body ? JSON.parse(op.body) : undefined });
    const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
    if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: limite }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-11-30T23:59:59.999Z" } } });
    if (url.includes("/acts/steadyfetch~keyword-search-volume-scraper/runs")) return ok({ data: { id: "RunModal123" } });
    if (url.includes("/actor-runs/RunModal123")) return ok({ data: { status: ++conferencias >= 2 ? "SUCCEEDED" : "RUNNING", defaultDatasetId: "DadosModal", usageTotalUsd: 0.56 } });
    if (url.includes("/datasets/DadosModal/items")) return ok(limiteDoDia ? TERMOS.map((k: string) => ({ keyword: k, status: "plan_limit_reached" })) : linhasDoRobo());
    if (url.includes("/localidades/estados/GO/municipios")) return ok([{ id: 1, nome: "Outra" }, { id: 5208707, nome: "Cidade Grande" }]);
    if (url.includes("/agregados/4709/")) return ok([{ resultados: [{ series: [{ serie: { 2022: "1437366" } }] }] }]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetcher, pedidos };
}
const comVolumes = (): Pick<RespostaModalidades, "termos" | "moradores"> => ({
  moradores: 1_437_366,
  termos: Object.fromEntries(Object.entries(VOLUMES).map(([k, [v, t]]) => [k, { buscas: v, tendencia: ({ flat: "estável", rising: "subindo", falling: "caindo" } as const)[t as "flat"] }])),
});

describe("modalidades procuradas: termos, tabela e leitura", () => {
  it("os termos da tela são exatamente os que o servidor busca", () => {
    expect([...TERMOS_REFERENCIA, ...MODALIDADES.flatMap((m) => m.termos)].sort()).toEqual([...TERMOS].sort());
    expect(entradaDoRoboModalidades(CIDADE)).toMatchObject({ country: "BR", location: "Cidade Grande, Goiás", mode: "metrics-only", keywords: TERMOS });
  });

  it("soma os jeitos de buscar, ordena pela procura e calcula a cada mil moradores", () => {
    const t = tabelaDeModalidades(comVolumes(), null);
    expect(t.map((l) => [l.id, l.buscas])).toEqual([["lutas", 8750], ["pilates", 3800], ["cross", 3040], ["natacao", 2460], ["bike", 2030], ["danca", 1090], ["hyrox", 1040], ["yoga", 760], ["funcional", 600], ["coletivas", 330]]);
    expect(t[0].porMil).toBe(6.1);
    expect(t.find((l) => l.id === "cross")!.tendencia).toBe("caindo"); // a do termo mais buscado (crossfit)
    expect(t.find((l) => l.id === "hyrox")).toMatchObject({ tendencia: "subindo", emAlta: true, oferta: null });
    expect(t.some((l) => l.oportunidade)).toBe(false); // sem a oferta das concorrentes não há oportunidade
  });

  it("oportunidade: compara as modalidades entre si (buscas por concorrente que oferece, o dobro da mediana ou mais)", () => {
    // os números da área de Goiânia de 29/11/2026: 80 concorrentes consultadas
    const goiania = { lutas: 4, pilates: 5, cross: 5, natacao: 0, bike: 2, danca: 2, yoga: 3, funcional: 9, coletivas: 3 };
    const t = tabelaDeModalidades(comVolumes(), { consultadas: 80, porServico: goiania });
    expect(t.filter((l) => l.oportunidade).map((l) => l.id)).toEqual(["lutas", "natacao"]); // 1.750 e 2.460 buscas por concorrente; a mediana é 507
    expect(t.find((l) => l.id === "pilates")!.oferta).toEqual({ n: 5, de: 80 });
    expect(t.find((l) => l.id === "hyrox")!.oportunidade).toBe(false); // oferta não medida
    const texto = leituraDeModalidades({ cidade: "Cidade Grande", em: "2026-11-28T12:00:00Z", ...comVolumes() }, t).join(" ");
    expect(texto).toMatch(/^Em Cidade Grande, as modalidades mais buscadas no Google por mês são lutas \(8\.750\), pilates \(3\.800\) e cross \(3\.040\); a palavra "academia" tem 22\.200 buscas/);
    expect(texto).toMatch(/Oportunidade: lutas e natação \/ hidroginástica têm muita procura para pouca oferta, pelo menos o dobro do comum entre as modalidades da área\. Buscas por mês para cada concorrente que oferece: 1\.750 em lutas e 2\.460 em natação \/ hidroginástica, nenhuma oferece\./);
    expect(texto.match(/para cada concorrente que oferece/g)).toHaveLength(1); // sem a repetição (correção pedida pelo dono, 29/11/2026)
    // uma oportunidade só: a frase curta de sempre
    const uma = leituraDeModalidades({ cidade: "Cidade Grande", em: "2026-11-28T12:00:00Z", ...comVolumes() }, t.map((l) => ({ ...l, oportunidade: l.id === "lutas" })));
    expect(uma.join(" ")).toMatch(/Oportunidade: lutas tem muita procura para pouca oferta: 1\.750 buscas por mês para cada concorrente que oferece, pelo menos o dobro/);
    expect(texto).toMatch(/Em alta: hyrox/);
    // com oferta parecida em todas, nenhuma se destaca
    const iguais = tabelaDeModalidades(comVolumes(), { consultadas: 80, porServico: { lutas: 30, pilates: 13, cross: 10, natacao: 8, bike: 7, danca: 4, yoga: 3, funcional: 2, coletivas: 1 } });
    expect(iguais.some((l) => l.oportunidade)).toBe(false);
  });

  it("cidade pequena: avisa que os volumes são baixos", () => {
    const pequena = { moradores: 30_000, termos: { pilates: { buscas: 90, tendencia: null }, "muay thai": { buscas: 70, tendencia: null } } } as const;
    const t = tabelaDeModalidades(pequena as never, null);
    expect(leituraDeModalidades({ cidade: "Cidade Pequena", em: "2026-11-28T12:00:00Z", ...pequena } as never, t).join(" ")).toMatch(/volumes desta cidade são baixos \(160 buscas/);
  });

  it("lê as linhas do robô: entregues, sem dado, limite do dia e cidade recusada", () => {
    expect(lerLinhas(linhasDoRobo()).termos.hyrox).toEqual({ buscas: 1000, tendencia: "subindo" });
    expect(lerLinhas([{ keyword: "zumba", status: "nothing_found" }]).termos.zumba).toEqual({ buscas: 0, tendencia: null });
    expect(lerLinhas([{ keyword: "zumba", status: "plan_limit_reached" }]).limiteDoDia).toBe(true);
    expect(lerLinhas([{ status: "not_accepted", statusReason: "location" }]).recusada).toBe(true);
  });
});

describe("modalidades procuradas: busca, limite do dia, trava de saldo e guardado", () => {
  let mem: ReturnType<typeof memoria>;
  const cidadeDe = async () => CIDADE;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  it("sem iniciar não fala com a Apify; com iniciar busca, guarda com os moradores do IBGE e não busca de novo por 90 dias", async () => {
    const { fetcher, pedidos } = servicosFalsos();
    const agora = Date.parse("2026-11-28T12:00:00Z");
    expect(await modalidadesDaCidade({ c: PONTO }, { fetcher, agora, cidadeDe })).toMatchObject({ cidade: "Cidade Grande", em: null });
    expect(pedidos).toHaveLength(0);
    expect(await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora, cidadeDe })).toMatchObject({ busca: "RunModal123", estado: "rodando" });
    const run = pedidos.find((p) => p.metodo === "POST")!;
    expect(JSON.stringify(run.corpo)).not.toContain("-16.68"); // o ponto não vai para a Apify
    expect(run.url).toContain("maxTotalChargeUsd=0.7");
    expect((await modalidadesDaCidade({ c: PONTO, busca: "RunModal123" }, { fetcher, agora, cidadeDe })).estado).toBe("rodando");
    const r = await modalidadesDaCidade({ c: PONTO, busca: "RunModal123" }, { fetcher, agora, cidadeDe });
    expect(r).toMatchObject({ estado: "pronta", moradores: 1437366 });
    expect(r.termos.pilates).toEqual({ buscas: 3600, tendencia: "estável" });
    const antes = pedidos.length;
    expect((await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora: agora + 89 * 864e5, cidadeDe })).busca).toBeUndefined();
    expect(pedidos.length).toBe(antes);
  });

  it("1 busca nova por dia: outra cidade no mesmo dia fica para amanhã, sem chamar a Apify", async () => {
    const { fetcher, pedidos } = servicosFalsos();
    const agora = Date.parse("2026-11-28T12:00:00Z");
    await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora, cidadeDe });
    const antes = pedidos.length;
    const outra = await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora: agora + 60e3, cidadeDe: async () => ({ cidade: "Outra", uf: "GO" }) });
    expect(outra).toMatchObject({ adiada: true, tentarEm: "2026-11-29T00:00:00.000Z" });
    expect(pedidos.length).toBe(antes);
    // no dia seguinte (UTC) busca
    expect((await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora: Date.parse("2026-11-29T01:00:00Z"), cidadeDe: async () => ({ cidade: "Outra", uf: "GO" }) })).busca).toBe("RunModal123");
  });

  it("se o robô responde que o dia já foi usado, nada é guardado e a cidade fica para amanhã", async () => {
    const { fetcher } = servicosFalsos({ limiteDoDia: true });
    await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher, cidadeDe });
    await modalidadesDaCidade({ c: PONTO, busca: "RunModal123" }, { fetcher, cidadeDe });
    expect(await modalidadesDaCidade({ c: PONTO, busca: "RunModal123" }, { fetcher, cidadeDe })).toMatchObject({ estado: "adiada", adiada: true, em: null });
    expect(mem.m.has("estudos/modalidades/go-cidade-grande.json")).toBe(false);
  });

  it("não busca se passaria de 80% do limite do mês; sem cidade, não busca", async () => {
    const cheio = servicosFalsos({ usado: 3.6 });
    expect(await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher: cheio.fetcher, cidadeDe })).toMatchObject({ semSaldo: true });
    expect(cheio.pedidos.some((p) => p.metodo === "POST")).toBe(false);
    expect(await modalidadesDaCidade({ c: PONTO, iniciar: true }, { fetcher: cheio.fetcher, cidadeDe: async () => null })).toMatchObject({ semCidade: true });
    await expect(modalidadesDaCidade({ c: [0, 0] }, { fetcher: cheio.fetcher, cidadeDe })).rejects.toThrow();
  });

  it("moradores: IBGE fora do ar ou cidade não achada devolve null", async () => {
    expect(await moradoresDaCidade({ cidade: "Cidade Grande", uf: "GO" }, { fetcher: servicosFalsos().fetcher })).toBe(1437366);
    expect(await moradoresDaCidade({ cidade: "Nenhuma", uf: "GO" }, { fetcher: servicosFalsos().fetcher })).toBeNull();
    expect(await moradoresDaCidade({ cidade: "Cidade Grande", uf: "GO" }, { fetcher: async () => { throw new Error("fora"); } })).toBeNull();
  });
});

describe("API e PDF: modalidades procuradas", () => {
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
  beforeEach(() => { process.env.DASHBOARD_PASSWORD = "senha-unica-de-teste"; delete process.env.APIFY_TOKEN; delete process.env.MAPBOX_TOKEN; definirArmazem(memoria()); acesso.limparCache(); acesso.limparFreio(); });
  afterEach(() => { delete process.env.DASHBOARD_PASSWORD; delete process.env.SESSAO_SEGREDO; definirArmazem(null); acesso.limparCache(); });

  it("unidade não vê; Master só lê; só quem faz estudos dispara a busca", async () => {
    const dono = await acesso.criarDono({ nome: "Dono", email: "dono@exemplo.com", senha: "senha-do-dono-123" });
    const tokenDono = criarTokenUsuario(dono.id).token;
    const criar = async (nome: string, email: string, papel: string, extra: any = {}) => {
      const c = (await chama(usuarios, com(tokenDono, { method: "POST", body: { acao: "criar", nome, email, papel, ...extra } }))).body;
      await acesso.definirNovaSenha(c.usuario.id, c.senhaProvisoria, "senha-propria-de-teste-1");
      return criarTokenUsuario(c.usuario.id).token;
    };
    const master = await criar("Ana Master", "ana@exemplo.com", "master");
    const uni = await criar("Caio Gama", "caio@exemplo.com", "unidades", { unidades: ["Gama"] });
    const api = (token: string, body: any) => chama(royaltiesApi, com(token, { method: "POST", query: { modulo: "estudos" }, body }));
    const pedido = { acao: "modalidades-cidade", c: PONTO };
    expect((await api(uni, pedido)).code).toBe(403);
    expect((await api(master, { ...pedido, iniciar: true })).code).toBe(403);
    expect((await api(master, pedido)).code).toBe(503); // sem chave do Mapbox no teste: chegou na busca da cidade
    expect((await api(tokenDono, { ...pedido, iniciar: true })).code).toBe(503);
  });

  it("PDF: sem busca não entra; com busca, leitura, barras e tabela com a oferta", async () => {
    const { secaoDeModalidades } = await import("@/components/estudos/pdfPonto");
    const r = { cidade: "Cidade Grande", em: "2026-11-28T12:00:00Z", ...comVolumes() };
    expect(secaoDeModalidades({ resposta: { ...r, em: null }, linhas: [] })).toBeNull();
    const linhas = tabelaDeModalidades(r, { consultadas: 40, porServico: { lutas: 3, pilates: 12, cross: 9, natacao: 8, bike: 7, danca: 6, yoga: 5, funcional: 4, coletivas: 2 } });
    const s = secaoDeModalidades({ resposta: r, linhas })!;
    expect(s.titulo).toBe("Modalidades Procuradas");
    expect(s.tabela!.linhas[0]).toEqual(["Lutas", "8.750", "6,1", "estável", "3 de 40", "oportunidade"]); // 2.188 por concorrente; mediana 304
    expect(s.tabela!.linhas.find((l) => l[0] === "Hyrox")).toEqual(["Hyrox", "1.040", "0,7", "subindo", "não medido", "em alta"]);
    expect(s.grafico?.tipo).toBe("barras");
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const blob = (await gerarPdfDoEstudo({ arquivo: "m.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    expect(blob.size).toBeGreaterThan(1000);
  });

  it("PDF: a nota de rodapé fica na mesma página da tabela, mesmo com o Hyrox (pedido do dono, 30/11/2026)", async () => {
    const { secaoDeModalidades } = await import("@/components/estudos/pdfPonto");
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const r = { cidade: "Cidade Grande", em: "2026-11-28T12:00:00Z", ...comVolumes() };
    const linhas = tabelaDeModalidades(r, { consultadas: 80, porServico: { lutas: 3, pilates: 3, cross: 1, natacao: 2, bike: 2, danca: 4, yoga: 1, funcional: 4, coletivas: 4 } }, { n: 1, de: 80 });
    const hyrox = "1 academia parceira oficial do Hyrox a 2,1 km da região (Academia Teste Um), e mais 2 entre 5 e 10 km (Academia Teste Dois e Academia Teste Três); a procura está subindo na cidade e a oferta ainda é pequena perto do ponto, então vale olhar o espaço para treino funcional de estação com calma na visita.";
    const s = secaoDeModalidades({ resposta: r, linhas, hyrox })!;
    const blob = (await gerarPdfDoEstudo({ arquivo: "m.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    const paginas = (await blob.text()).match(/\/Type \/Page\b(?!s)/g)?.length;
    expect(paginas).toBe(2); // a página "Ponto" e a de Modalidades, sem uma terceira só com a nota
  });
});
