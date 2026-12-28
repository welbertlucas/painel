import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulo JS do servidor
import { perfilDosExAlunos } from "../../../server/perfil.js";
import { diferenca, PerfilExAlunos } from "@/components/PerfilExAlunos";
import { somarPerfilExAlunos, type UnitData } from "@/data/dashboardData";

describe("perfil dos ex-alunos", () => {
  const p = perfilDosExAlunos(
    [{ gender: "F", birthDate: "2000-01-01", maritalStatus: "solteiro" }, { gender: "F", birthDate: "1990-01-01" }],
    [{ gender: "M", birthDate: "2000-01-01" }],
    "2026-12-28",
  );

  it("conta por gênero e idade, sem guardar estado civil nem dado pessoal", () => {
    expect(p).toEqual({ ex: { g: [2, 0, 0], i: [0, 0, 1, 1, 0, 0, 0, 0] }, ativos: { g: [0, 1, 0], i: [0, 0, 1, 0, 0, 0, 0, 0] } });
  });

  it("soma as unidades e ignora as que não têm a leitura", () => {
    const s = somarPerfilExAlunos([{ perfilExAlunos: p }, {}, { perfilExAlunos: p }]);
    expect(s.ex.g).toEqual([4, 0, 0]);
    expect(s.ativos.g).toEqual([0, 2, 0]);
  });

  it("compara com os ativos em pontos percentuais; sem dado, avisa quando chega", () => {
    expect(diferenca(3, 4, 1, 2)).toBe(25);
    expect(diferenca(1, 0, 1, 2)).toBeNull();
    const card = (total: unknown) => renderToString(<PerfilExAlunos total={total as UnitData} monthLabel="dez" unitLabel="Rede" />);
    expect(card({ perfilExAlunos: p })).toContain("100,0%");
    expect(card({})).toContain("carga da madrugada");
  });
});
