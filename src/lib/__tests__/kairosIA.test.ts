import { beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulo JS do servidor
import { arquivoDeUso, AVISO_PARCIAL, comoNaTela, consultar, LIMITE_POR_PESSOA, numerosConferem, perguntar } from "../../../server/kairosIA.js";
// @ts-expect-error módulo JS do servidor
import { definirArmazem } from "../../../server/armazem.js";

const unidade = (name: string, recebimento: number) => ({ name, recebimento, faturamento: recebimento, ativosFim: 1000, ativosIni: 1000, cancelados: 50 });
const fontes = { hoje: "2026-12-10", carregarMeses: async () => [{ month: "2026-11", units: [unidade("Gama", 200000.5), unidade("Ceilândia", 100000)] }] };
const dono = { id: "1", nome: "Fulano Secreto", papel: "dono", unidades: [] };
let guardado: Record<string, unknown> = {};

beforeEach(async () => {
  guardado = {};
  definirArmazem({ ler: async (c: string) => guardado[c] ?? null, gravar: async (c: string, d: unknown) => { guardado[c] = d; } });
});

// nomes reais da rede, lidos do cadastro (o teste não depende da grafia)
const nomes = async () => Object.values((await import(/* @vite-ignore */ "../../../server/units.js" as string)).UNIT_NAMES) as string[];
const clienteCom = (nomeFerramenta: string, args: unknown, resposta: string) => {
  const pedidos: any[] = [];
  return {
    pedidos,
    messages: {
      create: async (p: any) => {
        pedidos.push(structuredClone(p));
        return pedidos.length === 1
          ? { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: nomeFerramenta, input: args }] }
          : { stop_reason: "end_turn", content: [{ type: "text", text: resposta }] };
      },
    },
  };
};

describe("Kairós com IA", () => {
  it("escreve os números como na tela, sem arredondar", () => {
    expect(comoNaTela({ indicador: "recebimento", ranking: [{ valor: 200000.5, posicao: 1 }] })).toEqual({ indicador: "recebimento", ranking: [{ valor: "R$ 200.000,50", posicao: "1" }] });
    expect(comoNaTela({ churn: 5.1, ativosFim: 2463 })).toEqual({ churn: "5,1%", ativosFim: "2.463" });
  });

  it("descarta número que não veio das consultas", () => {
    const vistos = ['{"recebimento":"R$ 200.000,50"}'];
    expect(numerosConferem("Recebido em 11/2026: R$ 200.000,50.", vistos)).toBe(true);
    expect(numerosConferem("Recebido: R$ 200.000,00.", vistos)).toBe(false);
    expect(numerosConferem("Cerca de 200 mil.", vistos)).toBe(false);
    expect(numerosConferem("Subiu 12%.", vistos)).toBe(false);
  });

  it("quem vê só uma unidade não consulta outra pelo nome, e nas listas ela vem sem nome", async () => {
    const [a, b] = await nomes();
    const f = { hoje: "2026-12-10", carregarMeses: async () => [{ month: "2026-11", units: [unidade(a, 10), unidade(b, 20)] }] };
    const gestor = { id: "2", papel: "unidades", unidades: [a] };
    await expect(consultar("evolucao_unidade", { unidade: b }, gestor, f)).rejects.toThrow("outra unidade");
    await expect(consultar("indicadores_unidades", { unidades: [b] }, gestor, f)).rejects.toThrow("outra unidade");
    for (const nome of ["indicadores_unidades", "ranking_unidades"]) {
      const r = JSON.stringify(await consultar(nome, {}, gestor, f));
      expect(r).not.toContain(b);
      expect(r).toContain("Unidade ");
    }
    expect((await consultar("visao_geral_rede", {}, gestor, f)).rede.recebimento).toBe(30);
    await expect(consultar("cadastro_unidades", {}, dono, f)).rejects.toThrow();
  });

  it("responde com o número da consulta, sem mandar o nome de quem perguntou", async () => {
    const cliente = clienteCom("visao_geral_rede", {}, "A rede recebeu R$ 300.000,50 em 11/2026.");
    const r = await perguntar({ pergunta: "quanto recebemos?", sessao: dono, hoje: "2026-12-10", fontes, cliente });
    expect(r.texto).toContain("R$ 300.000,50");
    expect(JSON.stringify(cliente.pedidos)).not.toContain("Fulano");
    expect(cliente.pedidos[0].model).toBe("claude-haiku-5-5");
  });

  it("avisa quando compara mês em andamento com o mês inteiro, e só nesse caso", async () => {
    const f = { hoje: "2026-12-10", carregarMeses: async () => [{ month: "2026-11", units: [unidade("Gama", 200000)] }, { month: "2026-12", units: [unidade("Gama", 150000)] }] };
    const perguntarCom = (mes: string, resposta: string) => perguntar({ pergunta: "como foi?", sessao: dono, hoje: "2026-12-10", fontes: f, cliente: clienteCom("visao_geral_rede", { mes }, resposta) });
    const comparou = await perguntarCom("2026-12", "Dezembro (parcial): R$ 150.000,00, -25% contra novembro.");
    expect(comparou.texto).toContain(AVISO_PARCIAL);
    expect((await perguntarCom("2026-12", "Dezembro (parcial): R$ 150.000,00.")).texto).not.toContain(AVISO_PARCIAL);
    expect((await perguntarCom("2026-11", "Novembro: R$ 200.000,00.")).texto).not.toContain(AVISO_PARCIAL);
  });

  it("número inventado vira falha; pergunta de uso vai para a ajuda", async () => {
    const inventou = clienteCom("visao_geral_rede", {}, "Foi R$ 999,99.");
    expect(await perguntar({ pergunta: "quanto?", sessao: dono, hoje: "2026-12-10", fontes, cliente: inventou })).toEqual({ falhou: true });
    const ajuda = { messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: "AJUDA" }] }) } };
    expect(await perguntar({ pergunta: "como troco a senha?", sessao: dono, hoje: "2026-12-10", fontes, cliente: ajuda })).toEqual({ ajuda: true });
  });

  it("para no limite diário da pessoa sem chamar a IA", async () => {
    guardado[arquivoDeUso("2026-12-10")] = { "1": LIMITE_POR_PESSOA };
    const cliente = clienteCom("visao_geral_rede", {}, "x");
    expect(await perguntar({ pergunta: "quanto?", sessao: dono, hoje: "2026-12-10", fontes, cliente })).toEqual({ limite: true });
    expect(cliente.pedidos).toHaveLength(0);
  });
});
