import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error módulo JS do servidor
import { detalhe, quem, semEmail } from "../../../server/registro.js";
// @ts-expect-error módulo JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulo JS do servidor
import { decifrarBackup } from "../../../server/backup.js";
// @ts-expect-error módulo JS do servidor
import { diasComBackup, fazerBackup, lerBackup } from "../../../server/backupUsuarios.js";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); definirArmazem(null); });

describe("registro público das rotinas", () => {
  it("no GitHub não mostra e-mail nem número da rede", () => {
    vi.stubEnv("GITHUB_ACTIONS", "true");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    detalhe("faturamento 123");
    expect(log).not.toHaveBeenCalled();
    expect(quem({ email: "a@exemplo.com" }, 2, 22)).toBe("usuário 3 de 22");
    expect(semEmail("550 <ana.b@exemplo.com.br>: recusado")).toBe("550 <[e-mail]>: recusado");
  });
  it("no computador mostra tudo", () => {
    vi.stubEnv("GITHUB_ACTIONS", "");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    detalhe("faturamento 123");
    expect(log).toHaveBeenCalledWith("faturamento 123");
    expect(quem({ email: "a@exemplo.com" }, 0, 1)).toBe("a@exemplo.com");
  });
});

describe("backup dos usuários no Blob privado", () => {
  const SENHA = "uma-senha-de-backup-bem-longa";
  const lista = [{ id: "1", email: "d@exemplo.com", papel: "dono" }];
  const armar = (inicial: Record<string, unknown>) => {
    const m = new Map(Object.entries(inicial));
    definirArmazem({ ler: async (c: string) => m.get(c) ?? null, gravar: async (c: string, d: unknown) => { m.set(c, d); }, listar: async (p: string) => [...m.keys()].filter((c) => c.startsWith(p)), apagar: async (c: string) => { m.delete(c); } });
    return m;
  };
  it("grava criptografado, abre de volta e apaga só o que passou de 90 dias", async () => {
    const m = armar({ "acesso/usuarios.json": lista, "backup/usuarios/2026-09-25.json": {}, "backup/usuarios/2026-09-26.json": {} });
    expect(await fazerBackup("2026-12-25", SENHA)).toEqual({ usuarios: 1, apagados: 1 });
    expect(await diasComBackup()).toEqual(["2026-09-26", "2026-12-25"]);
    expect(JSON.stringify(m.get("backup/usuarios/2026-12-25.json"))).not.toContain("exemplo.com");
    expect(decifrarBackup(await lerBackup("2026-12-25"), SENHA)).toEqual(lista);
    expect(m.get("acesso/usuarios.json")).toEqual(lista);
  });
  it("lista vazia ou sem dono não gera backup nem apaga os antigos", async () => {
    const m = armar({ "acesso/usuarios.json": [], "backup/usuarios/2026-01-01.json": {} });
    await expect(fazerBackup("2026-12-25", SENHA)).rejects.toThrow(/NÃO criado/);
    expect([...m.keys()]).toHaveLength(2);
  });
});
