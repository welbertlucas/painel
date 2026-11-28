import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { chaveCidade, enderecosDaBusca, entradaDoRoboAluguel, imovelDoAnuncio, imoveisParaAlugar, slugCidade } from "../../../server/aluguelImoveis.js";
// @ts-expect-error módulos JS do servidor
import * as acesso from "../../../server/acesso.js";
// @ts-expect-error módulos JS do servidor
import { criarTokenUsuario } from "../../../api/_auth.js";
// @ts-expect-error módulos JS do servidor
import usuarios from "../../../api/usuarios.js";
// @ts-expect-error módulos JS do servidor
import royaltiesApi from "../../../api/royalties.js";
import { faixaDeAluguel, rankingDeImoveis, resumoDoAluguel, type ImovelAluguel } from "@/lib/aluguelImoveis";

// Anúncios, cidades e pessoas INVENTADOS; a Apify e o Mapbox são simulados (nenhuma chamada de verdade).
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const PONTO: [number, number] = [-16.68, -49.26];
const CIDADE = { cidade: "Cidade Exemplo", uf: "GO" };
const anuncio = (id: string, area: number, preco: number, extra: object = {}) => ({ listingId: id, unitType: "SHED_DEPOSIT_WAREHOUSE", price: preco, usableArea: area, neighborhood: "Bairro Exemplo", street: "Rua Exemplo", latitude: -16.681, longitude: -49.261, url: `https://www.zapimoveis.com.br/imovel/exemplo-id-${id}/`, advertiserName: "Imobiliária X", advertiserPhones: ["(62) 0000-0000"], ...extra });

/** Apify de mentira: saldo usado, uma busca que termina na segunda conferência e o que foi pedido. */
function apifyFalsa({ usado = 0.3, limite = 5 } = {}) {
  const pedidos: { url: string; metodo: string; corpo?: any }[] = [];
  let conferencias = 0, n = 0;
  const fetcher = async (url: string, op: any = {}) => {
    pedidos.push({ url, metodo: op.method ?? "GET", corpo: op.body ? JSON.parse(op.body) : undefined });
    const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
    if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: limite }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-11-30T23:59:59.999Z" } } });
    if (url.includes("/acts/memo23~zapimoveis-scraper/runs")) return ok({ data: { id: `RunAluguel${++n}x` } });
    // as 3 buscas (loja, prédio, galpão) terminam na segunda rodada de conferência
    const m = url.match(/\/actor-runs\/RunAluguel(\d)x/);
    if (m) { if (m[1] === "1") conferencias++; return ok({ data: { status: conferencias >= 2 ? "SUCCEEDED" : "RUNNING", defaultDatasetId: `Dados${m[1]}`, usageTotalUsd: 0.01 } }); }
    if (url.includes("/datasets/Dados1/items")) return ok([anuncio("1", 1000, 20000), anuncio("3", 500, 5000), anuncio("4", 1247, 550)]);
    if (url.includes("/datasets/Dados2/items")) return ok([anuncio("2", 1200, 12000), anuncio("2", 1200, 12000), anuncio("5", 966, 3_000_000)]);
    // o mesmo galpão anunciado de novo por outra imobiliária (outro id, mesma rua, área e preço)
    if (url.includes("/datasets/Dados3/items")) return ok([anuncio("7", 1200, 12000)]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetcher, pedidos };
}

