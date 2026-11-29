import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import { lugaresDeMovimento, movimentoDaRegiao, retangulo } from "../../../server/movimentoRegiao.js";
// @ts-expect-error módulos JS do servidor
import { ehSoConsulta } from "../../../api/_auth.js";
import { leituraDoMovimento, movimentoNaHora, quadroDoMovimento } from "@/lib/movimentoRegiao";
import type { Semana } from "@/lib/picoAcademias";

// Lugares, ids e posições INVENTADOS. O Google e a Apify são simulados.
const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m,
    async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
  };
};
const PONTO: [number, number] = [-10.3, -40.1];
const id = (n: string) => `ChIJ${n.padEnd(23, "x")}`;
/** Semana com pico na hora `h` dos dias úteis e às `hs` no sábado. */
const semana = (h: number, hs: number): Semana => Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, hr) => (d >= 1 && d <= 5 ? (hr === h ? 100 : hr === h - 1 ? 60 : 0) : d === 6 && hr === hs ? 80 : 0)));

function googleFalso({ falha = false } = {}) {
  const pedidos: any[] = [];
  const fetcher = async (url: string, op: any) => {
    const corpo = JSON.parse(op.body);
    pedidos.push({ url, corpo, mascara: op.headers["X-Goog-FieldMask"] });
    if (falha) return { ok: false, json: async () => ({ error: { message: "fora" } }) };
    const porTipo: Record<string, string[]> = { shopping_mall: ["shop1", "shop2"], supermarket: ["mer1", "shop1"], transit_station: ["term1"] };
    return { ok: true, json: async () => ({ places: (porTipo[corpo.includedType] ?? []).map((x) => ({ id: id(x) })) }) };
  };
  return { fetcher, pedidos };
}

