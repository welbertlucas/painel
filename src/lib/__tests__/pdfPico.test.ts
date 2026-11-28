import { describe, expect, it } from "vitest";
import { picoDoPdf, secaoDePico, secoesDeMercado, TITULO_PICO, type DadosMercado } from "@/components/estudos/pdfUnidade";
import type { ResultadoPois } from "@/components/estudos/pois";
import type { PicoAcademia, Semana } from "@/lib/picoAcademias";

// Academias e curvas INVENTADAS. Página "Quando as Concorrentes Lotam" do PDF do estudo (pedido do dono, 28/11/2026).
const curva = (horaCheia: number, dias = [1, 2, 3, 4, 5]): Semana =>
  Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => (h < 6 || h > 22 ? 0 : dias.includes(d) && h === horaCheia ? 100 : 40)));
const lugar = (i: number, extra: object = {}) => ({ nome: `Academia Teste ${i}`, rede: null, km: 0.2 * i, c: [0, 0], id: `places/ChIJteste${String(i).padStart(23, "x")}`, ...extra });
const pois = (lugares: object[]) => ({ categoria: "academias", c: [-18.17, -47.94], raioKm: 3, lugares } as unknown as ResultadoPois);

describe("PDF: horário de pico das concorrentes", () => {
  const res = pois([lugar(1, { rede: "World Gym", id: "places/ChIJworldgymxxxxxxxxxxxxxxx" }), lugar(2), lugar(3, { id: undefined }), lugar(4), lugar(5)]);
  const picos: Record<string, PicoAcademia | null> = {
    [lugar(2).id]: { dias: curva(18) }, [lugar(4).id]: { dias: curva(18, [2]) }, [lugar(5).id]: { semDados: true },
  };

  it("usa as mesmas academias da tela (sem World Gym, só com id) e o número da lista do PDF", () => {
    const q = picoDoPdf(res, picos)!;
    expect(q.alvo.map((x) => x.l.nome)).toEqual(["Academia Teste 2", "Academia Teste 4", "Academia Teste 5"]);
    expect(q.alvo.map((x) => x.i + 1)).toEqual([1, 3, 4]); // a World Gym não entra na numeração da lista
    expect(q.n).toBe(2);
  });

  it("a página traz o quadro 7 × 19, a hora mais cheia e uma linha por academia com dados", () => {
    const s = secaoDePico(res, picos, "ponto")!;
    expect(s.titulo).toBe(TITULO_PICO);
    expect(s.grafico?.tipo).toBe("quadro");
    if (s.grafico?.tipo !== "quadro") throw new Error("sem quadro");
    expect(s.grafico.linhas).toEqual(["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]);
    expect(s.grafico.valores).toHaveLength(7);
    expect(s.grafico.valores[0]).toHaveLength(19);
    const txt = (s.texto ?? []).join(" ");
    expect(txt).toMatch(/2 das 3 academias mais próximas do ponto têm dados; 1 não têm horário de pico no Google/);
    expect(txt).toMatch(/ter às 18h/);
    expect(txt).toMatch(/não quantas pessoas treinam/);
    expect(s.tabela?.linhas).toEqual([["1", "Academia Teste 2", "lota seg a sex às 18h"], ["3", "Academia Teste 4", "lota ter às 18h"]]);
  });

  it("sem nenhuma curva (ou sem a busca de academias) a página não entra", () => {
    expect(secaoDePico(res, { [lugar(5).id]: { semDados: true } }, "ponto")).toBeNull();
    expect(secaoDePico(res, null, "ponto")).toBeNull();
    expect(secaoDePico(null, picos, "ponto")).toBeNull();
  });

  it("entra entre a composição da concorrência e os horários e serviços", () => {
    const m: DadosMercado = { tipo: "ponto", nome: "Ponto", area: "na área", vendas: 200_000, alunosNaArea: null, perfil: { moradores: 50_000 } as never, renda: null, potencial: null, pois: res, picos,
      fotos: { idade: null, domicilios: null, renda: null, consumo: null, pois: null } };
    const t = secoesDeMercado(m).map((x) => x.titulo);
    expect(t.indexOf(TITULO_PICO)).toBe(t.indexOf("Composição da Concorrência e Academias da Área") + 1);
    expect(secoesDeMercado({ ...m, picos: null }).map((x) => x.titulo)).not.toContain(TITULO_PICO);
  });

  it("o PDF desenha o quadro sem erro", async () => {
    const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
    const s = secaoDePico(res, picos, "ponto")!;
    const blob = (await gerarPdfDoEstudo({ arquivo: "p.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
    expect(blob.size).toBeGreaterThan(1000);
  });
});
