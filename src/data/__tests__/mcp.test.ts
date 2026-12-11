import { describe, expect, it } from "vitest";
// @ts-expect-error módulo JS do servidor
import { atenderMcp, totalDaRede, chaveConfere, bairroDoEndereco } from "../../../server/mcp.js";
// @ts-expect-error módulo JS do servidor
import { ENDERECOS_UNIDADES } from "../../../server/units.js";

// Dados INVENTADOS. Nomes de unidades são os reais da rede (públicos); valores, não.
const meses = [
  {
    month: "2026-10",
    generatedAt: "2026-11-01T06:00:00Z",
    units: [
      { name: "Gama", faturamento: 100, vendasManuais: 50, vendasRecorrentes: 100, vendasOnlineContratos: 10, recebimento: 120, ativosIni: 1000, ativosFim: 1010, cancelados: 30, pagantes: 900, inadimplentes: 90, inadimplenciaPerc: 10, consultores: [["Pessoa Inventada", 3]], bairros: [["Bairro Inventado", 1]] },
      { name: "Asa Norte", faturamento: 300, recebimento: 280, ativosIni: 2000, ativosFim: 1990, cancelados: 50, pagantes: 1800, inadimplentes: 90, npsRespostas: 10, npsPromotores: 7, npsDetratores: 1 },
      { name: "LUZIANA", faturamento: 999 },
    ],
  },
  { month: "2026-11", generatedAt: "2026-11-20T06:00:00Z", units: [{ name: "Gama", faturamento: 110, recebimento: 130, ativosIni: 1010, ativosFim: 1030, cancelados: 20 }] },
];

type Saida = { status?: number; body?: any; headers: Record<string, string> };
async function chamar(body: unknown, { auth = "Bearer segredo", method = "POST", query = {}, chave = "segredo" }: { auth?: string; method?: string; query?: Record<string, string>; chave?: string } = {}): Promise<Saida> {
  const out: Saida = { headers: {} };
  type Res = { setHeader(k: string, v: string): void; status(c: number): Res; json(b: unknown): Res; send(b: string): Res; end(): Res };
  const res: Res = {
    setHeader(k: string, v: string) { out.headers[k] = v; },
    status(c: number) { out.status = c; return res; },
    json(b: unknown) { out.body = b; return res; },
    send(b: string) { out.body = JSON.parse(b); return res; },
    end() { return res; },
  };
  const fontes = { chave, hoje: "2026-11-20", carregarMeses: async () => meses, carregarPremissas: async () => ({ unidades: { Gama: { abertura: "2019-05", modelo: "low", m2: 1200, aluguel: 12345 } } }), carregarFichas: async () => ({ Gama: { aluguel: 45678.9, contratoAte: "2031-03-31", obs: "Observação inventada" } }) };
  await atenderMcp({ method, headers: auth ? { authorization: auth } : {}, body, query }, res, fontes);
  return out;
}
const rpc = (method: string, params?: unknown) => ({ jsonrpc: "2.0", id: 1, method, params });
const ferramenta = async (name: string, args: unknown = {}) => (await chamar(rpc("tools/call", { name, arguments: args }))).body.result;

