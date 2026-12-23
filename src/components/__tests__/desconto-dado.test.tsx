import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { DescontoDado } from "@/components/DescontoDado";
import { somarDescontoPlanos, somarDescontoResumo, somarDescontoVendedores, descontoPerc, type UnitData } from "@/data/dashboardData";

const unidade = (o: Partial<UnitData>) => ({ name: "Asa Norte", ...o }) as UnitData;
const render = (total: UnitData) => renderToString(<DescontoDado total={total} monthLabel="novembro de 2026" partial={false} unitLabel="Asa Norte" />);
const html = (s: string) => s.replace(/<!-- -->/g, "").replace(/ /g, " ");

describe("Desconto dado", () => {
  it("mostra o valor, a porcentagem do preço cheio, os planos e os colaboradores", () => {
    const t = html(render(unidade({
      descontoResumo: [100, 40, 2000, 8000],
      descontoPlanos: [["WG LOCAL | R$ 129,90", 60, 30, 1500, 5000]],
      descontoVendedores: [["Ana Souza", 20, 15, 900, 2100]],
    })));
    expect(t).toContain("R$ 2.000");
    expect(t).toContain("20,0%"); // 2.000 de 10.000 de preço cheio
    expect(t).toContain("40 de 100");
    expect(t).toContain("WG LOCAL | R$ 129,90");
    expect(t).toContain("Ana Souza");
    expect(t).toContain("30,0%"); // 900 de 3.000
  });
  it("mostra por quanto saíram os contratos com desconto; leitura antiga não inventa o valor", () => {
    const t = html(render(unidade({ descontoResumo: [94, 8, 160, 14000, 1359.2], descontoPlanos: [["WG 30", 37, 6, 120, 6900, 1019.4]] })));
    expect(t).toContain("Esses contratos saíram por");
    expect(t).toContain("R$ 1.359,20");
    expect(t).toContain("R$ 1.019,40");
    expect(t).toContain("R$ 1.139,40"); // preço cheio
    expect(t).toContain("R$ 169,90 cada");
    const antigo = html(render(unidade({ descontoResumo: [94, 8, 160, 14000], descontoPlanos: [["WG 30", 37, 6, 120, 6900]] })));
    expect(antigo).not.toContain("saíram por");
    expect(somarDescontoResumo([unidade({ descontoResumo: [1, 1, 1, 1] }), unidade({ descontoResumo: [1, 1, 1, 1, 1] })])).toHaveLength(4);
  });
  it("sem nomes (unidade de outra pessoa) mostra só o desconto e os planos", () => {
    const t = html(render(unidade({ descontoResumo: [10, 2, 100, 900], descontoPlanos: [["WG PRO", 10, 2, 100, 900]] })));
    expect(t).toContain("Em quais planos");
    expect(t).not.toContain("Quem mais dá desconto");
  });
  it("avisa quando o mês ainda não foi lido", () => {
    expect(html(render(unidade({})))).toContain("próxima atualização");
  });
  it("na rede soma as unidades, junta os planos e põe a unidade ao lado do colaborador", () => {
    const a = unidade({ name: "A", descontoResumo: [10, 5, 100, 900], descontoPlanos: [["P", 10, 5, 100, 900]], descontoVendedores: [["Ana", 10, 5, 100, 900]] });
    const b = unidade({ name: "B", descontoResumo: [10, 5, 300, 700], descontoPlanos: [["P", 10, 5, 300, 700]], descontoVendedores: [["Bia", 10, 5, 300, 700]] });
    expect(somarDescontoResumo([a, b])).toEqual([20, 10, 400, 1600]);
    expect(descontoPerc(somarDescontoResumo([a, b]))).toBeCloseTo(20, 5);
    expect(somarDescontoPlanos([a, b])).toEqual([["P", 20, 10, 400, 1600, null]]);
    expect(somarDescontoVendedores([a, b]).map((v) => [v[0], v[6]])).toEqual([["Bia", "B"], ["Ana", "A"]]);
  });
});
