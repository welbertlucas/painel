import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { CAMINHO_FOTOS, PERFIS_PADRAO, fotosVisiveis, idDaFotoConcorrente, custoMaximo, entradaDoRoboInstagram, instagramParaTela, lerInstagramDaSemana, perfilDoItem, postDoItem } from "../../../server/instagramConcorrentes.js";
import { usuarioDaRede, temFoto, ehPostDeOferta, filtrarPerfis, linkDoPerfil, linkDoPost, numeroCurto, ofertasRecentes, ordenarResumos, resumoDoPerfil, type PerfilConcorrente } from "@/lib/instagramConcorrentes";
import { ConcorrenciaInstagram } from "@/components/ConcorrenciaInstagram";

// Legendas e números INVENTADOS (os @ das redes são públicos). A Apify é simulada.
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const AGORA = Date.parse("2026-12-01T11:30:00Z");
const dia = (n: number) => new Date(AGORA - n * 864e5).toISOString();
const post = (n: number, legenda: string, extra: object = {}) => ({ shortCode: `Cod${n}abc`, type: "Video", timestamp: dia(n), caption: legenda, likesCount: 100, commentsCount: 10, displayUrl: "https://cdn.exemplo/x.jpg", ownerUsername: "x", latestComments: [{ text: "oi", ownerUsername: "fulano" }], ...extra });
const item = (usuario: string, seguidores: number, posts: object[]) => ({ username: usuario, fullName: `Nome ${usuario}`, followersCount: seguidores, postsCount: 500, verified: true, latestPosts: posts, biography: "bio", profilePicUrl: "https://cdn.exemplo/p.jpg" });

describe("Instagram das concorrentes: leitura do robô", () => {
  it("guarda só o público: legenda, data, tipo e totais; curtidas ocultas viram null; código estranho é descartado", () => {
    expect(postDoItem(post(1, "Treino de hoje"))).toEqual({ codigo: "Cod1abc", tipo: "video", data: dia(1), fixado: false, legenda: "Treino de hoje", curtidas: 100, comentarios: 10 });
    expect(postDoItem(post(1, "x", { likesCount: -1 }))!.curtidas).toBeNull();
    expect(postDoItem(post(1, "x", { shortCode: "javascript:alert(1)" }))).toBeNull();
    const p = perfilDoItem(item("smartfit", 1000, [post(1, "a"), post(2, "b")]), PERFIS_PADRAO[0]);
    expect(p).toMatchObject({ usuario: "smartfit", rede: "Smart Fit", praca: "nacional", seguidores: 1000, postsTotal: 500, verificado: true });
    expect(JSON.stringify(p)).not.toMatch(/fulano|cdn\.exemplo|bio/);
    expect(perfilDoItem({ username: "naoexiste" }, { usuario: "naoexiste", rede: "X", praca: "df" })).toEqual({ usuario: "naoexiste", rede: "X", praca: "df", erro: "não foi possível ler o perfil" });
    expect(perfilDoItem({ username: "fechado", private: true, followersCount: 10 }, { usuario: "fechado", rede: "X", praca: "df" }).erro).toBe("perfil privado");
    expect(entradaDoRoboInstagram(PERFIS_PADRAO.slice(0, 2))).toEqual({ usernames: ["smartfit", "bluefitacademia"], includeAboutSection: false });
    // a lista aprovada pelo dono: sem a World Gym, com os institucionais conferidos por ele
    expect(PERFIS_PADRAO.map((p: { usuario: string }) => p.usuario)).toEqual(expect.arrayContaining(["bluefitacademia", "bt_bodytech", "academiaevolve", "academia.corpoesaude", "bioritmo", "academiagavioes"]));
    expect(PERFIS_PADRAO.some((p: { usuario: string }) => p.usuario.startsWith("worldgym"))).toBe(false);
  });
});

