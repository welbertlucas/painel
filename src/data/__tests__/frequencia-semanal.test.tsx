import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { anotarDiasAtivos, anotarVisita, diasAtivos, faixaDaFrequencia, faixasDeFrequencia, ultimoDiaFrequencia, LIMITES_FREQ } from "../../../server/frequencia.js";
// @ts-expect-error módulo JS do servidor
import { acumularEntradas } from "../../../server/entradas.js";
// @ts-expect-error módulo JS do servidor
import { resumoAluno } from "../../../server/ativos.js";
import { quadroDeFrequencia } from "@/data/frequencia";
import { FrequenciaSemanalCard } from "@/components/clientes/FrequenciaSemanalCard";
import type { MonthData, UnitData } from "@/data/dashboardData";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");
const T = "T00:00:00";
const aluno = (id: number, ini: string, fim: string, extra: Record<string, unknown> = {}) => resumoAluno({
  idMember: id, gender: "F", birthDate: null,
  memberships: [{ startDate: `${ini}${T}`, endDate: `${fim}${T}`, cancelDate: null, membershipStatus: "active", valueNextMonth: 0, freezes: [], name: "WG LOCAL", idMembership: 1, ...extra }],
});

describe("faixas de frequência (servidor)", () => {
  it("mês fechado vai até o último dia; o mês em andamento, até ontem; no dia 1 não há o que contar", () => {
    expect(ultimoDiaFrequencia("2026-11", "2026-12-04")).toBe("2026-11-30");
    expect(ultimoDiaFrequencia("2026-12", "2026-12-04")).toBe("2026-12-03");
    expect(ultimoDiaFrequencia("2026-12", "2026-12-01")).toBeNull();
  });

  it("dias ativos não contam dias de contrato trancado", () => {
    const a = aluno(1, "2026-01-01", "2026-12-31", { freezes: [{ startSuspend: `2026-11-11${T}`, endSuspend: `2026-11-20${T}`, unlockDate: null }] });
    expect(diasAtivos(a.c, "2026-11-01", "2026-11-30")).toBe(20);
    expect(diasAtivos(aluno(2, "2026-11-20", "2027-11-20").c, "2026-11-01", "2026-11-30")).toBe(11);
  });

  it("separa as faixas nos limites de visitas por semana", () => {
    expect(LIMITES_FREQ).toEqual([2.5, 4.5]);
    expect(faixaDaFrequencia(0, 30)).toBe(0);
    expect(faixaDaFrequencia(1, 30)).toBe(1); // menos de 1 por semana ainda é "até 2"
    expect(faixaDaFrequencia(5, 14)).toBe(2); // 2,5 por semana
    expect(faixaDaFrequencia(4, 14)).toBe(1); // 2,0
    expect(faixaDaFrequencia(9, 14)).toBe(3); // 4,5
    expect(faixaDaFrequencia(8, 14)).toBe(2); // 4,0
  });

  it("junta dias ativos e visitas: faixas + fora = alunos com dia ativo, por unidade lida", () => {
    const arquivo = {};
    const alunos = [
      aluno(1, "2026-01-01", "2026-12-31"), // 30 dias, vem 13 dias -> ~3 por semana
      aluno(2, "2026-01-01", "2026-12-31"), // não vem
      aluno(3, "2026-11-25", "2027-11-25"), // 6 dias: fora
      aluno(4, "2026-11-17", "2027-11-17"), // 14 dias, vem 10 dias -> 5 por semana
      aluno(5, "2025-01-01", "2026-10-31"), // fora do mês: nem entra
    ];
    anotarDiasAtivos(arquivo, alunos, 9, ["2026-11"], "2026-12-04");
    const mes = (arquivo as Record<string, { ate: string; unidades: Record<string, Record<string, number>> }>)["2026-11"];
    expect(mes.ate).toBe("2026-11-30");
    expect(Object.keys(mes.unidades["9"]).sort()).toEqual(["1", "2", "3", "4"]);
    const visitas = new Map<number, number>();
    for (let d = 1; d <= 13; d++) { anotarVisita(visitas, 1, d); anotarVisita(visitas, 1, d); } // duas entradas no dia = uma visita
    for (let d = 17; d <= 26; d++) anotarVisita(visitas, 4, d);
    const f = faixasDeFrequencia(mes, visitas, { 9: "Unidade X" })["Unidade X"];
    expect(f.faixasFreq).toEqual([1, 0, 1, 1]);
    expect(f.freqFora).toBe(1);
    expect(f.faixasFreq.reduce((s: number, n: number) => s + n, 0) + f.freqFora).toBe(4);
    expect(f.freqVisitas).toBe(23);
    expect(f.freqSemanas).toBeCloseTo((30 + 14) / 7, 2);
  });

  it("a leitura das entradas anota as visitas de alunos (não de visitantes)", () => {
    const visitas = new Map<number, number>();
    const reg = (idMember: number | null, dia: string) => ({ idBranch: 5, idMember, idProspect: idMember ? null : 77, entryType: "Controle de acesso", entryAction: "entry", date: `2026-11-${dia}T18:00:00` });
    acumularEntradas({}, [reg(10, "03"), reg(10, "03"), reg(10, "05"), reg(null, "05")], 30, new Set(), null, visitas);
    expect([...visitas]).toEqual([[10, (1 << 2) | (1 << 4)]]);
  });
});

describe("cartão da frequência semanal", () => {
  const u = (name: string, faixasFreq: [number, number, number, number], extra: Partial<UnitData> = {}) => ({ name, faixasFreq, freqVisitas: 300, freqSemanas: 100, freqFora: 2, freqAte: "2026-11-30", ...extra }) as UnitData;
  const meses = [
    { month: "2026-11", units: [u("A", [10, 40, 30, 20]), u("B", [30, 40, 20, 10]), { name: "C" } as UnitData] },
    { month: "2026-12", units: [{ name: "A" } as UnitData, { name: "B" } as UnitData, { name: "C" } as UnitData] },
  ] as unknown as MonthData[];

  it("soma a rede e, sem números no mês escolhido, usa o mês anterior", () => {
    const q = quadroDeFrequencia("2026-12", null, meses)!;
    expect(q.mes).toBe("2026-11");
    expect(q.faixas).toEqual([40, 80, 50, 30]);
    expect(q.media).toBeCloseTo(3, 5);
    expect([q.unidades.length, q.esperadas]).toEqual([2, 3]);
    expect(quadroDeFrequencia("2026-10", null, meses)).toBeNull();
  });

  it("mostra as faixas, a média e as unidades pela parcela que não veio", () => {
    const h = limpo(renderToString(<FrequenciaSemanalCard quadro={quadroDeFrequencia("2026-12", null, meses)} month="2026-12" monthLabel="dezembro de 2026" unit={null} />));
    expect(h).toContain("Frequência semanal dos alunos");
    expect(h).toContain("20,0%"); // não vieram: 40 de 200
    expect(h).toContain("3,0 por semana");
    expect(h).toContain("ainda não tem 7 dias");
    expect(h).toContain("Soma de 2 de 3 unidades");
    expect(h).toContain("Último check-in");
    expect(h.indexOf(">B<")).toBeLessThan(h.indexOf(">A<"));
  });

  it("sem números, explica de quando começa", () => {
    expect(limpo(renderToString(<FrequenciaSemanalCard quadro={null} month="2026-10" monthLabel="outubro de 2026" unit="A" />))).toContain("a partir de dezembro de 2026");
  });
});
