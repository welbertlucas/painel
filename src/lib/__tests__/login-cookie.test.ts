import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import * as acesso from "../../../server/acesso.js";
// @ts-expect-error módulos JS do servidor
import { COOKIE, criarTokenUsuario, exigirLogin, sessaoDaRequisicao } from "../../../api/_auth.js";
// @ts-expect-error módulos JS do servidor
import login from "../../../api/login.js";

const SENHA = "uma senha comprida 1";
const h = 3600 * 1000;
const res = () => {
  const r = { headers: {} as Record<string, string>, code: 0, body: {} as Record<string, unknown>, setHeader(k: string, v: string) { r.headers[k] = v; }, status(c: number) { r.code = c; return r; }, json(b: Record<string, unknown>) { r.body = b; return r; }, end() { return r; } };
  return r;
};
const antes = { ...process.env };
let dono: { id: string };
beforeEach(async () => {
  const m = new Map<string, unknown>();
  definirArmazem({ ler: async (c: string) => m.get(c) ?? null, gravar: async (c: string, d: unknown) => { m.set(c, d); }, listar: async (p: string) => [...m.keys()].filter((c) => c.startsWith(p)), apagar: async (c: string) => { m.delete(c); } });
  process.env.DASHBOARD_PASSWORD = "senha-unica-de-teste";
  dono = await acesso.criarDono({ nome: "Dono", email: "dono@exemplo.com", senha: SENHA });
});
afterEach(() => { definirArmazem(null); process.env = { ...antes }; });

const doAtlas = { "sec-fetch-site": "same-origin" };
const comCookie = (token: string, extra: Record<string, string> = doAtlas, method = "GET") => ({ method, headers: { cookie: `outro=1; ${COOKIE}=${token}`, ...extra } });

describe("login em cookie", () => {
  it("entra: o token vai só no cookie protegido, nunca no corpo", async () => {
    const r = res();
    await login({ method: "POST", headers: {}, body: { email: "dono@exemplo.com", senha: SENHA, cookie: true } }, r);
    expect(r.code).toBe(200);
    expect(r.body).not.toHaveProperty("token");
    expect(r.body.expiraEm).toBeGreaterThan(Date.now());
    const c = r.headers["Set-Cookie"];
    for (const a of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) expect(c).toContain(a);
    expect(c).not.toContain("Domain");
    expect(await exigirLogin(comCookie(c.split(";")[0].split("=").slice(1).join("=")), res())).toMatchObject({ papel: "dono" });
  });

  it("o cookie não vale em pedido feito por outro site, nem por um vizinho do mesmo domínio", async () => {
    const { token } = criarTokenUsuario(dono.id);
    for (const site of ["cross-site", "same-site", "none"]) expect(await sessaoDaRequisicao(comCookie(token, { "sec-fetch-site": site }))).toBeNull();
    // navegador antigo, sem Sec-Fetch-Site: vale a origem
    const host = "atlas.exemplo.com";
    expect(await sessaoDaRequisicao(comCookie(token, { host, origin: `https://${host}` }, "POST"))).toBeTruthy();
    expect(await sessaoDaRequisicao(comCookie(token, { host, origin: "https://vizinho.exemplo.com" }, "POST"))).toBeNull();
    expect(await sessaoDaRequisicao(comCookie(token, { host }, "POST"))).toBeNull();
    expect(await sessaoDaRequisicao(comCookie(token, { host }))).toBeTruthy();
  });

  it("renova pelo cookie sem mostrar o token à página", async () => {
    const t0 = Date.now(), { token } = criarTokenUsuario(dono.id, t0, { papel: "dono" });
    const cedo = res(), tarde = res();
    await sessaoDaRequisicao(comCookie(token), cedo, t0 + 60_000);
    expect(cedo.headers["Set-Cookie"]).toBeUndefined();
    expect(Number(cedo.headers["X-Atlas-Vence"])).toBe(t0 + 12 * h);
    await sessaoDaRequisicao(comCookie(token), tarde, t0 + h);
    expect(tarde.headers["Set-Cookie"]).toContain("Max-Age=43200");
    expect(Number(tarde.headers["X-Atlas-Vence"])).toBe(t0 + 13 * h);
    expect(tarde.headers["X-Atlas-Token"]).toBeUndefined();
  });

  it("transição: o token antigo vira cookie só na página nova; a aba antiga segue como era", async () => {
    const { token } = criarTokenUsuario(dono.id);
    const nova = res(), antiga = res();
    expect(await sessaoDaRequisicao({ headers: { authorization: `Bearer ${token}`, "x-atlas-cookie": "1" } }, nova)).toBeTruthy();
    expect(nova.headers["Set-Cookie"]).toContain(token);
    expect(await sessaoDaRequisicao({ headers: { authorization: `Bearer ${token}` } }, antiga)).toBeTruthy();
    expect(antiga.headers["Set-Cookie"]).toBeUndefined();
  });

  it("sair apaga o cookie mesmo com o armazém fora do ar, e nenhum outro site é liberado", async () => {
    definirArmazem({ ler: async () => { throw new Error("fora"); }, gravar: async () => {}, listar: async () => [], apagar: async () => {} });
    const r = res();
    await login({ method: "POST", headers: { origin: "https://welbertlucas.github.io" }, body: { acao: "sair" } }, r);
    expect(r.code).toBe(200);
    expect(r.headers["Set-Cookie"]).toMatch(/^__Host-atlas-sessao=; .*Max-Age=0$/);
    expect(r.headers["Access-Control-Allow-Origin"]).toBeUndefined();
  });
});