describe("Instagram das concorrentes: leitura semanal e quem vê", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  function apifyFalsa({ usado = 0.8, seguidores = 1000 } = {}) {
    const pedidos: { url: string; corpo?: any }[] = [];
    const itens = [item("smartfit", seguidores, [post(1, "Black Friday: R$ 9,90 no 1º mês"), post(3, "Treino")]), item("ironbergbrasilia", 500, [post(2, "Hyrox")]), { username: "bluefitacademia" }];
    const fetcher = async (url: string, op: any = {}) => {
      pedidos.push({ url, corpo: op.body ? JSON.parse(op.body) : undefined });
      const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
      if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: 5 }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-12-31T23:59:59.999Z" } } });
      if (url.includes("/acts/apify~instagram-profile-scraper/runs")) return ok({ data: { id: "RunInsta1" } });
      if (url.includes("/actor-runs/RunInsta1")) return ok({ data: { status: "SUCCEEDED", defaultDatasetId: "DadosInsta", usageTotalUsd: 0.04 } });
      if (url.includes("/datasets/DadosInsta/items")) return ok(itens);
      return { ok: false, status: 404, json: async () => ({}) };
    };
    return { fetcher, pedidos };
  }
  const semEspera = async () => {};

  it("lê os perfis da lista, guarda a semana, não lê de novo antes de 6 dias e mostra a variação de seguidores", async () => {
    const g = apifyFalsa();
    expect(await lerInstagramDaSemana({ fetcher: g.fetcher, agora: AGORA, esperar: semEspera })).toEqual({ rodou: true, estado: "pronta", perfis: 2 });
    const disparo = g.pedidos.find((p) => p.url.includes("/runs?"))!;
    expect(disparo.url).toContain("maxTotalChargeUsd=0.5");
    expect(disparo.corpo.usernames).toHaveLength(PERFIS_PADRAO.length);
    expect([...mem.m.keys()]).toContain("marketing/concorrencia/instagram-semana-2026-12-01.json");
    expect(await lerInstagramDaSemana({ fetcher: g.fetcher, agora: AGORA + 864e5, esperar: semEspera })).toEqual({ rodou: false, motivo: "já lido esta semana" });

    const tela = await instagramParaTela({ fetcher: g.fetcher, agora: AGORA });
    expect(tela.em).toBe(new Date(AGORA).toISOString());
    expect(tela.perfis.find((p: PerfilConcorrente) => p.usuario === "bluefitacademia")).toMatchObject({ erro: "não foi possível ler o perfil" });
    expect(tela.perfis.find((p: PerfilConcorrente) => p.usuario === "selfitacademias")).toMatchObject({ erro: "não foi possível ler o perfil" });

    const g2 = apifyFalsa({ seguidores: 1200 });
    await lerInstagramDaSemana({ fetcher: g2.fetcher, agora: AGORA + 7 * 864e5, esperar: semEspera });
    const tela2 = await instagramParaTela({ fetcher: g2.fetcher, agora: AGORA + 7 * 864e5 });
    expect(tela2.anteriorEm).toBe(new Date(AGORA).toISOString());
    expect(tela2.perfis.find((p: PerfilConcorrente) => p.usuario === "smartfit")).toMatchObject({ seguidores: 1200, seguidoresAntes: 1000 });
  });

  it("trava de custo: não lê perto do limite do mês; unidades veem só os nacionais e a própria praça", async () => {
    expect(custoMaximo(15)).toBeCloseTo(0.059, 3);
    expect(await lerInstagramDaSemana({ fetcher: apifyFalsa({ usado: 3.97 }).fetcher, agora: AGORA, esperar: semEspera })).toEqual({ rodou: false, motivo: "limite de buscas do mês" });
    await lerInstagramDaSemana({ fetcher: apifyFalsa().fetcher, agora: AGORA, esperar: semEspera });
    const goiania = await instagramParaTela({ pracas: ["goiania"], agora: AGORA });
    expect(goiania.perfis.some((p: PerfilConcorrente) => p.usuario === "ironbergbrasilia")).toBe(false);
    expect(goiania.perfis.some((p: PerfilConcorrente) => p.usuario === "engenhariadocorpogoianiat7")).toBe(true);
    expect(goiania.perfis.some((p: PerfilConcorrente) => p.usuario === "smartfit")).toBe(true);
    const df = await instagramParaTela({ pracas: ["df"], agora: AGORA });
    expect(df.perfis.some((p: PerfilConcorrente) => p.usuario === "ironbergbrasilia")).toBe(true);
  });
});