describe("imóveis para alugar: endereços, anúncios e ranking", () => {
  it("monta o endereço do ZAP pela cidade, com os 3 tipos e 800 m² ou mais", () => {
    expect(slugCidade("Aparecida de Goiânia")).toBe("aparecida-de-goiania");
    expect(chaveCidade({ cidade: "Feira de Santana", uf: "BA" })).toBe("ba-feira-de-santana");
    const u = enderecosDaBusca({ cidade: "Goiânia", uf: "GO" });
    expect(u).toEqual([
      "https://www.zapimoveis.com.br/aluguel/loja-salao/go+goiania/?tipos=ponto-comercial_comercial&areaMinima=800",
      "https://www.zapimoveis.com.br/aluguel/predio-inteiro/go+goiania/?tipos=predio_comercial&areaMinima=800",
      "https://www.zapimoveis.com.br/aluguel/galpao-deposito-armazem/go+goiania/?tipos=galpao_comercial&areaMinima=800",
    ]);
    expect(entradaDoRoboAluguel(u[0])).toEqual({ startUrls: [u[0]], maxItems: 100, maxItemsPerSearch: 100, maxConcurrency: 2, maxRequestRetries: 3 });
  });

  it("guarda só o anúncio (sem anunciante nem telefone) e descarta o que não serve", () => {
    const im = imovelDoAnuncio(anuncio("1", 1000, 20000));
    expect(Object.keys(im).sort()).toEqual(["aluguel", "area", "bairro", "c", "condominio", "id", "rua", "tipo", "url"]);
    expect(im).toMatchObject({ tipo: "Galpão", area: 1000, aluguel: 20000, c: [-16.681, -49.261] });
    expect(imovelDoAnuncio(anuncio("2", 500, 5000))).toBeNull(); // menor que 800 m²
    expect(imovelDoAnuncio(anuncio("3", 1247, 550))).toBeNull(); // R$ 0,44 por m²: erro do anunciante
    expect(imovelDoAnuncio(anuncio("4", 25184, 97500))).toBeNull(); // 25 mil m²: terreno, não imóvel para academia
    expect(imovelDoAnuncio(anuncio("4b", 966, 3_000_000))).toBeNull(); // preço de venda posto como aluguel
    expect(imovelDoAnuncio(anuncio("5", 1000, 20000, { url: "https://golpe.exemplo.com/x" })).url).toBeNull();
    expect(imovelDoAnuncio(anuncio("6", 1000, 20000, { latitude: null, longitude: null })).c).toBeNull();
  });

  it("ranking: só os de dentro da área; primeiro o tamanho certo, depois o menor aluguel por m²", () => {
    const im = (id: string, area: number, aluguel: number, c: [number, number] | null = [-16.681, -49.261]): ImovelAluguel => ({ id, tipo: "Galpão", area, aluguel, condominio: null, bairro: "B", rua: "R", c, url: null });
    const lista = [im("barato-grande", 3000, 30000), im("certo-caro", 1000, 40000), im("certo-barato", 1100, 22000), im("fora", 1000, 10000, [-17.5, -49.9]), im("sem-local", 1000, 10000, null)];
    const { itens, semLocal } = rankingDeImoveis(lista, { c: PONTO, m2: 1000, dentro: (la) => la > -17 });
    expect(itens.map((i) => i.id)).toEqual(["certo-barato", "certo-caro", "barato-grande"]);
    expect(semLocal).toBe(1);
    expect(itens[0]).toMatchObject({ tamanhoCerto: true, porM2: 20 });
    expect(itens[2].tamanhoCerto).toBe(false);
    expect(faixaDeAluguel(itens)).toBeNull(); // menos de 8: sem faixa
  });

  it("o resumo diz quantos achou, a faixa (com 8 ou mais) e, sem nenhum, que não quer dizer que não exista", () => {
    const r = { cidade: "Cidade Exemplo", em: "2026-11-28T12:00:00.000Z" };
    expect(resumoDoAluguel(r, [], 0, null)).toMatch(/^Nenhum imóvel comercial de 800 m² ou mais anunciado no ZAP Imóveis \/ Viva Real nesta área \(busca de 28\/11\/2026 em Cidade Exemplo\)\. Não quer dizer que não exista/);
    const itens = Array.from({ length: 8 }, (_, k) => ({ id: String(k), tipo: "Galpão", area: 1000, aluguel: 10000 + k * 2000, condominio: null, bairro: null, rua: null, c: PONTO, url: null, porM2: 10 + k * 2, km: 1, tamanhoCerto: k < 2 }));
    const t = resumoDoAluguel(r, itens, 2, 25);
    expect(t).toMatch(/^8 imóveis comerciais de 800 m² ou mais anunciados para alugar/);
    expect(t).toMatch(/2 com tamanho perto do imóvel estudado/);
    expect(t).toMatch(/vai de R\$ 14 a R\$ 21 por m²/);
    expect(t).toMatch(/o imóvel estudado pede R\$ 25/);
    expect(t).toMatch(/2 anúncios da cidade vieram sem localização/);
    expect(resumoDoAluguel({ semCidade: true, em: null }, [], 0, null)).toMatch(/Não deu para saber a cidade/);
  });
});

