import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { TEMAS, entradaDoRoboAvaliacoes, reclamacoesDasAcademias, resumoDaAcademia, temasDaReclamacao } from "../../../server/reclamacoesAcademias.js";
// @ts-expect-error módulos JS do servidor
import { ehSoConsulta } from "../../../api/_auth.js";
import { ROTULO_TEMA, alvoDasReclamacoes, leituraDasReclamacoes, temasDaAcademia, temasDaArea, type ResumoReclamacoes } from "@/lib/reclamacoesAcademias";

// Academias, ids e avaliações INVENTADOS. A Apify e o Jev são simulados.
const id = (n: number) => `ChIJ${String(n).padStart(23, "x")}`;
const lugar = (n: number, nome: string, rede: string | null, km: number) => ({ id: `places/${id(n)}`, nome, rede, km });
const AGORA = Date.parse("2026-11-29T12:00:00Z");
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const avaliacao = (placeId: string, stars: number, text: string, dias: number, extra: object = {}) =>
  ({ placeId, stars, text, publishedAtDate: new Date(AGORA - dias * 864e5).toISOString(), totalScore: 4.2, reviewsCount: 500, ...extra });
/** Classificador falso: marca o tema pelas palavras do texto inventado. */
const classificarFalso = async (t: string) => ({ ...Object.fromEntries(Object.keys(TEMAS).map((k) => [k, false])), lotacao: /cheia/.test(t), limpeza: /vesti/i.test(t), aparelhos: /quebrad/.test(t) });

describe("reclamações: quem entra no top 10 e o resumo", () => {
  it("rede primeiro (as mais próximas), depois academias de musculação mais próximas, sem as especializadas e sem World Gym", () => {
    const lugares = [
      lugar(1, "Studio Pilates Exemplo", null, 0.2), lugar(2, "Academia Alfa", null, 0.3), lugar(3, "Smart Fit Bairro Teste", "Smart Fit", 2.5),
      lugar(4, "World Gym Teste", "World Gym", 0.1), lugar(5, "CrossFit Beta", null, 0.4), lugar(6, "Escola de Jiu Jitsu Gama", null, 0.5),
      lugar(7, "Bluefit Centro Teste", "Bluefit", 1.2), lugar(8, "Academia Delta", null, 0.9),
      ...Array.from({ length: 10 }, (_, i) => lugar(20 + i, `Academia Extra ${i}`, null, 3 + i)),
    ];
    const alvo = alvoDasReclamacoes(lugares);
    expect(alvo).toHaveLength(10);
    expect(alvo.slice(0, 4).map((l) => l.nome)).toEqual(["Bluefit Centro Teste", "Smart Fit Bairro Teste", "Academia Alfa", "Academia Delta"]);
    expect(alvo.map((l) => l.nome).join()).not.toMatch(/Pilates|CrossFit|Jiu|World Gym/);
  });

  it("resumo da academia: só os últimos 24 meses, só notas 1 a 3 com texto; guarda contagens, nunca o texto", async () => {
    const p = id(1);
    const itens = [
      avaliacao(p, 1, "Muito cheia à noite e o vestiário é sujo", 30, { reviewContext: { "Manutenção": "Mal cuidada" } }),
      avaliacao(p, 2, "Aparelho quebrado faz meses, ninguém conserta", 200),
      avaliacao(p, 3, "ok", 10),                                  // texto curto demais
      avaliacao(p, 5, "Ótima, sempre cheia de gente animada", 5),  // elogio
      avaliacao(p, 1, "Muito cheia, impossível treinar", 900),     // mais de 24 meses
    ];
    const r = await resumoDaAcademia(itens, { agora: AGORA, classificar: classificarFalso });
    expect(r).toEqual({ nota: 4.2, total: 500, lidas: 4, reclamacoes: 2, classificadas: 2, temas: expect.objectContaining({ lotacao: 1, limpeza: 1, aparelhos: 1, calor: 0 }), manutencao: { "Mal cuidada": 1 } });
    expect(JSON.stringify(r)).not.toMatch(/cheia|quebrado/);
    // o Jev fora do ar: a reclamação conta, mas não é classificada
    expect((await resumoDaAcademia(itens, { agora: AGORA, classificar: async () => null })).classificadas).toBe(0);
  });

  it("Jev: pergunta cada tema e conta só com P(sim) de 0,65 para cima", async () => {
    let corpo: any = null;
    const fetcher = async (_u: string, op: any) => { corpo = JSON.parse(op.body); return { ok: true, json: async () => ({ answers: { lotacao: { noul: 0.97 }, aparelhos: { noul: 0.54 }, limpeza: { noul: 0.2 } } }) }; };
    const r = await temasDaReclamacao("texto inventado", { fetcher, chave: "chave-de-teste" });
    expect(corpo.model).toBe("typesafe/jev-1.13");
    expect(Object.keys(corpo.questions)).toEqual(Object.keys(TEMAS));
    expect(r).toMatchObject({ lotacao: true, aparelhos: false, limpeza: false });
    expect(await temasDaReclamacao("x", { fetcher: async () => ({ ok: false, json: async () => ({}) }), chave: "k" })).toBeNull();
  });

  it("área: soma por tema, frase e temas de cada academia; os temas da tela batem com os do servidor", () => {
    expect(Object.keys(ROTULO_TEMA).sort()).toEqual(Object.keys(TEMAS).sort());
    const r = (temas: Record<string, number>, classificadas: number): ResumoReclamacoes => ({ nota: 4, total: 100, lidas: 15, reclamacoes: classificadas, classificadas, temas, manutencao: {} });
    const area = temasDaArea([r({ lotacao: 4, aparelhos: 1 }, 5), r({ lotacao: 2, atendimento: 3 }, 4), null]);
    expect(area).toMatchObject({ academias: 2, classificadas: 9, temas: [{ id: "lotacao", n: 6, parte: 67 }, { id: "atendimento", n: 3, parte: 33 }, { id: "aparelhos", n: 1, parte: 11 }] });
    expect(leituraDasReclamacoes(area)).toMatch(/Nas 2 concorrentes consultadas, 9 reclamações .* lotação \(67%\), atendimento \(33%\) e aparelhos \(11%\)/);
    expect(temasDaAcademia(r({ lotacao: 4, aparelhos: 1 }, 5))).toBe("lotação (4), aparelhos (1)");
    expect(leituraDasReclamacoes(temasDaArea([r({}, 0)]))).toMatch(/não há reclamação com texto/);
  });
});

