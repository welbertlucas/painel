import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { CAMPOS_DO_ROBO, PAGINAS_PADRAO, anuncioDoItem, completarCodigos, ehInauguracao, anunciosParaTela, concluirLeitura, entradaDoRoboAnuncios, juntarRepetidos, lerAnunciosDaSemana, pracaDaUnidade, pracaDoTexto, precosDoTexto, salvarPaginas } from "../../../server/anunciosConcorrentes.js";
import { blocosDaConcorrencia, pedacosComPreco } from "@/lib/concorrencia";

// Textos dos anúncios INVENTADOS (os nomes das redes e páginas são públicos). A Apify é simulada.
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const AGORA = Date.parse("2026-12-01T11:00:00Z");
const item = (pagina: string, texto: string, extra: object = {}) => ({ page_name: pagina, input: pagina, start_date: 1795000000, snapshot: { title: null, body: { text: texto } }, ...extra });
const ITENS = [
  item("Bluefit", "Promoção de verão: matrícula grátis em todas as unidades."),
  item("Bluefit", "Promoção de verão: matrícula grátis em todas as unidades.", { start_date: 1794000000 }),
  item("Panobianco Academia", "A Panobianco está chegando em Planaltina! Condomínio Exemplo."),
  item("Smart Fit", "A Smart Fit Cidade Distante está chegando! Rua Inventada, 1."),
  item("Bluefit Setor Bueno T8", "1º mês por R$ 9,90 no Gold Plus. Demais meses R$ 189,90."),
  item("Skyfit Academia - DF Avenida Sul", "Pague 3 meses e treine 4."),
];

