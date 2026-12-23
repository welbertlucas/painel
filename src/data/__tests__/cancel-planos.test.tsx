import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { cancelamentosPorPlano, movimentoDoMes, resumoAluno } from "../../../server/ativos.js";
// @ts-expect-error módulo JS do servidor
import { mensalidadeDoPlano } from "../../../server/vendas.js";
import { quadroDePlanos, MAX_LINHAS_PLANOS } from "@/data/cancelPlanos";
import { CancelPlanosCard } from "@/components/clientes/CancelPlanosCard";
import { MotivosCancelamento } from "@/components/clientes/MotivosCancelamento";
import type { CancelPlanos, UnitData } from "@/data/dashboardData";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");
const T = "T00:00:00";
type Contrato = { ini: string; fim: string; cancel?: string; plano: string; id?: number };
const aluno = (id: number, contratos: Contrato[]) => resumoAluno({
  idMember: id, gender: "F", birthDate: null,
  memberships: contratos.map((c) => ({ startDate: `${c.ini}${T}`, endDate: `${c.fim}${T}`, cancelDate: c.cancel ? `${c.cancel}${T}` : null, membershipStatus: c.cancel ? "canceled" : "active", valueNextMonth: 0, freezes: [], name: `  ${c.plano}  `, idMembership: c.id ?? 1 })),
});
const tipoDe = (nome: string) => (/LOCAL/.test(nome) ? "WG Local" : /REDE/.test(nome) ? "WG Rede" : "Promoções");

describe("cancelamento por plano (histórico de contratos)", () => {
  const hoje = "2026-12-04";
  const alunos = [
    aluno(1, [{ ini: "2025-06-01", fim: "2027-06-01", plano: "WG LOCAL  MENSAL" }]), // fica o período todo
    aluno(2, [{ ini: "2026-01-10", fim: "2027-01-10", cancel: "2026-05-20", plano: "WG REDE ANUAL" }]), // entra e cancela
    aluno(3, [{ ini: "2025-03-01", fim: "2026-03-01", plano: "WG LOCAL MENSAL" }, { ini: "2026-02-20", fim: "2027-02-20", cancel: "2026-08-05", plano: "WG REDE ANUAL" }]), // renova antes do fim e cancela
    aluno(4, [{ ini: "2026-09-03", fim: "2026-09-03", cancel: "2026-09-03", plano: "DIÁRIA" }]), // entra e sai no mesmo mês
    aluno(5, [{ ini: "2026-11-10", fim: "2027-11-10", cancel: "2026-12-02", plano: "WG LOCAL MENSAL" }]), // cancela no mês em andamento: fora
  ];
  const r = cancelamentosPorPlano(alunos, hoje, tipoDe);

  it("usa os 12 meses fechados antes de hoje", () => {
    expect([r.de, r.ate, r.meses]).toEqual(["2025-12", "2026-11", 12]);
  });

  it("somando os planos, bate com os ativos no início e os cancelados de cada mês (as contas do churn)", () => {
    let base = 0, canc = 0;
    for (let m = 0; m < 12; m++) {
      const ym = new Date(Date.UTC(2025, 11 + m, 1)).toISOString().slice(0, 7);
      const mv = movimentoDoMes(alunos, ym, hoje);
      base += mv.ativosIni; canc += mv.cancelados;
    }
    expect(r.planos.reduce((s: number, p: number[]) => s + p[2], 0)).toBe(base);
    expect(r.planos.reduce((s: number, p: number[]) => s + p[3], 0)).toBe(canc);
    expect(r.tipos.reduce((s: number, p: number[]) => s + p[1], 0)).toBe(base);
    expect(r.tipos.reduce((s: number, p: number[]) => s + p[2], 0)).toBe(canc);
  });

  it("conta no plano vigente no início do mês e no plano cancelado, com o tempo de casa desde o 1º contrato", () => {
    const plano = (n: string) => r.planos.find((p: unknown[]) => p[0] === n);
    // aluno 1 (12 meses) + aluno 3 em dez–fev (3 meses; o contrato novo de 20/02 só vale no início de março) = 15
    expect(plano("WG LOCAL MENSAL")).toEqual(["WG LOCAL MENSAL", "WG Local", 15, 0, 0, 0, 0]);
    // aluno 2 de fev a mai (4) + aluno 3 de mar a ago (6) = 10; 2 cancelamentos: 130 dias (10/01 a 20/05) + 522 dias (01/03/2025 a 05/08/2026)
    expect(plano("WG REDE ANUAL")).toEqual(["WG REDE ANUAL", "WG Rede", 10, 2, 130 + 522, 0, 0]);
    // diária: cancelou sem estar ativo no início de nenhum mês
    expect(plano("DIÁRIA")).toEqual(["DIÁRIA", "Promoções", 0, 1, 0, 0, 0]);
  });

  it("guarda os planos maiores e junta o resto em Demais planos, com os tipos completos", () => {
    const muitos = Array.from({ length: 45 }, (_, i) => aluno(100 + i, [{ ini: "2025-01-01", fim: "2027-01-01", plano: `PLANO ${String(i).padStart(2, "0")}` }]));
    const g = cancelamentosPorPlano(muitos, hoje, () => "WG Local");
    expect(g.planos).toHaveLength(41);
    expect(g.planos[40]).toEqual(["Demais planos", null, 60, 0, 0, 0, 0]);
    expect(g.tipos).toEqual([["WG Local", 540, 0, 0, 0, 0]]);
  });
});