describe("Instagram das concorrentes: contas da tela", () => {
  const perfil = (usuario: string, seguidores: number, posts: PerfilConcorrente["posts"], extra: Partial<PerfilConcorrente> = {}): PerfilConcorrente =>
    ({ usuario, rede: usuario, praca: "nacional", seguidores, posts, ...extra });
  const p = (n: number, legenda: string, curtidas: number | null = 90, extra = {}) => ({ codigo: `Cod${n}abc`, tipo: "video" as const, data: dia(n), fixado: false, legenda, curtidas, comentarios: 10, ...extra });

  it("frequência sem o post fixado, engajamento pela mediana, último post e posts de oferta", () => {
    const r = resumoDoPerfil(perfil("a", 1000, [p(1, "Black Friday: 50% OFF"), p(2, "Treino"), p(7, "Matrícula grátis"), p(300, "Fixado antigo", 9000, { fixado: true })], { seguidoresAntes: 950 }), AGORA);
    expect(r.postsPorSemana).toBeCloseTo(3, 5); // 3 posts em 7 dias
    expect(r.engajamento).toBeCloseTo(10, 5); // (90+10)/1000 = 10% na mediana; o fixado com 9.000 curtidas não puxa
    expect(r.diasDesdeUltimo).toBe(1);
    expect(r.ofertas).toBe(2);
    expect(r.ultimaOferta?.codigo).toBe("Cod1abc");
    expect(r.variacao).toBe(50);
    // curtidas ocultas ficam fora do engajamento
    expect(resumoDoPerfil(perfil("b", 1000, [p(1, "x", null), p(2, "y", 190)]), AGORA).engajamento).toBeCloseTo(20, 5);
  });

  it("oferta pela legenda (letras estilizadas também); links só com @ e código válidos; ordem e filtro por praça", () => {
    expect(ehPostDeOferta("𝗕𝗟𝗔𝗖𝗞 𝗙𝗥𝗜𝗗𝗔𝗬 chegou")).toBe(true);
    expect(ehPostDeOferta("Primeira mensalidade só em janeiro")).toBe(true);
    expect(ehPostDeOferta("Plano anual por R$ 119,90")).toBe(true);
    expect(ehPostDeOferta("Bom dia, bora treinar")).toBe(false);
    expect(linkDoPerfil("academia.corpoesaude")).toBe("https://www.instagram.com/academia.corpoesaude/");
    expect(linkDoPerfil("x/../y")).toBeNull();
    expect(linkDoPost("DgQiK_8Blzj")).toBe("https://www.instagram.com/p/DgQiK_8Blzj/");
    expect(linkDoPost("javascript:x")).toBeNull();
    const rs = [resumoDoPerfil(perfil("grande", 100000, [p(1, "a", 10), p(2, "b", 10)]), AGORA), resumoDoPerfil(perfil("pequeno", 1000, [p(1, "Black", 50), p(3, "c", 50)]), AGORA)];
    expect(ordenarResumos(rs, "seguidores").map((r) => r.perfil.usuario)).toEqual(["grande", "pequeno"]);
    expect(ordenarResumos(rs, "engajamento").map((r) => r.perfil.usuario)).toEqual(["pequeno", "grande"]);
    expect(ordenarResumos(rs, "ofertas").map((r) => r.perfil.usuario)).toEqual(["pequeno", "grande"]);
    expect(ofertasRecentes(rs, AGORA).map((o) => o.perfil.usuario)).toEqual(["pequeno"]);
    expect(ofertasRecentes(rs, AGORA + 30 * 864e5)).toEqual([]);
    expect(filtrarPerfis([perfil("n", 1, []), perfil("d", 1, [], { praca: "df" })], "df").map((x) => x.usuario)).toEqual(["d"]);
    expect(numeroCurto(2674006)).toBe("2,67 mi");
    expect(numeroCurto(82095)).toBe("82 mil");
    expect(numeroCurto(6326)).toBe("6.326");
  });

  it("a seção mostra a tabela, o aviso dos perfis que não abriram e a primeira leitura pendente", () => {
    const dados = { em: new Date(AGORA).toISOString(), anteriorEm: null, perfis: [perfil("smartfit", 2674006, [p(1, "Black Friday: R$ 9,90"), p(2, "Treino")]), { usuario: "naoabriu", rede: "Rede X", praca: "nacional" as const, erro: "perfil privado" }] };
    const html = renderToString(createElement(ConcorrenciaInstagram, { dados, praca: null })).replace(/<!-- -->/g, "");
    expect(html).toContain("No Instagram");
    expect(html).toContain("2.674.006");
    expect(html).toContain("Perfis acompanhados");
    expect(html).toContain("https://www.instagram.com/smartfit/");
    expect(html).toContain("Não deu para ler nesta semana (perfil privado)");
    expect(html).toContain("Ofertas no Instagram");
    expect(html).toContain("https://www.instagram.com/p/Cod1abc/");
    expect(renderToString(createElement(ConcorrenciaInstagram, { dados: null, praca: null }))).toContain("A primeira leitura do Instagram acontece na terça de manhã.");
  });
});

