import { describe, expect, it } from "vitest";
import { inadimplenciaDoTotal } from "@/data/dashboardData";

describe("inadimplência da rede pela conta do total", () => {
  it("soma inadimplentes e pagantes: unidade recém-aberta não pesa como uma grande", () => {
    // média simples daria (5 + 100) / 2 = 52,5%
    const v = inadimplenciaDoTotal([{ inadimplentes: 100, pagantes: 2000 }, { inadimplentes: 1, pagantes: 1 }]);
    expect(v).toBeCloseTo((101 / 2001) * 100, 10);
  });

  it("ignora unidades sem pagantes; sem nenhuma, devolve null (fica a conta antiga)", () => {
    expect(inadimplenciaDoTotal([{ inadimplentes: 30, pagantes: 600 }, { inadimplentes: 0, pagantes: 0 }, { inadimplentes: 0 }])).toBe(5);
    expect(inadimplenciaDoTotal([{ inadimplentes: 0, pagantes: 0 }, { inadimplentes: 3 }])).toBeNull();
  });
});
