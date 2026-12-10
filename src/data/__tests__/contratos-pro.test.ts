import { describe, expect, it, vi } from "vitest";
// @ts-expect-error módulo JS do servidor
import { alcance, contratosUnidade, ehUnidadePro } from "../../../server/contratos.js";

const chamadas: string[] = [];
vi.mock("../../../server/evo.js", () => ({
  fetchAll: async (path: string) => { chamadas.push(path); return path.startsWith("/membership") ? [{ idMembership: 7, value: 100, accessBranches: [] }] : []; },
}));

const plano = (n: number) => ({ accessBranches: Array.from({ length: n }, (_, i) => ({ idBranch: i })) });

describe("alcance do plano", () => {
  it("fora das Pro, vale a lista de unidades do cadastro", () => {
    expect(alcance(plano(1))).toBe("local");
    expect(alcance(plano(0))).toBe("local");
    expect(alcance(plano(5))).toBe("local");
    expect(alcance(plano(9))).toBe("local");
    expect(alcance(plano(10))).toBe("rede");
  });

  it("nas unidades Pro todo plano é de rede", () => {
    expect(alcance(plano(1), true)).toBe("rede");
    expect(alcance(undefined, true)).toBe("rede");
  });

  it("reconhece as unidades Pro pelo nome", () => {
    expect(["Águas Claras Pro", "Goiânia Pro-GO", "Salvador Pro-BA"].every(ehUnidadePro)).toBe(true);
    expect(["Gama", "Águas Claras Metrópole", "Sobradinho"].some(ehUnidadePro)).toBe(false);
  });
});

describe("contratos a partir da lista de alunos já baixada", () => {
  it("conta só os alunos com status Active e não baixa os alunos de novo", async () => {
    const contrato = (membershipStatus: string, name = "MENSAL") => ({ idMembership: 7, membershipStatus, name });
    const membros = [
      { status: "Active", memberships: [contrato("active"), contrato("active", "PERSONAL X"), contrato("expired")] },
      { status: "Active", memberships: [contrato("active")] },
      { status: "Inactive", memberships: [contrato("active")] },
    ];
    chamadas.length = 0;
    const r = await contratosUnidade(5, membros);
    expect(r).toMatchObject({ alunosAtivos: 2, contratosAtivos: 3, contratosPersonal: 1, contratosLocal: 2, contratosRede: 0, contratosWg30: 0, contratosOutros: 1 }); // o PERSONAL não tem tipo de plano: vai para outros
    expect(chamadas.some((c) => c.startsWith("/members?"))).toBe(false);
  });

  it("conta os contratos ativos por plano, do maior para o menor, sem espaços sobrando e sem dado de aluno", async () => {
    const contrato = (name: string, membershipStatus = "active") => ({ idMembership: 7, membershipStatus, name });
    const membros = [
      { status: "Active", memberships: [contrato("WG  LOCAL 149,90"), contrato("PLANO FIT")] },
      { status: "Active", memberships: [contrato("WG LOCAL 149,90 "), contrato("WG LOCAL 149,90", "expired")] },
      { status: "Active", memberships: [contrato("PLANO FIT"), contrato("BLACK")] },
    ];
    const r = await contratosUnidade(5, membros);
    expect(r.contratosPlanos).toEqual([["PLANO FIT", 2], ["WG LOCAL 149,90", 2], ["BLACK", 1]]);
    expect(r.contratosPlanos.reduce((s: number, p: [string, number]) => s + p[1], 0)).toBe(r.contratosAtivos);
    expect(JSON.stringify(r)).not.toMatch(/idMember|cpf|email/i);
  });
});

// @ts-expect-error módulo JS do servidor
import { grupoDoContrato } from "../../../server/contratos.js";

describe("grupo do contrato ativo (Local, Rede, WG 30 e outros)", () => {
  const plano10 = plano(10), plano1 = plano(1);
  it("WG 30 sai de Local e Rede, até o de Asa Norte que se chama MENSAL", () => {
    expect(grupoDoContrato("WG 30", plano1, false)).toBe("wg30");
    expect(grupoDoContrato("WG 30", plano10, false)).toBe("wg30");
    expect(grupoDoContrato("WORLD GYM MENSAL (R$ 189,90)", plano1, false)).toBe("wg30");
  });
  it("WG Local e WG Rede seguem o alcance do plano", () => {
    expect(grupoDoContrato("WG LOCAL ANUAL", plano1, false)).toBe("local");
    expect(grupoDoContrato("WG REDE ANUAL", plano10, false)).toBe("rede");
    expect(grupoDoContrato("WG LOCAL ANUAL", plano1, true)).toBe("rede"); // unidade Pro
  });
  it("diária, free pass, promoção e parceria viram outros", () => {
    expect(grupoDoContrato("WG DIÁRIA", plano1, false)).toBe("outros");
    expect(grupoDoContrato("FREE PASS", plano1, false)).toBe("outros");
    expect(grupoDoContrato("WG LOCAL MILITAR", plano1, false)).toBe("outros");
  });
});

describe("alunos ativos por plano e por grupo", () => {
  it("quem tem dois contratos conta uma vez em cada plano e em cada grupo", async () => {
    const c = (name: string) => ({ idMembership: 7, membershipStatus: "active", name });
    const membros = [
      { status: "Active", memberships: [c("WG 30"), c("WG 30")] },
      { status: "Active", memberships: [c("WG 30"), c("WG DIÁRIA")] },
      { status: "Active", memberships: [c("WG LOCAL ANUAL")] },
    ];
    const r = await contratosUnidade(5, membros);
    expect(r.contratosPlanos[0]).toEqual(["WG 30", 3]);
    expect(r.alunosPlanos[0]).toEqual(["WG 30", 2]);
    expect(r.alunosGrupos).toMatchObject({ wg30: 2, outros: 1, local: 1 });
    expect(JSON.stringify(r)).not.toMatch(/idMember|cpf|email/i);
  });
});
