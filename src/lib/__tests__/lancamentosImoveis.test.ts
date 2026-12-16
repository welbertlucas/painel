import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { enderecoDosLancamentos, entradaDoRoboLancamentos, lancamentoDoAnuncio, lancamentosDaCidade, nomeDoLink } from "../../../server/lancamentosImoveis.js";
// @ts-expect-error módulos JS do servidor
import { ehSoConsulta } from "../../../api/_auth.js";
import { lancamentosNaArea, precoCurto, resumoDosLancamentos } from "@/lib/lancamentosImoveis";

// Cidades, lançamentos e posições INVENTADOS. A Apify é simulada.
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const PONTO: [number, number] = [-10.3, -40.1];
const CIDADE = { cidade: "Cidade Exemplo", uf: "GO" };
const AGORA = Date.parse("2026-11-29T12:00:00Z");
const anuncio = (n: number, extra: object = {}) => ({
  listingId: String(n), url: `https://www.zapimoveis.com.br/lancamentos/residencial-alfa-${n}-id-${1000 + n}/?source=x`, listingType: "DEVELOPMENT",
  price: 300000 + n * 100000, usableArea: 40 + n, neighborhood: `Bairro ${n}`, latitude: -10.3 + n * 0.01, longitude: -40.1, createdAt: "2026-06-01T10:00:00Z", ...extra,
});

describe("lançamentos: leitura do anúncio e resumo da área", () => {
  it("nome sai do link; só lançamento com preço; posição arredondada; sem telefone nem corretor", () => {
    expect(nomeDoLink("https://www.zapimoveis.com.br/lancamentos/now-praca-de-c8-id-2821085420/")).toBe("Now Praca de C8");
    const l = lancamentoDoAnuncio({ ...anuncio(1), advertiserPhones: ["(00) 0000-0000"], advertiserName: "Imobiliária X" });
    expect(l).toEqual({ id: "1", nome: "Residencial Alfa 1", preco: 400000, area: 41, bairro: "Bairro 1", c: [-10.29, -40.1], desde: "2026-06-01", url: "https://www.zapimoveis.com.br/lancamentos/residencial-alfa-1-id-1001/" });
    expect(lancamentoDoAnuncio(anuncio(1, { listingType: "USED" }))).toBeNull();
    expect(lancamentoDoAnuncio(anuncio(1, { price: 0 }))).toBeNull();
    expect(lancamentoDoAnuncio(anuncio(1, { latitude: null })).c).toBeNull();
    expect(enderecoDosLancamentos({ cidade: "São José do Exemplo", uf: "GO" })).toBe("https://www.zapimoveis.com.br/lancamentos/imoveis/go+sao-jose-do-exemplo/");
    expect(entradaDoRoboLancamentos("u")).toMatchObject({ startUrls: ["u"], maxItems: 100 });
  });

  it("área: só os de dentro, do mais perto; 'novo no ZAP' é dos últimos 12 meses; frase com a faixa de preço", () => {
    const lancs = [1, 2, 3].map((n) => lancamentoDoAnuncio(anuncio(n, n === 3 ? { createdAt: "2024-01-10T00:00:00Z" } : {})));
    const semPos = lancamentoDoAnuncio(anuncio(4, { latitude: null }));
    const { itens, semLocal } = lancamentosNaArea([...lancs, semPos], { c: PONTO, dentro: (la) => la > -10.285, agora: AGORA });
    expect(itens.map((i) => [i.nome, i.recente])).toEqual([["Residencial Alfa 2", true], ["Residencial Alfa 3", false]]);
    expect(semLocal).toBe(1);
    expect(resumoDosLancamentos({ cidade: "Cidade Exemplo", em: "2026-11-29T12:00:00Z", total: 4 }, itens))
      .toMatch(/^2 lançamentos à venda na área de 10 minutos do ponto \(de 4 na cidade de Cidade Exemplo\), com preço inicial de R\$ 500 mil a R\$ 600 mil; 1 entrou em anúncio nos últimos 12 meses\./);
    expect(resumoDosLancamentos({ cidade: "Cidade Exemplo", em: "2026-11-29T12:00:00Z", total: 4 }, [])).toMatch(/^Nenhum lançamento/);
    expect(precoCurto(1_250_000)).toBe("R$ 1,3 milhão");
    expect(precoCurto(2_400_000)).toBe("R$ 2,4 milhões");
  });
});