describe("movimento da região", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); });
  afterEach(() => { definirArmazem(null); });

  it("Google: pede só o id (sem custo), por tipo, dentro do retângulo da área; tira repetidos", async () => {
    const g = googleFalso();
    const ls = await lugaresDeMovimento(PONTO, 3, { chave: "k", fetcher: g.fetcher });
    expect(ls).toEqual([{ id: `places/${id("shop1")}`, tipo: "shopping" }, { id: `places/${id("shop2")}`, tipo: "shopping" }, { id: `places/${id("mer1")}`, tipo: "supermercado" }, { id: `places/${id("term1")}`, tipo: "transporte" }]);
    expect(g.pedidos.every((p) => p.mascara === "places.id" && p.corpo.strictTypeFiltering && p.corpo.pageSize === 2)).toBe(true);
    expect(g.pedidos[0].corpo.locationRestriction.rectangle).toEqual(retangulo(PONTO, 3));
    expect(await lugaresDeMovimento(PONTO, 3, { chave: "k", fetcher: googleFalso({ falha: true }).fetcher })).toEqual([]);
  });

  it("sem iniciar não chama ninguém; com iniciar guarda os lugares e pede o pico só com os ids deles", async () => {
    const g = googleFalso();
    const chamadas: any[] = [];
    const pico = async (pedido: any, op: any) => { chamadas.push({ pedido, permitidos: await op.permitidos() }); return { porId: {}, faltam: pedido.ids.length, ...(pedido.iniciar ? { busca: "RunPico1234", estado: "rodando" } : {}) }; };
    expect(await movimentoDaRegiao({ c: PONTO, raioKm: 3 }, { chave: "k", fetcher: g.fetcher, pico })).toEqual({ lugares: [], porId: {}, faltam: 0 });
    expect(g.pedidos).toHaveLength(0);
    const r = await movimentoDaRegiao({ c: PONTO, raioKm: 3, iniciar: true }, { chave: "k", fetcher: g.fetcher, pico });
    expect(r).toMatchObject({ busca: "RunPico1234", estado: "rodando", faltam: 4 });
    expect(chamadas[0].pedido.ids).toHaveLength(4);
    expect([...chamadas[0].permitidos]).toEqual(chamadas[0].pedido.ids);
    expect([...mem.m.keys()].some((k) => k.startsWith("estudos/movimento/"))).toBe(true);
    // de novo: usa a lista guardada (não chama o Google)
    await movimentoDaRegiao({ c: PONTO, raioKm: 3, busca: "RunPico1234" }, { chave: "k", fetcher: g.fetcher, pico });
    expect(g.pedidos).toHaveLength(3);
    // Google fora do ar: não guarda a lista vazia (tenta de novo na próxima)
    const outro = await movimentoDaRegiao({ c: [-11, -41], raioKm: 3, iniciar: true }, { chave: "k", fetcher: googleFalso({ falha: true }).fetcher, pico });
    expect(outro.lugares).toEqual([]);
    expect([...mem.m.keys()].filter((k) => k.startsWith("estudos/movimento/"))).toHaveLength(1);
    await expect(movimentoDaRegiao({ c: [0, 0] }, { chave: "k", fetcher: g.fetcher, pico })).rejects.toThrow();
  });

  it("leitura: hora mais cheia da região e comparação com as concorrentes", () => {
    const r = { lugares: [{ id: "a", tipo: "shopping" as const }, { id: "b", tipo: "supermercado" as const }, { id: "c", tipo: "transporte" as const }], porId: { a: { dias: semana(18, 11), nome: "Shopping Exemplo" }, b: { dias: semana(18, 10) }, c: { semDados: true as const } } };
    expect(quadroDoMovimento(r)).toMatchObject({ n: 2, semDados: 1, semBusca: 0 });
    const texto = leituraDoMovimento(r, semana(20, 9));
    expect(texto).toMatch(/Pelo horário de pico do Google de 2 lugares de movimento perto do ponto .* a região tem mais gente em dia útil às 18h \(seg\) e no sábado às 10h\./);
    expect(texto).toMatch(/As academias concorrentes lotam às 20h, 2 horas depois do pico da região\./);
    expect(leituraDoMovimento({ lugares: [], porId: {} }, null)).toMatch(/não encontrou/);
    expect(leituraDoMovimento({ lugares: [{ id: "c", tipo: "transporte" }], porId: { c: { semDados: true } } }, null)).toMatch(/Nenhum dos 1 lugares/);
  });

  it("camada do mapa: movimento de um lugar na hora escolhida (média dos dias úteis ou o sábado)", () => {
    const p = { dias: semana(18, 11) };
    expect(movimentoNaHora(p, "util", 18)).toBe(100);
    expect(movimentoNaHora(p, "util", 17)).toBe(60);
    expect(movimentoNaHora(p, "sabado", 11)).toBe(80);
    expect(movimentoNaHora(p, "sabado", 18)).toBe(0);
    expect(movimentoNaHora({ semDados: true }, "util", 18)).toBeNull();
    expect(movimentoNaHora(null, "util", 18)).toBeNull();
  });

  it("ler o guardado é consulta; disparar a busca não", () => {
    const req = (body: object) => ({ query: { modulo: "estudos" }, body });
    expect(ehSoConsulta(req({ acao: "movimento-regiao", c: PONTO, raioKm: 3 }))).toBe(true);
    expect(ehSoConsulta(req({ acao: "movimento-regiao", c: PONTO, raioKm: 3, iniciar: true }))).toBe(false);
  });

  it("PDF: sem lugar com pico não entra; com pico, frase, quadro e tabela com o nome", async () => {
    const { secaoDeMovimento } = await import("@/components/estudos/pdfPonto");
    expect(secaoDeMovimento({ lugares: [{ id: "c", tipo: "transporte" }], porId: { c: { semDados: true } } }, null)).toBeNull();
    const s = secaoDeMovimento({ lugares: [{ id: "a", tipo: "shopping" }], porId: { a: { dias: semana(18, 11), nome: "Shopping Exemplo" } } }, null)!;
    expect(s.titulo).toBe("Movimento da Região");
    expect(s.grafico?.tipo).toBe("quadro");
    expect(s.tabela!.linhas[0].slice(0, 2)).toEqual(["Shopping Exemplo", "Shopping"]);
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const blob = (await gerarPdfDoEstudo({ arquivo: "m.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    expect(blob.size).toBeGreaterThan(1000);
  });
});
