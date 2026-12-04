import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { resumoAluno, safrasDeEntrada } from "../../../server/ativos.js";
import { quadroDeSafras, retencaoMedia, SAFRA_MINIMA } from "@/data/safras";
import { SafrasCard, corDaRetencao } from "@/components/retencao/SafrasCard";
import type { Safras } from "@/data/dashboardData";

const limpo = (h: string) => h.replace(/<!-- -->/g, "");
const T = "T00:00:00";
type C = { ini: string; fim: string; cancel?: string; plano?: string };
const aluno = (id: number, cs: C[]) => resumoAluno({
  idMember: id, gender: "F", birthDate: null,
  memberships: cs.map((c) => ({ startDate: `${c.ini}${T}`, endDate: `${c.fim}${T}`, cancelDate: c.cancel ? `${c.cancel}${T}` : null, membershipStatus: "active", valueNextMonth: 0, freezes: [], name: c.plano ?? "WG LOCAL", idMembership: 1 })),
});
const tipoDe = (nome: string) => (/DI[AÁ]RIA/.test(nome) ? "Diárias" : /EXPERIMENTAL/.test(nome) ? "Free pass e experimental" : "WG Local");

describe("safras de entrada (servidor)", () => {
  const hoje = "2026-12-04";
  const alunos = [
    aluno(1, [{ ini: "2026-09-10", fim: "2027-09-10" }]), // entrou em setembro e segue
    aluno(2, [{ ini: "2026-09-15", fim: "2027-09-15", cancel: "2026-10-20" }]), // cancelou em outubro
    aluno(3, [{ ini: "2026-09-20", fim: "2027-09-20", cancel: "2026-09-25" }]), // saiu no próprio mês
    aluno(4, [{ ini: "2026-09-01", fim: "2026-09-30" }, { ini: "2026-11-05", fim: "2027-11-05" }]), // saiu em outubro e voltou em novembro
    aluno(5, [{ ini: "2026-08-03", fim: "2026-08-03", plano: "DIÁRIA" }, { ini: "2026-10-02", fim: "2027-10-02" }]), // diária em agosto não abre safra: entra em outubro
    aluno(6, [{ ini: "2026-07-01", fim: "2026-07-01", plano: "AULA EXPERIMENTAL" }]), // só experimental: nenhuma safra
    aluno(7, [{ ini: "2026-12-01", fim: "2027-12-01" }]), // mês em andamento: fora
  ];
  const r = safrasDeEntrada(alunos, hoje, tipoDe, 4, 12);
  const linha = (ym: string) => r.linhas.find((l: unknown[]) => l[0] === ym);

  it("usa as safras dos meses fechados, da mais antiga para a mais nova", () => {
    expect(r.ate).toBe("2026-11");
    expect(r.linhas.map((l: unknown[]) => l[0])).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
  });

  it("conta ativos no fim de cada mês de casa; quem voltou conta de novo", () => {
    // setembro: 4 entraram; fim de set: 1, 2 e 4 (3 saiu); fim de out: só o 1 (2 cancelou, 4 venceu); fim de nov: 1 e 4 (voltou)
    expect(linha("2026-09")).toEqual(["2026-09", 4, [3, 1, 2]]);
  });

  it("diária e experimental não abrem safra", () => {
    expect(linha("2026-08")).toEqual(["2026-08", 0, [0, 0, 0, 0]]);
    expect(linha("2026-10")).toEqual(["2026-10", 1, [1, 1]]);
  });
});

describe("quadro das safras na tela", () => {
  const a: Safras = { ate: "2026-11", linhas: [["2026-09", 40, [36, 30, 28]], ["2026-10", 20, [18, 15]]] };
  const b: Safras = { ate: "2026-11", linhas: [["2026-09", 60, [54, 45, 42]], ["2026-11", 50, [45]]] };

  it("soma as unidades por mês de entrada e calcula a %", () => {
    const q = quadroDeSafras([a, b], 3)!;
    expect(q.linhas.map((l) => [l.mes, l.entraram, l.ativos])).toEqual([["2026-09", 100, [90, 75, 70]], ["2026-10", 20, [18, 15]], ["2026-11", 50, [45]]]);
    expect(q.linhas[0].pct).toEqual([90, 75, 70]);
    expect([q.unidades, q.esperadas]).toEqual([2, 3]);
  });

  it("a média de um mês de casa usa só as safras que chegaram lá e com alunos suficientes", () => {
    const q = quadroDeSafras([a, b])!;
    expect(SAFRA_MINIMA).toBe(30);
    // mês 1: setembro (100, 75) entra; outubro tem 20 alunos (fica fora)
    expect(retencaoMedia(q.linhas, 1)).toEqual({ pct: 75, safras: 1 });
    expect(retencaoMedia(q.linhas, 0)!.pct).toBeCloseTo(((90 + 45) / 150) * 100, 5);
    expect(retencaoMedia(q.linhas, 6)).toBeNull();
  });

  it("o cartão mostra as safras, os destaques e explica a diferença para os Novos", () => {
    const h = limpo(renderToString(<SafrasCard quadro={quadroDeSafras([a, b], 3)} unitLabel="Rede" />));
    expect(h).toContain("Retenção por safra de entrada");
    expect(h).toContain("Seguem na base depois de 3 meses");
    expect(h).toContain("75%");
    expect(h).toContain("Soma de 2 de 3 unidades");
    expect(h).toContain("Fluxo de clientes");
    expect(corDaRetencao(100)).toBe("hsl(0 72% 51% / 0.06)");
    expect(corDaRetencao(null)).toBeUndefined();
  });

  it("sem foto, avisa que vem na próxima carga", () => {
    expect(limpo(renderToString(<SafrasCard quadro={null} unitLabel="Unidade X" />))).toContain("próxima carga noturna");
  });
});
