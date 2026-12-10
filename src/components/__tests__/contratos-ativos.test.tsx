import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { ContratosAtivos } from "@/components/unidades/ContratosAtivos";
import type { UnitData } from "@/data/dashboardData";

const u = (name: string, especiais: number) =>
  ({ name, contratosAtivos: 1000, contratosEspeciais: especiais, contratosPersonal: 10, contratosLocal: 600, contratosParcial: 100, contratosRede: 300 }) as unknown as UnitData;

describe("Contratos ativos (Alunos › Contratos)", () => {
  const u = (name: string, esp: number, alunos: number) => ({
    name, alunosAtivos: alunos, contratosAtivos: 1000, contratosEspeciais: esp, contratosPersonal: 10, contratosLocal: 600, contratosRede: 300, contratosWg30: 80, contratosOutros: 20,
    alunosGrupos: { local: 550, rede: 280, wg30: 75, outros: 18, especiais: esp, personal: 9 },
  }) as unknown as UnitData;
  const units = [u("Gama", 50, 900), u("Itapoã", 30, 800)];
  const limpo = (html: string) => html.replace(/<!-- -->/g, "");

  it("mostra contratos e alunos ativos por grupo, com o WG 30", () => {
    const html = limpo(renderToString(<ContratosAtivos units={units} />));
    expect(html).toContain("WG 30");
    expect(html).toContain("2.000 contratos ativos de 1.700 alunos ativos");
    expect(html).toContain("150 alunos ativos"); // WG 30: 75 + 75
  });

  it("não compara unidades: sem cartão por unidade, sem ordenação e sem percentual da rede", () => {
    const html = limpo(renderToString(<ContratosAtivos units={units} foco="Gama" />));
    expect(html).not.toContain("Por unidade");
    expect(html).not.toContain("Ordenar por");
    expect(html).not.toMatch(/Rede: \d/);
    expect(html).not.toContain("Itapoã");
    expect(html).toContain("900 alunos ativos");
  });

  it("foto antiga, sem contagem de alunos, continua só com contratos", () => {
    const antiga = { name: "Gama", contratosAtivos: 100, contratosLocal: 60, contratosRede: 40 } as unknown as UnitData;
    const html = limpo(renderToString(<ContratosAtivos units={[antiga]} />));
    expect(html).not.toMatch(/\d aluno/);
    expect(html).not.toContain("Outros planos"); // sem WG 30 e outros nas fotos antigas
  });
});

describe("Contratos ativos por plano", () => {
  const planos = Array.from({ length: 12 }, (_, i) => [`PLANO ${i + 1}`, 100 - i]);
  const units = [{ name: "Gama", contratosAtivos: 1000, contratosPlanos: planos }] as unknown as UnitData[];

  it("mostra os 10 maiores com quantidade e percentual, e oferece ver todos", async () => {
    const { ContratosPorPlano } = await import("@/components/unidades/ContratosPorPlano");
    const html = renderToString(<ContratosPorPlano units={units} foco="Gama" />);
    expect(html).toContain("Contratos ativos por plano");
    expect(html).toContain("PLANO 1");
    expect(html).toContain("PLANO 10");
    expect(html).not.toContain("PLANO 11");
    expect(html).toMatch(/10,0(<!-- -->)?%/);
    expect(html).toContain("Ver os 12 planos");
  });

  it("some quando não há a foto dos planos", async () => {
    const { ContratosPorPlano } = await import("@/components/unidades/ContratosPorPlano");
    expect(renderToString(<ContratosPorPlano units={[{ name: "Gama" } as unknown as UnitData]} />)).toBe("");
  });
});