describe("concorrência: leitura dos anúncios", () => {
  it("praça, rede, preços e inauguração; só dados públicos do anúncio", () => {
    const a = anuncioDoItem({ ...ITENS[4], reach_estimate: 1000, page_profile_uri: "x" }, PAGINAS_PADRAO);
    expect(a).toEqual({ id: null, paginaId: null, pagina: "Bluefit Setor Bueno T8", rede: "Bluefit", praca: "goiania", nacional: false, titulo: null, texto: "1º mês por R$ 9,90 no Gold Plus. Demais meses R$ 189,90.", desde: "2026-11-18", precos: ["R$ 9,90", "R$ 189,90"], inauguracao: false });
    expect(anuncioDoItem({ ...ITENS[4], ad_archive_id: "1137116429236320", page_id: "1664980053750788" }, PAGINAS_PADRAO)).toMatchObject({ id: "1137116429236320", paginaId: "1664980053750788" });
    expect(anuncioDoItem({ ...ITENS[4], ad_archive_id: "javascript:alert(1)" }, PAGINAS_PADRAO).id).toBeNull();
    expect(anuncioDoItem(ITENS[2], PAGINAS_PADRAO)).toMatchObject({ rede: "Panobianco", praca: "df", nacional: true, inauguracao: true });
    expect(anuncioDoItem(ITENS[3], PAGINAS_PADRAO)).toMatchObject({ praca: "nacional", inauguracao: true });
    expect(anuncioDoItem(item("Bluefit", ""), PAGINAS_PADRAO)).toBeNull();
    expect(anuncioDoItem(item("Skyfit Academia - Egas", "A Black Sky chegou na SkyFit Egas: R$ 9,90."), PAGINAS_PADRAO).inauguracao).toBe(false);
    expect(pracaDoTexto("unidade nova em Águas Lindas")).toBe("df");
    // letras "estilizadas" do Instagram (negrito em Unicode) e "estamos chegando"
    expect(ehInauguracao("A MELHOR ACADEMIA DA REGIÃO FOI 𝗜𝗡𝗔𝗨𝗚𝗨𝗥𝗔𝗗𝗔!")).toBe(true);
    expect(ehInauguracao("🚩 𝗘𝗦𝗧𝗔𝗠𝗢𝗦 𝗖𝗛𝗘𝗚𝗔𝗡𝗗𝗢!")).toBe(true);
    expect(ehInauguracao("Black Friday: 1º mês por R$ 9,90")).toBe(false);
    expect(precosDoTexto("de R$189,90 por R$ 9,90 e R$ 1.200,00")).toEqual(["R$ 189,90", "R$ 9,90", "R$ 1.200,00"]);
    expect(pracaDaUnidade("Salvador Pro-BA")).toBe("salvador");
    expect(pracaDaUnidade("Goiânia Pro-GO")).toBe("goiania");
    expect(pracaDaUnidade("Taguatinga")).toBe("df");
    // Ironberg (pedido do dono): página da marca como nacional e a de Brasília no DF
    expect(anuncioDoItem(item("Ironberg Brasília I - A Maior Academia do Mundo", "Matrícula isenta na unidade nova."), PAGINAS_PADRAO)).toMatchObject({ rede: "Ironberg", praca: "df", nacional: false });
    expect(anuncioDoItem(item("Ironberg CT", "Treino sério."), PAGINAS_PADRAO)).toMatchObject({ rede: "Ironberg", praca: "nacional", nacional: true });
    // redes locais acrescentadas pelo dono
    expect(anuncioDoItem(item("Engenharia do Corpo Goiânia T7", "Plano Start."), PAGINAS_PADRAO)).toMatchObject({ rede: "Engenharia do Corpo", praca: "goiania", nacional: false });
    expect(anuncioDoItem(item("Corpo e Saude Qe40", "Venha treinar."), PAGINAS_PADRAO)).toMatchObject({ rede: "Corpo e Saúde", praca: "df" });
    expect(anuncioDoItem(item("Academia Gaviões 24Hs - Gama", "Black Gaviões."), PAGINAS_PADRAO)).toMatchObject({ rede: "Gaviões", praca: "df" });
    expect(anuncioDoItem(item("SynC Sudoeste", "Em breve, no Sudoeste."), PAGINAS_PADRAO)).toMatchObject({ rede: "SynC", praca: "df" });
    expect(anuncioDoItem(item("Companhia Athletica - Brasilia", "Black Friday."), PAGINAS_PADRAO)).toMatchObject({ rede: "Companhia Athletica", praca: "df" });
    expect(anuncioDoItem(item("Bodytech", "Natação na Bodytech."), PAGINAS_PADRAO)).toMatchObject({ rede: "Bodytech", nacional: true });
    expect(anuncioDoItem(item("Academia Evolve", "Nova unidade."), PAGINAS_PADRAO)).toMatchObject({ rede: "Evolve", praca: "df", inauguracao: true });
  });

  it("versões repetidas viram uma (com a data mais antiga); a tela separa inaugurações, promoções locais e campanhas nacionais", () => {
    const xs = juntarRepetidos(ITENS.map((i) => anuncioDoItem(i, PAGINAS_PADRAO)).filter(Boolean)).map((a: any) => ({ ...a, novo: false }));
    expect(xs).toHaveLength(5);
    expect(xs.find((a: any) => a.pagina === "Bluefit")).toMatchObject({ versoes: 2, desde: "2026-11-06" });
    const b = blocosDaConcorrencia(xs);
    expect(b.inauguracoes.map((a) => a.pagina)).toEqual(["Panobianco Academia"]);
    expect(b.inauguracoesFora).toBe(1);
    expect(b.locais.map((l) => [l.praca, l.anuncios.map((a) => a.pagina)])).toEqual([["df", ["Skyfit Academia - DF Avenida Sul"]], ["goiania", ["Bluefit Setor Bueno T8"]]]);
    expect(b.nacionais.map((n) => n.rede)).toEqual(["Bluefit"]);
    expect(pedacosComPreco("1º mês por R$ 9,90 agora")).toEqual([{ t: "1º mês por ", preco: false }, { t: "R$ 9,90", preco: true }, { t: " agora", preco: false }]);
  });
});

