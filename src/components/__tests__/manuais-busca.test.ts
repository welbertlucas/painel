import { describe, expect, it } from "vitest";
import { normalizar } from "../tabs/ManuaisTab";

describe("busca dos manuais", () => {
  it("ignora acento, maiúscula e espaços nas pontas", () => {
    expect(normalizar("  Ceilândia ")).toBe("ceilandia");
    expect(normalizar("Itapoã")).toBe("itapoa");
    expect(normalizar("LOGOS")).toBe("logos");
  });
  it("acha pelo pedaço do nome", () => {
    const nomes = ["Logos das unidades.zip", "Brand Book.pdf", "Placas internas World Gym - PNG.zip"];
    const acha = (t: string) => nomes.filter((n) => normalizar(n).includes(normalizar(t)));
    expect(acha("logo")).toEqual(["Logos das unidades.zip"]);
    expect(acha("PLACAS")).toHaveLength(1);
    expect(acha("zzz")).toEqual([]);
  });
});