describe("reclamações: busca na Apify, Jev, trava de saldo e guardado", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); process.env.APIFY_TOKEN = "token-de-teste"; process.env.OPENROUTER_API_KEY = "chave-de-teste"; });
  afterEach(() => { definirArmazem(null); delete process.env.APIFY_TOKEN; delete process.env.OPENROUTER_API_KEY; });

  function apifyFalsa({ usado = 0.8, itens = null as unknown[] | null } = {}) {
    const pedidos: { url: string; corpo?: any }[] = [];
    let conferencias = 0;
    const fetcher = async (url: string, op: any = {}) => {
      pedidos.push({ url, corpo: op.body ? JSON.parse(op.body) : undefined });
      const ok = (j: unknown) => ({ ok: true, status: 200, json: async () => j });
      if (url.endsWith("/users/me/limits")) return ok({ data: { limits: { maxMonthlyUsageUsd: 5 }, current: { monthlyUsageUsd: usado }, monthlyUsageCycle: { endAt: "2026-11-30T23:59:59.999Z" } } });
      if (url.includes("/acts/compass~Google-Maps-Reviews-Scraper/runs")) return ok({ data: { id: "RunAvalia123" } });
      if (url.includes("/actor-runs/RunAvalia123")) return ok({ data: { status: ++conferencias >= 2 ? "SUCCEEDED" : "RUNNING", defaultDatasetId: "DadosAvalia", usageTotalUsd: 0.02 } });
      if (url.includes("/datasets/DadosAvalia/items")) return ok(itens ?? [avaliacao(id(1), 1, "Muito cheia à noite", 20), avaliacao(id(1), 2, "Vestiário sujo e aparelho quebrado", 40)]);
      return { ok: false, status: 404, json: async () => ({}) };
    };
    return { fetcher, pedidos };
  }
  const ids = [`places/${id(1)}`, `places/${id(2)}`];

  it("sem iniciar não gasta; com iniciar pede as piores avaliações sem dado pessoal; ao terminar guarda só contagens", async () => {
    const { fetcher, pedidos } = apifyFalsa();
    expect(await reclamacoesDasAcademias({ ids }, { fetcher, agora: AGORA })).toMatchObject({ faltam: 2 });
    expect(pedidos).toHaveLength(0);
    expect(await reclamacoesDasAcademias({ ids, iniciar: true }, { fetcher, agora: AGORA, classificar: classificarFalso })).toMatchObject({ busca: "RunAvalia123", estado: "rodando" });
    expect(pedidos.find((p) => p.url.includes("/runs?"))!.corpo).toEqual(entradaDoRoboAvaliacoes([id(1), id(2)]));
    expect(entradaDoRoboAvaliacoes([id(1)])).toMatchObject({ reviewsSort: "lowestRanking", personalData: false, maxReviews: 15 });
    expect((await reclamacoesDasAcademias({ ids, busca: "RunAvalia123" }, { fetcher, agora: AGORA, classificar: classificarFalso })).estado).toBe("rodando");
    const r = await reclamacoesDasAcademias({ ids, busca: "RunAvalia123" }, { fetcher, agora: AGORA, classificar: classificarFalso });
    expect(r.estado).toBe("pronta");
    expect(r.porId[ids[0]]).toMatchObject({ classificadas: 2, temas: expect.objectContaining({ lotacao: 1, limpeza: 1, aparelhos: 1 }) });
    // a busca trouxe avaliações da outra e nenhuma desta: academia sem avaliação no Google, guardada assim (não é pedida de novo)
    expect(r.porId[ids[1]]).toMatchObject({ semAvaliacoes: true, reclamacoes: 0 });
    expect(r.faltam).toBe(0);
    expect(temasDaArea([r.porId[ids[0]], r.porId[ids[1]]]).academias).toBe(1);
    expect(JSON.stringify([...mem.m.values()])).not.toMatch(/cheia|Vestiário/);
    // guardado: a academia lida não é buscada de novo por 90 dias
    const n = pedidos.length;
    expect((await reclamacoesDasAcademias({ ids: [ids[0]], iniciar: true }, { fetcher, agora: AGORA + 89 * 864e5 })).faltam).toBe(0);
    expect(pedidos).toHaveLength(n);
  });

  it("academia sozinha na busca, sem nada duas vezes seguidas: vira 'sem avaliações' (não é pedida a cada abertura)", async () => {
    const { fetcher } = apifyFalsa({ itens: [] });
    const so = [ids[1]];
    const rodada = async (agora: number) => {
      await mem.apagar("estudos/reclamacoes-buscas/RunAvalia123.json");
      await reclamacoesDasAcademias({ ids: so, iniciar: true }, { fetcher, agora, classificar: classificarFalso });
      await reclamacoesDasAcademias({ ids: so, busca: "RunAvalia123" }, { fetcher, agora, classificar: classificarFalso });
      return reclamacoesDasAcademias({ ids: so, busca: "RunAvalia123" }, { fetcher, agora, classificar: classificarFalso });
    };
    expect((await rodada(AGORA)).porId[ids[1]]).toBeNull(); // 1ª vez: pode ter sido falha
    expect((await rodada(AGORA + 864e5)).porId[ids[1]]).toMatchObject({ semAvaliacoes: true }); // 2ª vez seguida: sem avaliações
  });

  it("busca que não trouxe nada de ninguém é falha: nada é guardado e as academias continuam faltando", async () => {
    const { fetcher } = apifyFalsa({ itens: [] });
    await reclamacoesDasAcademias({ ids, iniciar: true }, { fetcher, agora: AGORA, classificar: classificarFalso });
    await reclamacoesDasAcademias({ ids, busca: "RunAvalia123" }, { fetcher, agora: AGORA, classificar: classificarFalso });
    const r = await reclamacoesDasAcademias({ ids, busca: "RunAvalia123" }, { fetcher, agora: AGORA, classificar: classificarFalso });
    expect(r).toMatchObject({ estado: "pronta", faltam: 2 });
    expect([...mem.m.keys()].filter((k) => k.startsWith("estudos/reclamacoes/"))).toHaveLength(0);
  });

  it("o Jev fora do ar no meio: a academia não é guardada (senão viraria 'nenhuma reclamação' por 90 dias)", async () => {
    const { fetcher } = apifyFalsa();
    await reclamacoesDasAcademias({ ids, iniciar: true }, { fetcher, agora: AGORA });
    await reclamacoesDasAcademias({ ids, busca: "RunAvalia123" }, { fetcher, agora: AGORA, classificar: async () => null });
    const r = await reclamacoesDasAcademias({ ids, busca: "RunAvalia123" }, { fetcher, agora: AGORA, classificar: async () => null });
    expect(r.estado).toBe("pronta");
    expect(r.porId[ids[0]]).toBeNull();
    expect(r.faltam).toBe(1); // a outra ficou como "sem avaliações no Google"
  });

  it("sem a chave do Jev não paga as avaliações (e a tela mostra 'não ligada', sem erro); limite do mês; ids inválidos", async () => {
    delete process.env.OPENROUTER_API_KEY;
    const { fetcher, pedidos } = apifyFalsa();
    expect(await reclamacoesDasAcademias({ ids, iniciar: true }, { fetcher, agora: AGORA })).toMatchObject({ semChave: true, faltam: 2 });
    expect(pedidos).toHaveLength(0);
    process.env.OPENROUTER_API_KEY = "chave-de-teste";
    expect(await reclamacoesDasAcademias({ ids, iniciar: true }, { fetcher: apifyFalsa({ usado: 3.999 }).fetcher, agora: AGORA })).toMatchObject({ semSaldo: true });
    await expect(reclamacoesDasAcademias({ ids: ["x"] }, { fetcher, agora: AGORA })).rejects.toThrow();
    await expect(reclamacoesDasAcademias({ ids: Array.from({ length: 11 }, (_, i) => `places/${id(i)}`) }, { fetcher, agora: AGORA })).rejects.toThrow();
  });

  it("ler o guardado é consulta; disparar a busca não", () => {
    const req = (body: object) => ({ query: { modulo: "estudos" }, body });
    expect(ehSoConsulta(req({ acao: "reclamacoes-academias", ids }))).toBe(true);
    expect(ehSoConsulta(req({ acao: "reclamacoes-academias", ids, iniciar: true }))).toBe(false);
  });

  it("PDF: sem avaliações não entra; com avaliações, frase, barras e tabela", async () => {
    const { secaoDeReclamacoes } = await import("@/components/estudos/pdfPonto");
    const alvo = [{ id: ids[0], nome: "Academia Alfa", rede: null }, { id: ids[1], nome: "Bluefit Teste", rede: "Bluefit" }];
    expect(secaoDeReclamacoes({ alvo, porId: {} })).toBeNull();
    const s = secaoDeReclamacoes({ alvo, porId: { [ids[0]]: { nota: 3.9, total: 1200, lidas: 15, reclamacoes: 5, classificadas: 5, temas: { lotacao: 3, aparelhos: 2 }, manutencao: {} } } })!;
    expect(s.titulo).toBe("O que os Alunos Reclamam");
    expect(s.tabela!.linhas).toEqual([["Academia Alfa", "3,9", "1.200", "5", "lotação (3), aparelhos (2)"]]);
    const { queixasDaAcademia } = await import("@/lib/reclamacoesAcademias");
    const base = { nota: 4, total: 10, lidas: 3, manutencao: {} };
    expect(queixasDaAcademia({ ...base, reclamacoes: 0, classificadas: 0, temas: {} })).toMatch(/nenhuma reclamação com texto/);
    expect(queixasDaAcademia({ ...base, reclamacoes: 2, classificadas: 2, temas: { lotacao: 0 } })).toBe("reclamações sobre outros assuntos");
    expect(queixasDaAcademia({ ...base, reclamacoes: 0, classificadas: 0, temas: {}, semAvaliacoes: true })).toBe("sem avaliações no Google");
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const blob = (await gerarPdfDoEstudo({ arquivo: "r.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    expect(blob.size).toBeGreaterThan(1000);
  });
});
