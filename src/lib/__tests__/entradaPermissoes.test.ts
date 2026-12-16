import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulo do servidor sem tipos
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulo do servidor sem tipos
import * as acesso from "../../../server/acesso.js";
// @ts-expect-error módulo do servidor sem tipos
import login from "../../../api/login.js";

// Pessoas e senhas INVENTADAS.
const mem = new Map<string, unknown>();
const res = () => { const r: any = { code: 0, body: null, setHeader() {}, status(c: number) { r.code = c; return r; }, json(b: unknown) { r.body = b; return r; }, end() { return r; } }; return r; };
const chama = async (req: any) => { const r = res(); await login({ headers: {}, query: {}, socket: {}, ...req }, r); return r; };

beforeEach(() => {
  mem.clear();
  process.env.DASHBOARD_PASSWORD = "senha-unica-de-teste";
  acesso.limparCache();
  acesso.limparFreio();
  definirArmazem({ ler: async (k: string) => mem.get(k) ?? null, gravar: async (k: string, v: unknown) => { mem.set(k, v); }, apagar: async (k: string) => { mem.delete(k); }, listar: async (p: string) => [...mem.keys()].filter((k) => k.startsWith(p)) });
});
afterEach(() => { delete process.env.DASHBOARD_PASSWORD; definirArmazem(null); acesso.limparCache(); });

describe("entrada no Atlas", () => {
  it("quem digita a senha recebe as mesmas permissões de quem recarrega a página", async () => {
    await acesso.criarUsuario({ nome: "Dono", email: "dono@exemplo.com", papel: "master" });
    const { senhaProvisoria } = await acesso.criarUsuario({ nome: "Maria", email: "maria@exemplo.com", papel: "master" });
    const entrou = await chama({ method: "POST", body: { email: "maria@exemplo.com", senha: senhaProvisoria } });
    expect(entrou.code).toBe(200);
    const recarregou = await chama({ method: "GET", headers: { authorization: `Bearer ${entrou.body.token}` } });
    expect(entrou.body.usuario).toEqual(recarregou.body.usuario);
    expect(entrou.body.usuario).toMatchObject({ verEscalas: true, verDocumentos: true, verObras: true });
  });
});
