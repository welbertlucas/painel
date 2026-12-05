import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
// @ts-expect-error módulos JS do servidor
import * as acesso from "../../../server/acesso.js";
// @ts-expect-error módulos JS do servidor
import { criarTokenUsuario } from "../../../api/_auth.js";
// @ts-expect-error módulos JS do servidor
import usuarios from "../../../api/usuarios.js";
import { ListaOnline, ondeEsta } from "@/components/ColegasOnline";

const memoria = () => {
  const m = new Map<string, unknown>();
  return {
    m, async ler(c: string) { return (m.get(c) as unknown) ?? null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); },
    async gravarBytes(c: string, b: Buffer) { m.set(c, b); }, async lerBytes(c: string) { return (m.get(c) as Buffer) ?? null; },
  };
};
const res = () => {
  const r: any = { headers: {} as Record<string, string>, code: 200, body: undefined };
  r.setHeader = (k: string, v: string) => { r.headers[k] = v; };
  r.status = (c: number) => { r.code = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  r.end = () => r;
  return r;
};
const chama = async (req: any) => { const r = res(); await usuarios({ headers: {}, query: {}, ...req }, r); return r; };
const limpo = (h: string) => h.replace(/<!-- -->/g, "");
const ev = (id: string, em: number) => ({ em: new Date(em).toISOString(), usuarioId: id, nome: "x", email: "x", tela: "executiva", evento: "tela" });

describe("quem está online (servidor)", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => {
    process.env.DASHBOARD_PASSWORD = "senha-unica-de-teste";
    mem = memoria();
    definirArmazem(mem);
    acesso.limparCache();
  });
  afterEach(() => { delete process.env.DASHBOARD_PASSWORD; definirArmazem(null); acesso.limparCache(); });

  it("quem abriu ou trocou de tela nos últimos 15 minutos, mais recente primeiro, sem as telas", async () => {
    const dono = await acesso.criarDono({ nome: "Dono", email: "dono@exemplo.com", senha: "senha-do-dono-123" });
    const g = (await acesso.criarUsuario({ nome: "Gestora", email: "g@exemplo.com", papel: "unidades", unidades: ["Gama"] })).usuario;
    const m = (await acesso.criarUsuario({ nome: "Master", email: "m@exemplo.com", papel: "master", unidades: [] })).usuario;
    const agora = Date.parse("2026-12-04T15:00:00Z");
    mem.m.set("acesso/atividade-2026-12-04.json", [
      ev(g.id, agora - 20 * 60000), ev(g.id, agora - 3 * 60000), // a última conta
      ev(m.id, agora - 16 * 60000), // fora da janela
      ev(dono.id, agora - 30000),
      ev("apagado", agora - 60000), // acesso que não existe mais
    ]);
    const r = await acesso.quemEstaOnline(agora);
    expect(r).toEqual([
      { id: dono.id, nome: "Dono", papel: "dono", unidades: [], haMin: 0 },
      { id: g.id, nome: "Gestora", papel: "unidades", unidades: ["Gama"], haMin: 3 },
    ]);
  });

  it("logo depois da meia-noite também lê o dia anterior", async () => {
    const g = (await acesso.criarUsuario({ nome: "Gestora", email: "g@exemplo.com", papel: "unidades", unidades: ["Gama"] }, null)).usuario;
    const agora = Date.parse("2026-12-05T03:05:00Z"); // 00h05 em Brasília
    mem.m.set("acesso/atividade-2026-12-04.json", [ev(g.id, agora - 8 * 60000)]);
    expect((await acesso.quemEstaOnline(agora)).map((p: { nome: string }) => p.nome)).toEqual(["Gestora"]);
  });

  it("a rota só responde para o dono", async () => {
    const dono = await acesso.criarDono({ nome: "Dono", email: "dono@exemplo.com", senha: "senha-do-dono-123" });
    const m = await acesso.criarUsuario({ nome: "Master", email: "m@exemplo.com", papel: "master", unidades: [], gerenciaAcessos: true });
    await acesso.definirNovaSenha(m.usuario.id, m.senhaProvisoria, "senha-propria-de-teste-1");
    const doDono = await chama({ method: "GET", query: { online: "1" }, headers: { authorization: `Bearer ${criarTokenUsuario(dono.id).token}` } });
    expect(doDono.code).toBe(200);
    expect(doDono.body.janelaMin).toBe(15);
    const doMaster = await chama({ method: "GET", query: { online: "1" }, headers: { authorization: `Bearer ${criarTokenUsuario(m.usuario.id).token}` } });
    expect(doMaster.code).toBe(403);
  });
});

describe("lista da tela", () => {
  it("nome, onde está, há quanto tempo e quem é você", () => {
    const h = limpo(renderToString(<ListaOnline janelaMin={15} eu="Dono" pessoas={[
      { id: "1", nome: "Gestora Teste", papel: "unidades", unidades: ["Gama"], haMin: 3 },
      { id: "2", nome: "Dono", papel: "dono", unidades: [], haMin: 0 },
    ]} />));
    expect(h).toContain("Online agora · 2");
    expect(h).toContain("Gama · há 3 min");
    expect(h).toContain("Dono · agora");
    expect(h).toContain("Você");
    expect(h).toContain("Só você vê esta lista.");
  });

  it("sem ninguém e o que aparece embaixo do nome", () => {
    expect(limpo(renderToString(<ListaOnline janelaMin={15} pessoas={[]} />))).toContain("Ninguém abriu o Atlas nos últimos 15 minutos.");
    expect(ondeEsta({ papel: "unidades", unidades: ["A", "B"] })).toBe("2 unidades");
    expect(ondeEsta({ papel: "master", unidades: [] })).toBe("Master");
  });
});
