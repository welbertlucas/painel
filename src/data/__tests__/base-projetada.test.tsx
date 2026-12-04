import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { movimentoAteOFim, projetarBase, baseProjetadaDoMes, MESES_ACERTO } from "../../../server/baseProjetada.js";
import { quadroBaseProjetada } from "@/data/baseProjetada";
import { BaseProjetadaCard, passosDaProjecao } from "@/components/clientes/BaseProjetadaCard";
import type { BaseProjetada, MonthData, UnitData } from "@/data/dashboardData";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");
// contrato no formato de resumoAluno: [início, fim, cancelamento]
const aluno = (...c: [string, string, string?][]) => ({ c: c.map(([ini, fim, cancel]) => [ini, fim, cancel ?? null]) });
const LONGO = (): ReturnType<typeof aluno> => aluno(["2026-01-01", "2027-12-31"]);

describe("movimento do corte até o fim do mês (servidor)", () => {
  const alunos = [
    LONGO(), // A: ativo o mês todo
    aluno(["2026-01-01", "2027-12-31", "2026-11-20"]), // B: cancela depois do corte
    aluno(["2026-05-15", "2026-11-15"]), // C: contrato vence e não renova
    aluno(["2026-11-25", "2027-11-25"]), // D: entra depois do corte
    aluno(["2026-01-01", "2027-12-31", "2026-11-05"]), // E: cancelou antes do corte, fica de fora
  ];

  it("separa entradas, cancelamentos e vencimentos e sempre fecha a conta", () => {
    const r = movimentoAteOFim(alunos, "2026-11", 10);
    expect(r).toEqual({ base: 3, fim: 2, entradas: 1, cancelados: 1, vencidos: 1 });
    expect(r.base + r.entradas - r.cancelados - r.vencidos).toBe(r.fim);
  });

  it("no último dia do mês não sobra janela: nada entra nem sai", () => {
    const r = movimentoAteOFim(alunos, "2026-11", 30);
    expect(r.entradas + r.cancelados + r.vencidos).toBe(0);
    expect(r.base).toBe(r.fim);
  });

  it("dia 31 num mês de 30 dias vira o último dia", () => {
    expect(movimentoAteOFim(alunos, "2026-11", 31)).toEqual(movimentoAteOFim(alunos, "2026-11", 30));
    expect(movimentoAteOFim([aluno(["2026-02-01", "2026-12-31"])], "2026-02", 30).base).toBe(1);
  });
});

describe("projeção pelos 3 meses anteriores (servidor)", () => {
  // 20 alunos fixos; em agosto, setembro e outubro, 2 alunos do mês cancelam no dia 20 e 1 entra no dia 25 (e cancela no dia 5 do mês seguinte)
  const alunos = Array.from({ length: 20 }, LONGO);
  for (const [m, seg] of [["2026-08", "2026-09"], ["2026-09", "2026-10"], ["2026-10", "2026-11"]]) {
    alunos.push(aluno([`${m}-01`, "2027-12-31", `${m}-20`]), aluno([`${m}-01`, "2027-12-31", `${m}-20`]));
    alunos.push(aluno([`${m}-25`, "2027-12-31", `${seg}-05`]));
  }

  it("entradas pela média e saídas pela parte da base, somados os 3 meses", () => {
    const p = projetarBase(alunos, "2026-11", 10);
    expect(p.ativosHoje).toBe(20);
    expect(p.entradas).toBe(1);
    expect(p.cancelados).toBeCloseTo((20 * 6) / 66, 10);
    expect(p.vencidos).toBe(0);
    expect(p.fim).toBeCloseTo(20 + 1 - (20 * 6) / 66, 10);
    expect(p.real).toBe(20);
  });

  it("grava a projeção de hoje e o acerto dos 6 meses fechados, do mais recente para o mais antigo", () => {
    const b = baseProjetadaDoMes(alunos, "2026-11-10");
    expect(b.em).toBe("2026-11-10");
    expect(b.ativosHoje).toBe(20);
    expect(b.cancelados).toBe(1.8);
    expect(b.acerto).toHaveLength(MESES_ACERTO);
    expect(b.acerto.map((a: unknown[]) => a[0])).toEqual(["2026-10", "2026-09", "2026-08", "2026-07", "2026-06", "2026-05"]);
    // outubro fechou com 20 + o aluno que entrou no dia 25
    expect(b.acerto[0][2]).toBe(21);
  });
});