describe("lançamentos: busca na Apify, trava de saldo e guardado", () => {
  let mem: ReturnType<typeof memoria>;
  const cidadeDe = async () => CIDADE;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  function apifyFalsa({ usado = 0.8 } = {}) {
    const pedidos: { url: string; corpo?: any }[] = [];
    let conferencias = 0;
    const fetcher = async (url: string, op: any = {}) => {
      pedidos.push({ url, corpo: op.body ? JSON.parse(op.body) : undefined });
      const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
      if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: 5 }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-11-30T23:59:59.999Z" } } });
      if (url.includes("/acts/memo23~zapimoveis-scraper/runs")) return ok({ data: { id: "RunLanc12345" } });
      if (url.includes("/actor-runs/RunLanc12345")) return ok({ data: { status: ++conferencias >= 2 ? "SUCCEEDED" : "RUNNING", defaultDatasetId: "DadosLanc", usageTotalUsd: 0.05 } });
      if (url.includes("/datasets/DadosLanc/items")) return ok([anuncio(1), anuncio(2), anuncio(2), anuncio(5, { listingType: "USED" })]);
      return { ok: false, status: 404, json: async () => ({}) };
    };
    return { fetcher, pedidos };
  }

  it("sem iniciar não gasta; com iniciar busca a seção de lançamentos da cidade; guarda 30 dias sem repetidos", async () => {
    const { fetcher, pedidos } = apifyFalsa();
    expect(await lancamentosDaCidade({ c: PONTO }, { fetcher, agora: AGORA, cidadeDe })).toMatchObject({ em: null, lancamentos: [] });
    expect(pedidos).toHaveLength(0);
    expect(await lancamentosDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora: AGORA, cidadeDe })).toMatchObject({ busca: "RunLanc12345", estado: "rodando" });
    expect(pedidos.find((p) => p.url.includes("/runs?"))!.corpo.startUrls).toEqual(["https://www.zapimoveis.com.br/lancamentos/imoveis/go+cidade-exemplo/"]);
    expect(JSON.stringify(pedidos)).not.toContain("-10.3");
    expect((await lancamentosDaCidade({ c: PONTO, busca: "RunLanc12345" }, { fetcher, agora: AGORA, cidadeDe })).estado).toBe("rodando");
    const r = await lancamentosDaCidade({ c: PONTO, busca: "RunLanc12345" }, { fetcher, agora: AGORA, cidadeDe });
    expect(r).toMatchObject({ estado: "pronta", total: 2 });
    expect([...mem.m.keys()]).toContain("estudos/lancamentos/go-cidade-exemplo.json");
    const n = pedidos.length;
    expect((await lancamentosDaCidade({ c: PONTO, iniciar: true }, { fetcher, agora: AGORA + 29 * 864e5, cidadeDe })).busca).toBeUndefined();
    expect(pedidos).toHaveLength(n);
  });

  it("limite do mês, cidade desconhecida e posição inválida", async () => {
    expect(await lancamentosDaCidade({ c: PONTO, iniciar: true }, { fetcher: apifyFalsa({ usado: 3.95 }).fetcher, agora: AGORA, cidadeDe })).toMatchObject({ semSaldo: true });
    expect(await lancamentosDaCidade({ c: PONTO, iniciar: true }, { fetcher: apifyFalsa().fetcher, agora: AGORA, cidadeDe: async () => null })).toMatchObject({ semCidade: true });
    await expect(lancamentosDaCidade({ c: [0, 0] }, { fetcher: apifyFalsa().fetcher, cidadeDe })).rejects.toThrow();
  });

  it("ler o guardado é consulta; disparar a busca não", () => {
    const req = (body: object) => ({ query: { modulo: "estudos" }, body });
    expect(ehSoConsulta(req({ acao: "lancamentos-cidade", c: PONTO }))).toBe(true);
    expect(ehSoConsulta(req({ acao: "lancamentos-cidade", c: PONTO, iniciar: true }))).toBe(false);
  });

  it("PDF: sem busca não entra; com busca, frase e tabela", async () => {
    const { secaoDeLancamentos } = await import("@/components/estudos/pdfPonto");
    expect(secaoDeLancamentos({ resposta: { cidade: "Cidade Exemplo", em: null, total: 0 }, itens: [] })).toBeNull();
    const itens = lancamentosNaArea([lancamentoDoAnuncio(anuncio(1))], { c: PONTO, dentro: () => true, agora: AGORA }).itens;
    const s = secaoDeLancamentos({ resposta: { cidade: "Cidade Exemplo", em: "2026-11-29T12:00:00Z", total: 1 }, itens })!;
    expect(s.titulo).toBe("Lançamentos Perto do Ponto");
    expect(s.tabela!.linhas[0].slice(0, 5)).toEqual(["Residencial Alfa 1", "Bairro 1", "R$ 400 mil", "41 m²", "1,1"]);
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const blob = (await gerarPdfDoEstudo({ arquivo: "l.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    expect(blob.size).toBeGreaterThan(1000);
  });
});
