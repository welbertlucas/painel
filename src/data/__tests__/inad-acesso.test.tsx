import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { inadimplentesPorAcesso } from "../../../server/inadAcesso.js";
// @ts-expect-error módulo JS do servidor
import { contarUltimoAcesso, faixaDoAcesso } from "../../../server/bairros.js";
import { quadroInadAcesso, somaGrupo, GRUPOS_INAD } from "@/data/inadAcesso";
import { InadAcessoCard } from "@/components/clientes/InadAcessoCard";
import type { MonthData, UnitData } from "@/data/dashboardData";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");
const hoje = "2026-12-04";
const membro = (id: number, ultimo: string | null) => ({ idMember: id, lastAccessDate: ultimo ? `${ultimo}T18:30:00` : null, memberships: [] });

describe("faixa do último acesso (servidor)", () => {
  it("corta em 7, 15, 30 e 60 dias; sem acesso é 'nunca'", () => {
    const f = (d: string | null) => faixaDoAcesso(membro(1, d), hoje);
    expect([f("2026-11-27"), f("2026-11-26"), f("2026-11-19"), f("2026-11-18"), f("2026-11-04"), f("2026-11-03"), f("2026-10-05"), f("2026-10-04"), f(null)])
      .toEqual([0, 1, 1, 2, 2, 3, 3, 4, 5]);
  });

  it("o Último check-in continua contando só os ativos", () => {
    const ativo = { ...membro(1, "2026-12-01"), memberships: [{ startDate: "2026-01-01T00:00:00", endDate: "2027-01-01T00:00:00", cancelDate: null, membershipStatus: "active", valueNextMonth: 0, freezes: [], name: "X", idMembership: 1 }] };
    expect(contarUltimoAcesso([ativo, membro(2, "2026-12-01")], hoje)).toEqual([1, 0, 0, 0, 0, 0]);
  });
});

describe("inadimplentes pelo último acesso (servidor)", () => {
  const membros = [membro(1, "2026-12-02"), membro(2, "2026-11-10"), membro(3, "2026-08-01"), membro(4, null), membro(5, "2026-12-03")];

  it("conta só quem está devendo, pelas faixas, sem repetir", () => {
    const r = inadimplentesPorAcesso(membros, [1, 2, 3, 4, 1], hoje, 4);
    expect(r).toEqual({ em: hoje, faixas: [1, 0, 1, 0, 1, 1], fora: 0 });
  });

  it("quem deve e não é aluno da unidade fica em 'fora', e faixas + fora = inadimplentes do painel", () => {
    // 99: pagou por outra pessoa; o painel conta ainda um prospect (id não numérico, fora da lista)
    const r = inadimplentesPorAcesso(membros, [1, 99], hoje, 3);
    expect(r.faixas.reduce((n: number, v: number) => n + v, 0) + r.fora).toBe(3);
    expect(r.fora).toBe(2);
  });

  it("sem o número do painel, usa o tamanho da lista", () => {
    expect(inadimplentesPorAcesso(membros, [1, 99], hoje).fora).toBe(1);
  });
});

describe("quadro e cartão", () => {
  const md = {
    month: "2026-12",
    units: [
      { name: "A", inadAcesso: { em: "2026-12-04", faixas: [10, 5, 4, 3, 2, 1], fora: 2 } },
      { name: "B", inadAcesso: { em: "2026-12-03", faixas: [1, 1, 1, 1, 1, 1], fora: 0 } },
      { name: "C" },
    ] as unknown as UnitData[],
  } as unknown as MonthData;

  it("soma as unidades, guarda a foto mais recente e avisa quantas faltam", () => {
    const q = quadroInadAcesso(md, null)!;
    expect(q.faixas).toEqual([11, 6, 5, 4, 3, 2]);
    expect(q.fora).toBe(2);
    expect(q.em).toBe("2026-12-04");
    expect([q.unidades.length, q.esperadas]).toEqual([2, 3]);
    expect(GRUPOS_INAD.map((g) => somaGrupo(q.faixas, g))).toEqual([17, 9, 5]);
  });

  it("por unidade e sem dados", () => {
    expect(quadroInadAcesso(md, "B")!.faixas).toEqual([1, 1, 1, 1, 1, 1]);
    expect(quadroInadAcesso(md, "C")).toBeNull();
    expect(quadroInadAcesso(undefined, null)).toBeNull();
  });

  it("mostra os grupos, o que fazer, a lista por unidade e os avisos", () => {
    const h = limpo(renderToString(<InadAcessoCard quadro={quadroInadAcesso(md, null)} monthLabel="Dezembro 2026" unitLabel="Rede" partial />));
    expect(h).toContain("Quem deve e ainda vem treinar");
    expect(h).toContain("foto de 04/12");
    expect(h).toContain("Ainda vem (última visita há até 15 dias)");
    expect(h).toContain("17 · 54,8%");
    expect(h).toContain("Cobrar no balcão, na próxima visita.");
    expect(h).toContain("outros 2 inadimplentes não são alunos cadastrados na unidade");
    expect(h).toContain("Soma de 2 de 3 unidades");
  });

  it("estados vazios", () => {
    expect(limpo(renderToString(<InadAcessoCard quadro={null} monthLabel="Dezembro 2026" unitLabel="Rede" partial />))).toContain("depois da próxima carga noturna");
    expect(limpo(renderToString(<InadAcessoCard quadro={null} monthLabel="Outubro 2026" unitLabel="Rede" partial={false} />))).toContain("começou a ser guardado em dezembro de 2026");
    const zerado = { em: "2026-12-04", faixas: [0, 0, 0, 0, 0, 0], fora: 0, unidades: [], esperadas: 1 };
    expect(limpo(renderToString(<InadAcessoCard quadro={zerado} monthLabel="Dezembro 2026" unitLabel="A" partial />))).toContain("Nenhum aluno devendo nesta foto.");
  });
});