describe("concorrência: leitura semanal, guarda e quem vê", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  function apifyFalsa({ usado = 0.8, itens = ITENS, status = "SUCCEEDED" } = {}) {
    const pedidos: { url: string; corpo?: any }[] = [];
    const fetcher = async (url: string, op: any = {}) => {
      pedidos.push({ url, corpo: op.body ? JSON.parse(op.body) : undefined });
      const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
      if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: 5 }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-12-31T23:59:59.999Z" } } });
      if (url.includes("/acts/jmlp~meta-ad-library-scraper/runs")) return ok({ data: { id: "RunAnuncios1" } });
      if (url.includes("/actor-runs/RunAnuncios1")) return ok({ data: { status, defaultDatasetId: "DadosAnuncios", usageTotalUsd: 0.02 } });
      // como a Apify de verdade: só devolve os campos pedidos (o teste antigo devolvia tudo e deixou passar a falta do número do anúncio)
      if (url.includes("/datasets/DadosAnuncios/items")) {
        const campos = new URL(url).searchParams.get("fields")?.split(",");
        return ok(campos ? itens.map((it: any) => Object.fromEntries(Object.entries(it).filter(([k]) => campos.includes(k)))) : itens);
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };
    return { fetcher, pedidos };
  }
  const semEspera = async () => {};

  it("lê as páginas da lista, guarda a semana e não lê de novo antes de 6 dias; marca o que é novo", async () => {
    const { fetcher, pedidos } = apifyFalsa();
    expect(await lerAnunciosDaSemana({ fetcher, agora: AGORA, esperar: semEspera })).toMatchObject({ rodou: true, estado: "pronta", anuncios: 5 });
    const corpo = pedidos.find((p) => p.url.includes("/runs?"))!.corpo;
    expect(corpo).toEqual(entradaDoRoboAnuncios(PAGINAS_PADRAO));
    expect(corpo).toMatchObject({ activeStatus: "active", maxAdsPerTarget: 15, keywordFallback: false });
    expect((await lerAnunciosDaSemana({ fetcher, agora: AGORA + 2 * 864e5, esperar: semEspera })).rodou).toBe(false);
    const t1 = await anunciosParaTela({ fetcher, agora: AGORA });
    expect(t1.anuncios.every((a: any) => a.novo === false)).toBe(true); // primeira leitura: nada "novo"
    // semana seguinte com um anúncio a mais
    const g2 = apifyFalsa({ itens: [...ITENS, item("Skyfit Academia - Egas", "Black Sky: R$ 9,90 no primeiro mês.")] });
    await lerAnunciosDaSemana({ fetcher: g2.fetcher, agora: AGORA + 7 * 864e5, esperar: semEspera });
    const t2 = await anunciosParaTela({ fetcher: g2.fetcher, agora: AGORA + 7 * 864e5 });
    expect(t2.anuncios.filter((a: any) => a.novo).map((a: any) => a.pagina)).toEqual(["Skyfit Academia - Egas"]);
    expect([...mem.m.keys()].filter((k) => k.startsWith("marketing/concorrencia/semana-"))).toHaveLength(2);
    expect(JSON.stringify([...mem.m.values()])).not.toMatch(/reach_estimate|page_profile/);
  });

  it("guarda o número do anúncio e da página (a tela monta o link 'Ver o anúncio original')", async () => {
    expect(CAMPOS_DO_ROBO.split(",")).toEqual(expect.arrayContaining(["ad_archive_id", "page_id"]));
    const comNumero = ITENS.map((it, i) => ({ ...it, ad_archive_id: String(1000000000 + i), page_id: "2000000000" }));
    const { fetcher } = apifyFalsa({ itens: comNumero });
    await lerAnunciosDaSemana({ fetcher, agora: AGORA, esperar: semEspera });
    const t = await anunciosParaTela({ fetcher, agora: AGORA });
    expect(t.anuncios.every((a: any) => /^\d+$/.test(a.id) && a.paginaId === "2000000000")).toBe(true);
  });

  it("leitura guardada antes da correção ganha os números uma vez só, lendo de novo o resultado do robô (sem rodar o robô)", async () => {
    const semNumero = juntarRepetidos(ITENS.map((it) => anuncioDoItem(it, PAGINAS_PADRAO)).filter(Boolean)).map((a: any) => ({ ...a, id: null, paginaId: null, novo: false }));
    const em = new Date(AGORA - 864e5).toISOString();
    mem.m.set("marketing/concorrencia/ultima.json", { em, anuncios: semNumero });
    mem.m.set("marketing/concorrencia/andamento.json", { em, busca: "RunAnuncios1", paginas: PAGINAS_PADRAO, terminada: true, estado: "pronta" });
    const comNumero = ITENS.map((it, i) => ({ ...it, ad_archive_id: String(1000000000 + i), page_id: "2000000000" }));
    const { fetcher, pedidos } = apifyFalsa({ itens: comNumero });
    const t = await anunciosParaTela({ fetcher, agora: AGORA });
    expect(t.anuncios.every((a: any) => a.id)).toBe(true);
    expect(pedidos.some((p) => p.url.includes("/runs?"))).toBe(false); // não disparou o robô (só leu o resultado guardado, sem custo)
    const n = pedidos.length;
    await anunciosParaTela({ fetcher, agora: AGORA });
    expect(pedidos.length).toBe(n); // segunda abertura: nada mais na Apify
    expect((mem.m.get("marketing/concorrencia/andamento.json") as any)).toMatchObject({ codigos: true, codigosCompletados: 5 });
    // anúncio que já tem número fica como está; texto que não está no resultado fica sem
    const { anuncios, completados } = completarCodigos([{ ...semNumero[0], id: "999999999" }, { ...semNumero[1], texto: "outro texto" }], comNumero, PAGINAS_PADRAO);
    expect(completados).toBe(0);
    expect(anuncios.map((a: any) => a.id)).toEqual(["999999999", null]);
  });

  it("unidade vê o nacional e a própria praça; só o dono recebe a lista de páginas", async () => {
    const { fetcher } = apifyFalsa();
    await lerAnunciosDaSemana({ fetcher, agora: AGORA, esperar: semEspera });
    const df = await anunciosParaTela({ pracas: ["df"], fetcher, agora: AGORA });
    expect(df.anuncios.map((a: any) => a.pagina).sort()).toEqual(["Bluefit", "Panobianco Academia", "Skyfit Academia - DF Avenida Sul", "Smart Fit"]);
    expect(df.paginas).toBeUndefined();
    const dono = await anunciosParaTela({ podeEditar: true, fetcher, agora: AGORA });
    expect(dono.anuncios).toHaveLength(5);
    expect(dono.paginas).toHaveLength(PAGINAS_PADRAO.length);
  });

  it("página local tirada da lista some da tela sem esperar a próxima leitura; a regra nova de inauguração vale para o já lido", async () => {
    const { fetcher } = apifyFalsa({ itens: [...ITENS, item("Bluefit Setor Bueno T8", "𝗘𝗦𝗧𝗔𝗠𝗢𝗦 𝗖𝗛𝗘𝗚𝗔𝗡𝗗𝗢 no Setor Exemplo!")] });
    await lerAnunciosDaSemana({ fetcher, agora: AGORA, esperar: semEspera });
    const antes = await anunciosParaTela({ fetcher, agora: AGORA });
    expect(antes.anuncios.find((a: any) => /Setor Exemplo/.test(a.texto)).inauguracao).toBe(true);
    await salvarPaginas(PAGINAS_PADRAO.filter((p: any) => p.nome !== "Bluefit Setor Bueno T8"));
    const depois = await anunciosParaTela({ fetcher, agora: AGORA });
    expect(depois.anuncios.some((a: any) => a.pagina === "Bluefit Setor Bueno T8")).toBe(false);
    expect(depois.anuncios.length).toBe(antes.anuncios.length - 2);
  });

  it("nome da página na Meta com espaço especial ou caractere invisível continua sendo a mesma página da lista", async () => {
    const nomeMeta = "Skyfit Academia\u00a0- DF\u200b Avenida Sul";
    expect(anuncioDoItem(item(nomeMeta, "Pague 3 meses e treine 4."), PAGINAS_PADRAO)).toMatchObject({ praca: "df", nacional: false });
    const { fetcher } = apifyFalsa({ itens: [item(nomeMeta, "Pague 3 meses e treine 4.")] });
    await lerAnunciosDaSemana({ fetcher, agora: AGORA, esperar: semEspera });
    expect((await anunciosParaTela({ fetcher, agora: AGORA })).anuncios).toHaveLength(1);
  });

  it("limite do mês, robô que falhou e lista de páginas editada", async () => {
    expect(await lerAnunciosDaSemana({ fetcher: apifyFalsa({ usado: 3.99 }).fetcher, agora: AGORA, esperar: semEspera })).toMatchObject({ rodou: false, motivo: "limite de buscas do mês" });
    expect(await lerAnunciosDaSemana({ fetcher: apifyFalsa({ status: "FAILED" }).fetcher, agora: AGORA, esperar: semEspera })).toMatchObject({ rodou: true, estado: "falhou" });
    expect(await concluirLeitura({ fetcher: apifyFalsa().fetcher, agora: AGORA })).toEqual({ estado: "nenhuma" });
    expect(await salvarPaginas([{ nome: "Bluefit", praca: "nacional" }, { nome: "bluefit", praca: "nacional" }, { nome: "Nova Página", praca: "goiania" }])).toEqual([{ nome: "Bluefit", praca: "nacional" }, { nome: "Nova Página", praca: "goiania" }]);
    await expect(salvarPaginas([{ nome: "X", praca: "lua" }])).rejects.toThrow();
    const { fetcher, pedidos } = apifyFalsa();
    await lerAnunciosDaSemana({ fetcher, agora: AGORA + 30 * 864e5, esperar: semEspera, forcar: true });
    expect(pedidos.find((p) => p.url.includes("/runs?"))!.corpo.pageIDs).toEqual(["Bluefit", "Nova Página"]);
  });

  it("tela: antes de carregar, nada", async () => {
    const { ConcorrenciaTab } = await import("@/components/tabs/ConcorrenciaTab");
    expect(renderToString(createElement(ConcorrenciaTab))).toContain("Carregando");
  });
});