describe("imóveis para alugar: busca, trava de saldo e guardado", () => {
  let mem: ReturnType<typeof memoria>;
  const cidadeDe = async () => CIDADE;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; });

  it("sem iniciar, não fala com a Apify; com iniciar, manda só a cidade, guarda 30 dias e não busca de novo", async () => {
    const { fetcher, pedidos } = apifyFalsa();
    const agora = Date.parse("2026-11-28T12:00:00Z");
    expect(await imoveisParaAlugar({ c: PONTO }, { fetcher, agora, cidadeDe })).toMatchObject({ cidade: "Cidade Exemplo", em: null, imoveis: [] });
    expect(pedidos).toHaveLength(0);
    const r1 = await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, agora, cidadeDe });
    expect(r1).toMatchObject({ busca: "RunAluguel1x", estado: "rodando" });
    const run = pedidos.find((p) => p.metodo === "POST")!;
    expect(JSON.stringify(run.corpo)).not.toContain("-16.68"); // o ponto estudado não vai para a Apify
    const runs = pedidos.filter((p) => p.metodo === "POST");
    expect(runs.map((p) => p.corpo.startUrls[0].split("/")[4])).toEqual(["loja-salao", "predio-inteiro", "galpao-deposito-armazem"]);
    expect(run.corpo.startUrls[0]).toContain("/go+cidade-exemplo/");
    expect(run.corpo.maxItems).toBe(100); // limite do robô no plano gratuito, por busca
    // outra pessoa abre a mesma cidade enquanto roda: acompanha a mesma busca
    expect((await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, agora, cidadeDe })).busca).toBe("RunAluguel1x");
    expect(pedidos.filter((p) => p.metodo === "POST")).toHaveLength(3);
    expect((await imoveisParaAlugar({ c: PONTO, busca: "RunAluguel1x" }, { fetcher, agora, cidadeDe })).estado).toBe("rodando");
    const r3 = await imoveisParaAlugar({ c: PONTO, busca: "RunAluguel1x" }, { fetcher, agora, cidadeDe });
    expect(r3.estado).toBe("pronta");
    expect(r3.imoveis.map((i: ImovelAluguel) => i.id)).toEqual(["1", "2"]); // repetidos, pequeno e preços errados ficam de fora
    expect(r3.incompleta).toBeUndefined();
    expect(JSON.stringify(mem.m.get("estudos/aluguel/go-cidade-exemplo.json"))).not.toMatch(/Imobiliária|0000-0000/);
    const antes = pedidos.length;
    expect((await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, agora: agora + 29 * 864e5, cidadeDe })).busca).toBeUndefined();
    expect(pedidos.length).toBe(antes);
    // passados 30 dias, busca outra vez (não há "buscar de novo": um pedido com forcar não muda nada)
    expect((await imoveisParaAlugar({ c: PONTO, iniciar: true, forcar: true }, { fetcher, agora: agora + 864e5, cidadeDe })).busca).toBeUndefined();
    expect((await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, agora: agora + 31 * 864e5, cidadeDe })).busca).toBe("RunAluguel4x");
  });

  it("não busca se passaria de 80% do limite do mês; com pouca folga, pede menos anúncios", async () => {
    const cheio = apifyFalsa({ usado: 3.97 });
    expect(await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher: cheio.fetcher, cidadeDe })).toMatchObject({ semSaldo: true, renovaEm: "2026-11-30T23:59:59.999Z" });
    expect(cheio.pedidos.some((p) => p.metodo === "POST")).toBe(false);
    const pouco = apifyFalsa({ usado: 3.69 }); // folga de US$ 0,31: cabem as buscas de loja e prédio; o galpão fica de fora
    const r = await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher: pouco.fetcher, cidadeDe });
    expect(r).toMatchObject({ busca: "RunAluguel1x", semSaldo: true });
    expect(pouco.pedidos.filter((p) => p.metodo === "POST").map((p) => p.corpo.startUrls[0].split("/")[4])).toEqual(["loja-salao", "predio-inteiro"]);
    await imoveisParaAlugar({ c: PONTO, busca: "RunAluguel1x" }, { fetcher: pouco.fetcher, cidadeDe });
    expect((await imoveisParaAlugar({ c: PONTO, busca: "RunAluguel1x" }, { fetcher: pouco.fetcher, cidadeDe })).incompleta).toBe(true);
    // a incompleta não vale como guardada: na próxima abertura de quem faz estudos, busca de novo sozinha
    expect((await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher: pouco.fetcher, cidadeDe, agora: Date.now() + 20 * 60e3 })).busca).toBe("RunAluguel3x");
  });

  it("sem cidade não busca; posição inválida, busca de outra cidade e falta de chave são recusadas", async () => {
    const { fetcher, pedidos } = apifyFalsa();
    expect(await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, cidadeDe: async () => null })).toMatchObject({ semCidade: true });
    expect(pedidos).toHaveLength(0);
    await expect(imoveisParaAlugar({ c: [0, 0] }, { fetcher, cidadeDe })).rejects.toThrow();
    await imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, cidadeDe });
    await expect(imoveisParaAlugar({ c: PONTO, busca: "RunAluguel1x" }, { fetcher, cidadeDe: async () => ({ cidade: "Outra", uf: "BA" }) })).rejects.toMatchObject({ status: 404 });
    definirArmazem(memoria()); // sem a busca em andamento da cidade
    delete process.env.APIFY_TOKEN;
    await expect(imoveisParaAlugar({ c: PONTO, iniciar: true }, { fetcher, cidadeDe })).rejects.toMatchObject({ status: 503 });
  });
});