describe("quadro do cancelamento por plano na tela", () => {
  const foto = (de: string, ate: string, planos: CancelPlanos["planos"], tipos: CancelPlanos["tipos"]): CancelPlanos => ({ de, ate, meses: 12, planos, tipos });
  const a = foto("2025-12", "2026-11", [["WG LOCAL", "WG Local", 1200, 60, 60 * 300], ["DIÁRIA", "Diárias", 0, 5, 0]], [["WG Local", 1200, 60, 18000], ["Diárias", 0, 5, 0]]);
  const b = foto("2025-11", "2026-10", [["WG REDE", "WG Rede", 600, 12, 12 * 600]], [["WG Local", 300, 30, 3000], ["WG Rede", 600, 12, 7200]]);

  it("na rede soma as unidades por tipo; sem base, a taxa fica vazia", () => {
    const q = quadroDePlanos([a, b], true)!;
    expect([q.de, q.ate, q.unidades]).toEqual(["2025-11", "2026-11", 2]);
    const local = q.linhas.find((l) => l.rotulo === "WG Local")!;
    expect([local.base, local.canc]).toEqual([1500, 90]);
    expect(local.t).toBeCloseTo(6, 5);
    expect(q.linhas.find((l) => l.rotulo === "Diárias")!.t).toBeNull();
    expect(q.geral.base).toBe(2100);
    expect(q.geral.canc).toBe(107);
  });

  it("numa unidade mostra os planos pelo nome e junta a cauda em Demais planos", () => {
    const planos: CancelPlanos["planos"] = Array.from({ length: MAX_LINHAS_PLANOS + 3 }, (_, i) => [`P${i}`, "WG Local", 100 - i, 1, 30]);
    planos.push(["Demais planos", null, 5, 1, 30]);
    const q = quadroDePlanos([foto("2025-12", "2026-11", planos, [])], false)!;
    expect(q.linhas).toHaveLength(MAX_LINHAS_PLANOS + 1);
    const demais = q.linhas[MAX_LINHAS_PLANOS];
    expect(demais.rotulo).toBe("Demais planos");
    expect(demais.base).toBe(planos.slice(MAX_LINHAS_PLANOS).reduce((s, p) => s + p[2], 0));
  });

  it("o cartão mostra a taxa média, o tempo de casa e o período", () => {
    const h = limpo(renderToString(<CancelPlanosCard quadro={quadroDePlanos([a], false)} unitLabel="Unidade X" porTipo={false} />));
    expect(h).toContain("Cancelamento por plano");
    expect(h).toContain("12 meses fechados");
    expect(h).toContain("5,0%"); // WG LOCAL: 60 ÷ 1.200
    expect(h).toContain("9,9 meses"); // 300 dias ÷ 30,4375
    expect(h).toContain("60 de 1.200");
    expect(h).toContain("Plano que mais cancela: WG LOCAL");
  });

  it("na rede com parte das unidades, diz quantas faltam", () => {
    const q = { ...quadroDePlanos([a, b], true)!, esperadas: 5 };
    expect(limpo(renderToString(<CancelPlanosCard quadro={q} unitLabel="Rede" porTipo />))).toContain("Soma de 2 de 5 unidades");
  });

  it("sem foto, avisa que vem na próxima carga", () => {
    expect(limpo(renderToString(<CancelPlanosCard quadro={null} unitLabel="Rede" porTipo />))).toContain("próxima carga noturna");
  });

  it("com o cartão novo, o de motivos fica só com os motivos", () => {
    const total = { motivosCancel: { Mudança: 6 }, canceladosPlanos: [["WG LOCAL", 6]] } as unknown as UnitData;
    const h = limpo(renderToString(<MotivosCancelamento total={total} monthLabel="Out" partial={false} unitLabel="X" mostrarPlanos={false} />));
    expect(h).not.toContain("Planos cancelados");
    expect(h).toContain("Cancelamento por plano");
  });
});

