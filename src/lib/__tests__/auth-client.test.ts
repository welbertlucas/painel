import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { Login } from "@/components/Login";
import { authFetch, entrar, logout, precisaDeLogin, temSessao, vencimentoDaSessao } from "@/lib/auth";

const store: Record<string, string> = {};
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => { store[k] = v; },
  removeItem: (k: string) => { delete store[k]; },
});
vi.stubGlobal("window", { dispatchEvent: vi.fn() });
afterEach(() => { for (const k of Object.keys(store)) delete store[k]; });

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

describe("senha no navegador", () => {
  it("senha errada não abre sessão", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, 401)));
    expect(await entrar("x")).toEqual({ ok: false, erro: "Senha incorreta." });
    expect(temSessao()).toBe(false);
  });

  it("senha certa abre a sessão sem guardar nenhum token no navegador", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ expiraEm: 4102444800000 })));
    expect(await entrar("certa")).toEqual({ ok: true });
    const f = vi.fn().mockResolvedValue(json({}));
    vi.stubGlobal("fetch", f);
    await authFetch("https://x/api/indicadores");
    expect(f).toHaveBeenCalledWith("https://x/api/indicadores", { headers: {} });
    expect(temSessao()).toBe(true);
    expect(store).toEqual({ "atlas-vence": "4102444800000" });
  });

  it("quem já estava logado manda o token antigo uma vez; ele vira cookie e sai do navegador", async () => {
    store["wg-dashboard-token"] = "velho";
    const f = vi.fn().mockImplementation(async () => new Response("{}", { status: 200, headers: { "X-Atlas-Vence": "4102444800000" } }));
    vi.stubGlobal("fetch", f);
    await authFetch("https://x/api/indicadores");
    expect(f).toHaveBeenCalledWith("https://x/api/indicadores", { headers: { Authorization: "Bearer velho", "X-Atlas-Cookie": "1" } });
    expect(store).toEqual({ "atlas-vence": "4102444800000" });
    await authFetch("https://x/api/indicadores");
    expect(f).toHaveBeenLastCalledWith("https://x/api/indicadores", { headers: {} });
  });

  it("uma resposta atrasada não encurta a sessão, e depois de sair não reabre", async () => {
    store["atlas-vence"] = "2000";
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response("{}", { headers: { "X-Atlas-Vence": "1000" } })));
    await authFetch("https://x/api/indicadores");
    expect(vencimentoDaSessao()).toBe(2000);
    logout();
    await authFetch("https://x/api/indicadores");
    expect(temSessao()).toBe(false);
  });

  it("401 em dados encerra a sessão e pede o login de novo", async () => {
    store["atlas-vence"] = "4102444800000";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({}, 401)));
    await authFetch("https://x/api/indicadores");
    expect(temSessao()).toBe(false);
    expect(window.dispatchEvent).toHaveBeenCalled();
  });

  it("um 401 passageiro de login não derruba a sessão: repete uma vez e segue", async () => {
    store["atlas-vence"] = "4102444800000";
    const f = vi.fn()
      .mockResolvedValueOnce(json({ error: "login necessário" }, 401))
      .mockResolvedValueOnce(json({ ok: true }));
    vi.stubGlobal("fetch", f);
    const res = await authFetch("https://x/api/indicadores");
    expect(res.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    expect(temSessao()).toBe(true);
  });

  it("se o 401 de login continua na segunda vez, encerra a sessão e pede o login", async () => {
    store["atlas-vence"] = "4102444800000";
    const f = vi.fn().mockImplementation(async () => json({ error: "login necessário" }, 401));
    vi.stubGlobal("fetch", f);
    await authFetch("https://x/api/indicadores");
    expect(f).toHaveBeenCalledTimes(2);
    expect(temSessao()).toBe(false);
  });

  it("401 que não é de login (ex.: senha atual errada) não é repetido", async () => {
    store["atlas-vence"] = "4102444800000";
    const f = vi.fn().mockImplementation(async () => json({ error: "A senha atual não confere." }, 401));
    vi.stubGlobal("fetch", f);
    await authFetch("https://x/api/senha", { method: "POST" });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("só pede login quando a senha está ligada e o visitante não está logado", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ protegido: true, logado: false })));
    expect(await precisaDeLogin()).toBe(true);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ protegido: false, logado: true })));
    expect(await precisaDeLogin()).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("rede")));
    expect(await precisaDeLogin()).toBe(false);
  });

  it("a tela de login tem o campo de senha e o botão", () => {
    const html = renderToString(createElement(Login, { onEntrou: () => {} }));
    expect(html).toContain('type="password"');
    expect(html).toContain("Entrar");
  });
});

describe("sair", () => {
  it("apaga o cookie no servidor e volta para a tela de senha", async () => {
    const { sair } = await import("@/lib/auth");
    store["atlas-vence"] = "4102444800000";
    const f = vi.fn().mockImplementation(async () => json({ ok: true }));
    vi.stubGlobal("fetch", f);
    sair();
    expect(temSessao()).toBe(false);
    expect(window.dispatchEvent).toHaveBeenCalled();
    await vi.waitFor(() => expect(f).toHaveBeenCalledWith("/api/login", expect.objectContaining({ method: "POST", body: JSON.stringify({ acao: "sair" }) })));
  });

  it("sem rede ao sair: o cookie que sobrou não é usado, e só uma nova entrada libera", async () => {
    const { sair } = await import("@/lib/auth");
    store["atlas-vence"] = "4102444800000";
    const semRede = vi.fn().mockRejectedValue(new Error("rede"));
    vi.stubGlobal("fetch", semRede);
    sair();
    await vi.waitFor(() => expect(semRede).toHaveBeenCalledTimes(1));
    const f = vi.fn().mockImplementation(async () => json({ protegido: true, logado: false }));
    vi.stubGlobal("fetch", f);
    expect(await precisaDeLogin()).toBe(true);
    expect(f.mock.calls.map((c) => c[1]?.credentials ?? c[1]?.method)).toEqual(["POST", "omit"]); // tenta apagar de novo e pergunta sem o cookie
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => json({ expiraEm: 4102444800000 })));
    expect(await entrar("certa")).toEqual({ ok: true });
    expect(temSessao()).toBe(true);
  });
});