describe("API de estudos: imóveis para alugar", () => {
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
    const pedido = { acao: "imoveis-aluguel", c: PONTO };
    expect((await api(uni, pedido)).code).toBe(403);
    expect((await api(master, { ...pedido, iniciar: true })).code).toBe(403);
    expect((await api(master, pedido)).code).toBe(503); // sem chave do Mapbox no teste: chegou na busca da cidade
    expect((await api(tokenDono, { ...pedido, iniciar: true })).code).toBe(503);
  });
});

describe("PDF: página de imóveis para alugar", () => {
  const im = (id: string, area: number, aluguel: number) => ({ id, tipo: "Prédio inteiro", area, aluguel, condominio: null, bairro: "Bairro Exemplo", rua: "Rua Exemplo", c: PONTO, url: null, porM2: aluguel / area, km: 1.2, tamanhoCerto: Math.abs(area - 1000) <= 300 });
  it("sem busca feita a página não entra; sem imóvel, só o aviso; com imóveis, a tabela de até 15", async () => {
    const { secaoDeAluguel } = await import("@/components/estudos/pdfPonto");
    expect(secaoDeAluguel({ resposta: { em: null }, itens: [], semLocal: 0, aluguelDoEstudoM2: null }, 1000)).toBeNull();
    const vazia = secaoDeAluguel({ resposta: { em: "2026-11-28T12:00:00Z", cidade: "Cidade Exemplo" }, itens: [], semLocal: 0, aluguelDoEstudoM2: null }, 1000)!;
    expect(vazia.tabela).toBeUndefined();
    expect(vazia.texto![0]).toMatch(/^Nenhum imóvel/);
    const itens = Array.from({ length: 20 }, (_, k) => im(String(k), 900 + k * 50, 20000 + k * 1000));
    const s = secaoDeAluguel({ resposta: { em: "2026-11-28T12:00:00Z", cidade: "Cidade Exemplo" }, itens, semLocal: 0, aluguelDoEstudoM2: 25 }, 1000)!;
    expect(s.titulo).toBe("Imóveis para Alugar na Área");
    expect(s.tabela!.linhas).toHaveLength(15);
    expect(s.tabela!.linhas[0]).toEqual(["1", "Rua Exemplo, Bairro Exemplo", "Prédio inteiro", "900 m²", "certo", "R$ 20.000", "R$ 22", "1,2"]);
    expect(s.paragrafo).toMatch(/os \{n\} primeiros de 20/);
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const blob = (await gerarPdfDoEstudo({ arquivo: "a.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    expect(blob.size).toBeGreaterThan(1000);
  });
});