describe("quadro da tela", () => {
  const bp = (em: string, extra: Partial<BaseProjetada> = {}): BaseProjetada => ({
    em, ativosHoje: 1000, entradas: 40.4, cancelados: 20.4, vencidos: 10.4,
    acerto: [["2026-11", 1010, 1000], ["2026-10", 990, 1000]], ...extra,
  });
  const md = {
    month: "2026-12",
    units: [
      { name: "A", baseProjetada: bp("2026-12-04") },
      { name: "B", baseProjetada: bp("2026-12-04") },
      { name: "C", baseProjetada: bp("2026-12-03", { ativosHoje: 5000 }) }, // não lida na última noite
      { name: "D" },
    ] as unknown as UnitData[],
  } as unknown as MonthData;

  it("na rede soma só as unidades da projeção mais recente e avisa quantas faltam", () => {
    const q = quadroBaseProjetada(md, null)!;
    expect(q.em).toBe("2026-12-04");
    expect(q.unidades).toBe(2);
    expect(q.esperadas).toBe(4);
    expect(q.ativosHoje).toBe(2000);
  });

  it("arredonda as partes e o fim é a conta das partes arredondadas", () => {
    const q = quadroBaseProjetada(md, null)!;
    expect([q.entradas, q.cancelados, q.vencidos]).toEqual([81, 41, 21]);
    expect(q.fim).toBe(2000 + 81 - 41 - 21);
  });

  it("acerto e faixa pelo erro médio", () => {
    const q = quadroBaseProjetada(md, null)!;
    expect(q.acerto).toEqual([
      { mes: "2026-11", projetado: 2020, real: 2000, erroPct: expect.closeTo(1, 10) },
      { mes: "2026-10", projetado: 1980, real: 2000, erroPct: expect.closeTo(-1, 10) },
    ]);
    expect(q.erroMedio).toBeCloseTo(1, 10);
    expect(q.faixa).toEqual([q.fim - Math.round(q.fim * 0.01), q.fim + Math.round(q.fim * 0.01)]);
  });

  it("por unidade, sem projeção ou sem mês: nada", () => {
    expect(quadroBaseProjetada(md, "C")!.ativosHoje).toBe(5000);
    expect(quadroBaseProjetada(md, "D")).toBeNull();
    expect(quadroBaseProjetada(undefined, null)).toBeNull();
  });

  it("sem meses fechados no acerto não há faixa", () => {
    const so = { month: "2026-12", units: [{ name: "A", baseProjetada: bp("2026-12-04", { acerto: [] }) }] } as unknown as MonthData;
    const q = quadroBaseProjetada(so, null)!;
    expect(q.erroMedio).toBeNull();
    expect(q.faixa).toBeNull();
  });
});

describe("cartão", () => {
  const md = { month: "2026-12", units: [{ name: "A", baseProjetada: { em: "2026-12-04", ativosHoje: 1000, entradas: 40, cancelados: 20, vencidos: 10, acerto: [["2026-11", 1010, 1000]] } }, { name: "B" }] } as unknown as MonthData;
  const q = quadroBaseProjetada(md, null)!;

  it("a cascata termina no fim do mês", () => {
    const passos = passosDaProjecao(q);
    expect(passos.map((p) => p.nome)).toEqual(["Hoje", "Novos e retornos", "Cancelamentos", "Vencimentos", "Fim do mês"]);
    expect(passos[3].base).toBe(q.fim);
    // cada degrau começa onde o anterior parou
    expect(passos[1].base + passos[1].valor).toBe(passos[2].base + passos[2].valor);
    expect(passos[3].base + passos[3].valor).toBe(passos[2].base);
  });

  it("mostra a projeção, a faixa, o acerto e o aviso de unidades faltando", () => {
    const h = limpo(renderToString(<BaseProjetadaCard quadro={q} unitLabel="Rede" monthLabel="Dezembro 2026" />));
    expect(h).toContain("Deve fechar o mês com");
    expect(h).toContain("1.010 alunos");
    expect(h).toContain("Faixa pelo erro médio de 1 mês");
    expect(h).toContain("projeção feita em 04/12");
    expect(h).toContain("Projeção no dia 4");
    expect(h).toContain("Soma de 1 de 2 unidades");
  });

  it("sem projeção, avisa quando aparece", () => {
    const h = limpo(renderToString(<BaseProjetadaCard quadro={null} unitLabel="Rede" monthLabel="Dezembro 2026" />));
    expect(h).toContain("A projeção aparece depois da próxima carga noturna do EVO.");
  });
});
