import { describe, expect, it } from "vitest";
import { fatoresDe, foraDaMalhaDoCenso, parecerDoPonto, type Censo } from "@/lib/estudoPonto";
import { secoesDeMercado } from "@/components/estudos/pdfUnidade";
import { areaMedidaDaFoto, ehAvisoSemImagem, azulejo, escolherZoomComFoto } from "@/components/estudos/mapaComum";

// Ponto fora da malha do Censo do Atlas (visto em 24/11/2026, estudo em Jataí-GO): zero moradores é falta de dado, não a realidade.
const censo: Censo = { rk: 0.2, celulas: [[-16.0, -48.0, 500, 3000, 180], [-16.01, -48.01, 800, 4000, 300]] };

describe("ponto fora da malha do Censo", () => {
  it("detecta quando não há hexágono por perto e quando há", () => {
    expect(foraDaMalhaDoCenso([-17.88, -51.72], censo)).toBe(true); // centenas de km de distância
    expect(foraDaMalhaDoCenso([-16.0, -48.001], censo)).toBe(false);
    expect(foraDaMalhaDoCenso([-16.0, -48.001], null)).toBe(true);
    expect(foraDaMalhaDoCenso([-16.0, -48.001], { rk: 0.2, celulas: [] })).toBe(true);
  });

  it("os fatores trocam população e divisão com a rede por um aviso só", () => {
    const ponto = { modelo: "low", m2: 1200 } as never;
    const r = { foraDaFaixa: false } as never;
    const cap = { populacao2km: 0, divideCom: [] } as never;
    const premissas = { modelos: { low: { limiteM2: 2000 } } } as never;
    const unidades = [{ nome: "A", c: [-16, -48], madura: true, modelo: "low" }] as never;
    const sem = fatoresDe(ponto, r, cap, unidades, censo, premissas, true);
    expect(sem).toHaveLength(1);
    expect(sem[0].texto).toMatch(/Sem dados desta região/);
    const com = fatoresDe(ponto, r, cap, unidades, censo, premissas, false);
    expect(com.some((f) => /moradores a até 2 km/.test(f.texto))).toBe(true);
  });

  it("o parecer avisa que a demanda não foi medida e não cobra população de quem não tem dado", () => {
    const base = { veredito: "atencao" as const, provavel: 264_000, meta: 288_000, payback: 43, mesesAprovado: 36, mesesAtencao: 48 };
    const p = parecerDoPonto({ ...base, semCenso: true, populacao: null, divideCom: [] });
    expect(p.condicoes[0]).toMatch(/Medir a demanda antes de decidir/);
    expect(p.condicoes.join(" ")).not.toMatch(/menos moradores/);
    expect(parecerDoPonto(base).condicoes.join(" ")).not.toMatch(/Medir a demanda/);
  });

  it("o PDF explica a falta do Censo e não monta as páginas de gente, renda e consumo", () => {
    const secoes = secoesDeMercado({ tipo: "ponto", nome: "A", area: "na área de até 10 minutos de carro", vendas: 288_000, alunosNaArea: null, perfil: null, renda: null, potencial: null, densidade: null, pois: null, semCenso: true, fotos: { idade: null, domicilios: null, renda: null, consumo: null, pois: null } });
    expect(secoes.map((s) => s.titulo)).toEqual(["Dados da região indisponíveis"]);
  });
});

describe("foto de satélite sem imagem (Esri)", () => {
  it("reconhece o aviso cinza liso e não confunde com imagem de verdade", () => {
    expect(ehAvisoSemImagem(4.1, 0)).toBe(true); // Jataí no zoom 18, medido
    expect(ehAvisoSemImagem(40.2, 0.196)).toBe(false); // Jataí no zoom 17
    expect(ehAvisoSemImagem(34.8, 0.186)).toBe(false);
    expect(ehAvisoSemImagem(47.4, 0.119)).toBe(false); // Gama
  });
  it("mede só o mapa, sem a faixa de créditos de baixo (que fazia o aviso cinza passar por foto)", () => {
    // foto do PDF: 900 px com escala 2; a faixa de créditos tem cerca de 4% da altura e fica fora da medida
    expect(areaMedidaDaFoto(1800, 1800)).toEqual({ x: 0, y: 0, w: 1800, h: 1584 });
    const faixa = Math.round(18 * 2 * 1.9); // fonte de 18 px (900/50) na escala 2, faixa de 1,9 fonte
    expect(areaMedidaDaFoto(1800, 1800).h).toBeLessThanOrEqual(1800 - faixa);
    // aviso cinza medido com a faixa de créditos e encolhido pixel a pixel: passava do limite (desvio 13,1); sem a faixa, 6
    expect(ehAvisoSemImagem(13.1, 0.001)).toBe(false);
    expect(ehAvisoSemImagem(6.0, 0)).toBe(true);
  });
});

import { MAX_LISTA_ACADEMIAS, nomeNaLista } from "@/components/estudos/pdfUnidade";
describe("lista de academias do PDF (3 colunas, na página da rosca)", () => {
  it("resume o nome e só acrescenta a rede quando o resumo não a traz", () => {
    expect(nomeNaLista("Academia Smart Fit - Manhattan Shopping", "Smart Fit")).toBe("Academia Smart Fit");
    expect(nomeNaLista("STUDIO PERSONAL FAST TRAINING - Metropole", null)).toBe("STUDIO PERSONAL FAST TRAINING");
    expect(nomeNaLista("Academia Águas Claras III | Bluefit", "Bluefit")).toBe("Academia Águas Claras III (Bluefit)"); // o nome da rede estava depois do corte
    expect(nomeNaLista("Academia Águas Claras III - Unidade Sul", "Bluefit")).toBe("Academia Águas Claras III (Bluefit)");
    expect(nomeNaLista("Corpo & Saúde, Arniqueira", "Corpo e Saúde")).toBe("Corpo & Saúde (Corpo e Saúde)");
    expect(nomeNaLista("A - B", null)).toBe("A - B"); // resumo curto demais: fica o nome inteiro
    expect(nomeNaLista("Academia Evolve - Águas Claras 2", "Evolve")).toBe("Academia Evolve");
  });
  it("a lista cabe em 3 colunas de 25 linhas, embaixo da rosca (a página é uma só)", () => {
    expect(MAX_LISTA_ACADEMIAS).toBe(75);
  });
});

describe("zoom com foto de satélite (Esri)", () => {
  it("calcula o azulejo do ponto como o Leaflet", () => {
    expect(azulejo(0, 0, 1)).toEqual({ x: 1, y: 1 });
    expect(azulejo(0, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(azulejo(-10, -50, 10)).toEqual({ x: 369, y: 540 });
  });
  it("fica com o maior zoom que tem foto; sem resposta de nenhum, não muda nada", () => {
    expect(escolherZoomComFoto({ 19: false, 18: false, 17: true, 16: true })).toBe(17);
    expect(escolherZoomComFoto({ 19: true })).toBe(19);
    expect(escolherZoomComFoto({ 19: undefined, 18: true })).toBe(18);
    expect(escolherZoomComFoto({})).toBeNull();
    expect(escolherZoomComFoto({ 19: false, 18: false, 17: false, 16: false, 15: false })).toBeNull();
  });
});