describe("LTV por plano", () => {
  const alunos = [aluno(2, [{ ini: "2026-01-10", fim: "2027-01-10", cancel: "2026-05-20", plano: "WG REDE ANUAL" }])];
  it("é a mensalidade de tabela × meses de casa de quem saiu; sem mensalidade, não entra", () => {
    const meses = 130 / 30.4375;
    const r = cancelamentosPorPlano(alunos, "2026-12-04", tipoDe, 12, () => 150);
    const l = r.planos[0];
    expect(l[6]).toBe(1);
    expect(l[5]).toBeCloseTo(150 * meses, 2);
    expect(quadroDePlanos([r], false)!.linhas[0].ltv).toBeCloseTo(150 * meses, 2);
    expect(quadroDePlanos([r], true)!.geral.ltv).toBeCloseTo(150 * meses, 2);
    expect(limpo(renderToString(<CancelPlanosCard quadro={quadroDePlanos([r], false)} unitLabel="A" porTipo={false} />))).toContain("LTV de quem saiu");
    expect(quadroDePlanos([cancelamentosPorPlano(alunos, "2026-12-04", tipoDe)], false)!.linhas[0].ltv).toBeNull();
  });
  it("carga antiga (sem os números do LTV) não mostra média parcial", () => {
    const antiga = { de: "2025-12", ate: "2026-11", meses: 12, planos: [["P", "WG Local", 10, 1, 100]], tipos: [["WG Local", 10, 1, 100]] } as CancelPlanos;
    const nova = cancelamentosPorPlano(alunos, "2026-12-04", tipoDe, 12, () => 150);
    expect(quadroDePlanos([antiga, nova], true)!.geral.ltv).toBeNull();
  });
  it("mensalidade de tabela: recorrência, contrato comum por mês, cortesia e cadastro suspeito", () => {
    expect(mensalidadeDoPlano({ membershipType: "Monthly recurrence", value: 139.9, duration: 0, durationType: "Months" })).toBe(139.9);
    expect(mensalidadeDoPlano({ membershipType: "Common contract", value: 1438.8, duration: 12, durationType: "Months" })).toBe(119.9);
    expect(mensalidadeDoPlano({ membershipType: "Common contract", value: 189.9, duration: 30, durationType: "Days" })).toBe(189.9);
    expect(mensalidadeDoPlano({ membershipType: "Common contract", value: 119.9, duration: 12, durationType: "Months" })).toBeNull();
    expect(mensalidadeDoPlano({ membershipType: "Common contract", value: 0, duration: 3, durationType: "Months" })).toBeNull();
  });
});