describe("MCP do Atlas: acesso", () => {
  it("sem a variável da chave fica desligado; chave errada ou ausente é 401", async () => {
    expect((await chamar(rpc("ping"), { chave: "" })).status).toBe(503);
    expect((await chamar(rpc("ping"), { auth: "Bearer errada" })).status).toBe(401);
    expect((await chamar(rpc("ping"), { auth: "" })).status).toBe(401);
    expect((await chamar(rpc("ping"), { auth: "", query: { chave: "segredo" } })).status).toBe(200);
    expect(chaveConfere("a", "")).toBe(false);
  });
  it("só POST; notificação recebe 202 sem corpo", async () => {
    expect((await chamar(undefined, { method: "GET" })).status).toBe(405);
    expect((await chamar({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
  });
});

describe("MCP do Atlas: protocolo", () => {
  it("initialize devolve a versão pedida quando conhecida e só a capacidade de ferramentas", async () => {
    const r = (await chamar(rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }))).body.result;
    expect(r.protocolVersion).toBe("2025-06-18");
    expect(Object.keys(r.capabilities)).toEqual(["tools"]);
  });
  it("todas as ferramentas são só de leitura", async () => {
    const { tools } = (await chamar(rpc("tools/list"))).body.result;
    expect(tools.length).toBeGreaterThan(0);
    for (const t of tools) expect(t.annotations.readOnlyHint).toBe(true);
  });
  it("método desconhecido é erro JSON-RPC", async () => {
    expect((await chamar(rpc("tools/apagar"))).body.error.code).toBe(-32601);
  });
});

describe("MCP do Atlas: dados", () => {
  it("faturamento segue o painel: total de vendas quando existe, senão os títulos", async () => {
    const r = await ferramenta("indicadores_unidades", { mes: "2026-10", indicadores: ["faturamento", "faturamentoTitulos", "churn", "nps"] });
    const gama = r.structuredContent.unidades.find((u: { unidade: string }) => u.unidade === "Gama");
    const asa = r.structuredContent.unidades.find((u: { unidade: string }) => u.unidade === "Asa Norte");
    expect(gama.faturamento).toBe(160);
    expect(gama.faturamentoTitulos).toBe(100);
    expect(gama.churn).toBe(3);
    expect(asa.faturamento).toBe(300);
    expect(asa.nps).toBe(60);
  });
  it("não sai nome de colaborador, bairro dos alunos, fim de contrato, observação da ficha nem unidade fora da rede", async () => {
    const tudo = JSON.stringify(await ferramenta("indicadores_unidades", { mes: "2026-10" })) + JSON.stringify(await ferramenta("cadastro_unidades"));
    expect(tudo).not.toContain("Pessoa Inventada");
    expect(tudo).not.toContain("Bairro Inventado");
    expect(tudo).not.toContain("12345"); // aluguel pedido dos Estudos de ponto não é o aluguel da unidade
    expect(tudo).not.toContain("2031-03-31");
    expect(tudo).not.toContain("Observação inventada");
    expect(tudo).not.toContain("LUZIANA");
  });
  it("rede: taxas refeitas das somas, não média de percentuais", () => {
    const t = totalDaRede(meses[0].units);
    expect(t.unidades).toBe(2);
    expect(t.inadimplenciaPerc).toBe(6.67); // 180 ÷ 2700
    expect(t.churn).toBe(2.7); // 80 ÷ 3000
    expect(t.faturamento).toBe(460); // 160 (vendas da Gama) + 300 (títulos da Asa Norte)
  });
  it("ranking, evolução e cadastro", async () => {
    const rk = (await ferramenta("ranking_unidades", { mes: "2026-10", indicador: "recebimento" })).structuredContent;
    expect(rk.ranking.map((x: { unidade: string }) => x.unidade)).toEqual(["Asa Norte", "Gama"]);
    const ev = (await ferramenta("evolucao_unidade", { unidade: "Gama", indicadores: ["ativosFim"] })).structuredContent;
    expect(ev.serie).toEqual([{ mes: "2026-10", ativosFim: 1010 }, { mes: "2026-11", ativosFim: 1030 }]);
    const cad = (await ferramenta("cadastro_unidades")).structuredContent.unidades;
    expect(cad.find((u: { unidade: string }) => u.unidade === "Gama")).toMatchObject({ abertura: "2019-05", modelo: "low", m2: 1200, bairro: "Gama", aluguelMensal: 45678.9 });
    expect(cad.find((u: { unidade: string }) => u.unidade === "Asa Norte")).toMatchObject({ bairro: "Asa Norte", aluguelMensal: null });
  });
  it("bairro sai do endereço comercial de todas as unidades", () => {
    expect(bairroDoEndereco("Av. Comercial, 1521 (prédio X) - São Sebastião, Brasília - DF, 71691-082")).toBe("São Sebastião");
    expect(bairroDoEndereco("Praça Jorge Freire, 170 - Costa Azul, Salvador - BA, 41760-070")).toBe("Costa Azul");
    expect(bairroDoEndereco("R. G, 10 - 11/12 - St. Leste, Planaltina - GO, 73752-105")).toBe("St. Leste");
    expect(bairroDoEndereco("sem formato")).toBeNull();
    for (const e of Object.values(ENDERECOS_UNIDADES)) expect(bairroDoEndereco(e)).toBeTruthy();
  });
  it("mês que não existe e unidade desconhecida voltam como erro da ferramenta", async () => {
    expect((await ferramenta("visao_geral_rede", { mes: "2020-01" })).isError).toBe(true);
    expect((await ferramenta("evolucao_unidade", { unidade: "Inventada" })).isError).toBe(true);
  });
});