describe("Instagram das concorrentes: foto de perfil das redes", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); });
  afterEach(() => { definirArmazem(null); });

  it("só entrega a foto de perfil que a pessoa vê (unidade: os nacionais e a própria praça), com a rede de cada uma", async () => {
    expect(idDaFotoConcorrente("smartfit")).toBe("concorrente-smartfit"); // nunca só número: não se confunde com post ou story
    mem.m.set(CAMINHO_FOTOS, { smartfit: { foto: true, fotoEm: "2026-11-30T12:00:00Z" }, ironbergbrasilia: { foto: true }, engenhariadocorpogoianiat7: { foto: true }, bioritmo: { foto: false, tentouEm: "x" } });
    expect((await fotosVisiveis(null)).map((f: any) => f.usuario)).toEqual(["smartfit", "ironbergbrasilia", "engenhariadocorpogoianiat7"]);
    expect(await fotosVisiveis(["goiania"])).toEqual([{ usuario: "smartfit", rede: "Smart Fit", praca: "nacional" }, { usuario: "engenhariadocorpogoianiat7", rede: "Engenharia do Corpo", praca: "goiania" }]);
    // a tela recebe as fotos mesmo antes da primeira leitura dos posts
    expect((await instagramParaTela({ pracas: ["df"] })).fotos.map((f: any) => f.usuario)).toEqual(["smartfit", "ironbergbrasilia"]);
  });

  it("cada rede usa a foto do perfil nacional; sem ele, a de uma unidade; sem foto, fica a inicial", () => {
    const dados = { em: null, anteriorEm: null, perfis: [], fotos: [
      { usuario: "ironbergbrasilia", rede: "Ironberg", praca: "df" as const }, { usuario: "ironberg_ct", rede: "Ironberg", praca: "nacional" as const },
      { usuario: "engenhariadocorpoceilandiadf", rede: "Engenharia do Corpo", praca: "df" as const }] };
    expect(usuarioDaRede(dados, "Ironberg")).toBe("ironberg_ct");
    expect(usuarioDaRede(dados, "engenharia do corpo")).toBe("engenhariadocorpoceilandiadf");
    expect(usuarioDaRede(dados, "Smart Fit")).toBeNull();
    expect(usuarioDaRede(null, "Smart Fit")).toBeNull();
    expect(temFoto(dados, "ironberg_ct")).toBe(true);
    expect(temFoto(dados, "smartfit")).toBe(false);
  });
});
