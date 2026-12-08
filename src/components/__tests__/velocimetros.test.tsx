import { afterEach, describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { HalfMoon, arcAngle, arcPath } from "@/components/HalfMoon";
import { KpiGaugeCard } from "@/components/executiva/KpiGaugeCard";
import { absoluteGauge, rateGauge } from "@/data/kpiGauge";
import { DonutList, shares } from "@/components/DonutList";
import { ExecutivaTab } from "@/components/tabs/ExecutivaTab";
import { dashboardData } from "@/data/dashboardData";
import { INDICATOR_BY_KEY, gaugeMax, toneZones } from "@/data/unitIndicators";
import { month, unit } from "@/data/__tests__/helpers";
import { monthKey } from "@/data/periods";

afterEach(() => { dashboardData.length = 0; });

describe("HalfMoon (geometria)", () => {
  it("mapeia a fração para 0–180° e limita às pontas", () => {
    expect(arcAngle(0)).toBe(0);
    expect(arcAngle(0.5)).toBe(90);
    expect(arcAngle(1)).toBe(180);
    expect(arcAngle(-1)).toBe(0);
    expect(arcAngle(7)).toBe(180);
    expect(arcAngle(NaN)).toBe(0);
  });

  it("arco do topo vai do ponto esquerdo ao direito, passando por cima", () => {
    expect(arcPath(0, 180, 80)).toMatch(/^M 20\.00 100\.00 A 80 80 0 0 1 180\.00 100\.00$/);
  });

  it("desenha trilho, arco e marca (sem ponteiro); sem preenchimento não há arco colorido", () => {
    const html = renderToString(<HalfMoon fill={0.4} marker={0.8} color="green" label="Churn: 3%">3%</HalfMoon>);
    expect((html.match(/<path/g) ?? []).length).toBe(2);
    expect((html.match(/<line/g) ?? []).length).toBe(1);
    expect(html).not.toContain("<circle");
    expect(html).toContain('aria-label="Churn: 3%"');
    expect((renderToString(<HalfMoon fill={0} color="green" label="x" />).match(/<path/g) ?? []).length).toBe(1);
  });
});

describe("modelo dos indicadores em meia-lua", () => {
  it("valor absoluto: arco = realizado ÷ mês anterior; a marca do mês anterior fica em 80%", () => {
    const g = absoluteGauge(100, 100, false);
    expect(g.marker).toBeCloseTo(0.8);
    expect(g.fill).toBeCloseTo(0.8);
    expect(g.tone).toBe("good");
    expect(absoluteGauge(97, 100, false).tone).toBe("warn");
    expect(absoluteGauge(90, 100, false).tone).toBe("bad");
    expect(absoluteGauge(500, 100, false).fill).toBe(1);
  });

  it("mês em andamento: sem cor de bom/ruim; sem mês anterior: arco vazio", () => {
    expect(absoluteGauge(30, 100, true).tone).toBe("neutral");
    expect(absoluteGauge(30, 100, true).fill).toBeCloseTo(0.24);
    expect(absoluteGauge(30, undefined, false)).toEqual({ fill: 0, marker: null, tone: "neutral" });
  });

  it("taxas: cor pela faixa de leitura existente e marca do mês anterior", () => {
    const churn = INDICATOR_BY_KEY.churn;
    const g = rateGauge(churn, 3, 4.5);
    expect(g.tone).toBe(churn.tone!(3));
    expect(g.tone).toBe("good");
    expect(g.fill).toBeCloseTo(3 / 12);
    expect(g.marker).toBeCloseTo(4.5 / 12);
    expect(rateGauge(INDICATOR_BY_KEY.renovacoes, 44, undefined)).toMatchObject({ tone: "warn", marker: null });
  });
});

describe("faixas dos velocímetros = regras de cor existentes", () => {
  const tones = (key: string, v: number) => INDICATOR_BY_KEY[key].tone!(v);
  const zoneTone = (key: string, v: number) => toneZones(INDICATOR_BY_KEY[key], gaugeMax(INDICATOR_BY_KEY[key], v))!.find((z) => v >= z.from && v < z.to)!.tone;

  it("churn e inadimplência (menor é melhor) e renovação e conversão (maior é melhor) coincidem com `tone`", () => {
    for (const [key, values] of [["churn", [1, 4.9, 6.5, 7.9, 8.5, 11]], ["inadimplenciaPerc", [2, 6, 9, 14]], ["renovacoes", [10, 39, 45, 59, 70, 95]], ["icv", [10, 30, 45, 55, 70, 90]]] as const) {
      for (const v of values) expect(zoneTone(key, v), `${key} ${v}`).toBe(tones(key, v));
    }
  });

  it("indicadores sem faixas não têm velocímetro; escala se amplia se o valor passar do limite", () => {
    expect(toneZones(INDICATOR_BY_KEY.faturamento, 10)).toBeNull();
    expect(gaugeMax(INDICATOR_BY_KEY.churn, 4)).toBe(12);
    expect(gaugeMax(INDICATOR_BY_KEY.churn, 20)).toBe(22);
    expect(gaugeMax(INDICATOR_BY_KEY.renovacoes, 50)).toBe(100);
  });
});

describe("Visão Executiva em meias-luas", () => {
  const props = { metas: [] };

  it("cartão: número dentro do arco, chips de comparação e parcial só no texto de leitor de tela", () => {
    const html = renderToString(<KpiGaugeCard title="Churn" value="3,0%" fill={0.25} marker={0.4} tone="good" partial
      details={[{ text: "-1,5 p.p. vs. set. de 2026", tone: "good", direction: "down" }]} />);
    for (const s of ["Churn", "3,0%", "mês em andamento", "-1,5 p.p. vs. set. de 2026"]) expect(html).toContain(s);
    expect(html).not.toContain("<line x1=\"100\""); // sem ponteiro central
  });

  it("mês fechado: oito indicadores, comparação com o mês anterior e sem 'Em andamento'", () => {
    const ant = month("2026-08", [unit("A"), unit("B")]);
    const m = month("2026-09", [unit("A"), unit("B")]);
    dashboardData.push(ant, m);
    const html = renderToString(<ExecutivaTab month={m} prev={ant} {...props} />).replace(/<!-- -->/g, "");
    for (const s of ["Faturamento", "Pagamentos dos clientes", "Vendas Online", "Churn", "Inadimplência", "Renovação", "Conversão", "Metas da rede", "A marca no arco é o mês anterior"]) expect(html).toContain(s);
    expect(html).not.toContain("Em andamento");
    expect(html).not.toContain("Saúde da carteira");
  });

  it("Overview: a conversão mostra quantas oportunidades foram cadastradas", () => {
    const ant = month("2026-08", [unit("A")]);
    const m = { ...month("2026-09", [unit("A")]), total: unit("TOTAL", { oportunidades: 2345, conversoes: 500, icvEvo: true, icv: 21.3 }) };
    dashboardData.push(ant, m);
    expect(renderToString(<ExecutivaTab month={m} prev={ant} {...props} />).replace(/<!-- -->/g, "")).toContain("2.345 oportunidades cadastradas");
  });

  it("mês em andamento: taxa compara com o mês anterior; valor absoluto mostra quanto do mês anterior já foi alcançado", () => {
    const cur = monthKey(new Date());
    const ant = month("2000-01", [unit("A", { faturamento: 1000000, churn: 4 })]);
    const m = month(cur, [unit("A", { faturamento: 250000, churn: 3 })]);
    dashboardData.push(ant, m);
    const html = renderToString(<ExecutivaTab month={m} prev={ant} {...props} />).replace(/<!-- -->/g, "");
    expect(html).not.toContain(">Em andamento<"); // o aviso visível é um só, no topo da tela
    expect(html).toContain("0,0 p.p. vs. jan. de 2000"); // taxa parcial comparada com o mês anterior (o total do helper não varia)
    expect(html).toMatch(/25% de R\$\s?1,00 mi de jan\. de 2000/); // faturamento parcial
  });

  it("perfil de uma unidade: só a unidade, com as metas dela e sem nada da rede", () => {
    const ant = month("2026-08", [unit("A", { faturamento: 100000 })]);
    const m = month("2026-09", [unit("A", { faturamento: 120000 })]);
    const metas = [
      { month: "2026-09", unit: "TOTAL", key: "faturamento", bronze: 5000000 },
      { month: "2026-09", unit: "A", key: "faturamento", bronze: 110000 },
    ];
    const html = renderToString(<ExecutivaTab month={m} prev={ant} {...props} metas={metas as never} serie={[ant, m]} unidades={["A"]} />).replace(/<!-- -->/g, "");
    for (const s of ["Metas da unidade", "Números de A", "1 de 1 meta atingida"]) expect(html).toContain(s);
    for (const s of ["da rede", "Maiores faturamentos", "diretoria"]) expect(html).not.toContain(s);
  });

  it("perfil com várias unidades: soma das unidades e das metas delas, ignorando a meta da rede", () => {
    const m = month("2026-09", [unit("A", { faturamento: 100000 }), unit("B", { faturamento: 100000 })]);
    const metas = [
      { month: "2026-09", unit: "TOTAL", key: "faturamento", bronze: 5000000 },
      { month: "2026-09", unit: "A", key: "faturamento", bronze: 90000 },
      { month: "2026-09", unit: "B", key: "faturamento", bronze: 90000 },
    ];
    const html = renderToString(<ExecutivaTab month={m} {...props} metas={metas as never} serie={[m]} unidades={["A", "B"]} />).replace(/<!-- -->/g, "");
    for (const s of ["Metas das suas unidades", "Soma das suas 2 unidades", "1 de 1 meta atingida"]) expect(html).toContain(s);
    expect(html).not.toContain("da rede");
  });
});

describe("DonutList", () => {
  const items = [
    { label: "A", value: 50, color: "red", valueText: "R$ 50" },
    { label: "B", value: 30, color: "blue", valueText: "R$ 30" },
    { label: "C", value: 20, color: "gray", valueText: "R$ 20" },
    { label: "D", value: 0, color: "black", valueText: "R$ 0" },
  ];

  it("participações somam 100% e itens zerados ficam em 0", () => {
    const s = shares(items);
    expect(s).toEqual([50, 30, 20, 0]);
    expect(s.reduce((a, b) => a + b, 0)).toBe(100);
    expect(shares([{ value: 0 }, { value: -3 }])).toEqual([0, 0]);
  });

  it("desenha uma fatia por item com valor e lista todos, inclusive o zerado", () => {
    const html = renderToString(<DonutList title="Teste" items={items} center={{ value: "R$ 100", caption: "total" }} />).replace(/<!-- -->/g, "");
    expect((html.match(/stroke-dasharray/g) ?? []).length).toBe(3);
    for (const s of ["Teste", "R$ 100", ">A<", ">D<", "50%", "0%"]) expect(html).toContain(s);
  });

  it("estado vazio orienta e não desenha a rosca", () => {
    const html = renderToString(<DonutList title="Vazio" items={items.map((i) => ({ ...i, value: 0 }))} center={{ value: "0", caption: "x" }} empty="Nada lançado." />);
    expect(html).toContain("Nada lançado.");
    expect(html).not.toContain("stroke-dasharray");
  });
});

import { KpiTile, variation, type KpiContext } from "@/components/kpi/KpiGrid";
import { comercialSpecs, complementarSpec, conversaoSpec, faturamentoSpec, financeiroSpecs, retencaoSpecs, vendasOnlineSpec } from "@/components/kpi/tabSpecs";
import { MetasKpiCard } from "@/components/executiva/MetasKpiCard";
import { viewFor } from "@/data/kpiView";

describe("indicadores em meia-lua nas demais abas", () => {
  const A = month("2026-08", [unit("A", { faturamento: 1000, novosContratos: 100, vendasContratos: 100, diarias: 0, notaGoogle: 0 }), unit("B", { faturamento: 500, novosContratos: 50, vendasContratos: 50 })]);
  const B = month("2026-09", [unit("A", { faturamento: 1100, novosContratos: 80, vendasContratos: 80, vendasManuais: 1000, vendasRecorrentes: 9000, vendasOnlineContratos: 100, diarias: 50, notaGoogle: 4.5 }), unit("B", { faturamento: 400, novosContratos: 50, vendasContratos: 50 })]);
  const ctx = (partial = false): KpiContext => ({ cur: B, prev: A, partial });
  const html = (spec: (typeof comercialSpecs)[number], c = ctx()) => renderToString(<KpiTile ctx={c} spec={spec} />).replace(/<!-- -->/g, "");
  const find = (specs: typeof comercialSpecs, t: string) => specs.find((s) => s.title === t)!;

  it("variação: sem tom quando a direção é neutra; ignora base zero ou negativa em %", () => {
    expect(variation(110, 100, "pct", null, "ago.")!.tone).toBe("neutral");
    expect(variation(110, 100, "pct", true, "ago.")!.tone).toBe("good");
    expect(variation(110, 100, "pct", false, "ago.")!.tone).toBe("bad");
    expect(variation(1, 0, "pct", true, "x")).toBeUndefined();
    expect(variation(1, -5, "pct", true, "x")).toBeUndefined();
  });

  it("conversão de cadastros mostra quantas oportunidades foram cadastradas", () => {
    const comOport = { ...B, total: unit("TOTAL", { oportunidades: 1234, conversoes: 310, icvEvo: true, icv: 25.1 }) };
    expect(html(conversaoSpec, { cur: comOport, prev: A, partial: false })).toContain("1.234 oportunidades cadastradas");
    expect(html(conversaoSpec)).not.toContain("oportunidades cadastradas");
  });

  it("cada número principal tem uma casa só: faturamento, vendas online e conversão no Overview, não nas abas", () => {
    for (const t of ["Faturamento", "Vendas Online", "Conversão de cadastros", "Pagamentos dos clientes", "Inadimplência"]) {
      expect(comercialSpecs.some((s) => s.title === t)).toBe(false);
      expect(financeiroSpecs.some((s) => s.title === t)).toBe(false);
    }
    expect(comercialSpecs.map((s) => s.title)).toEqual(["Contratos Vendidos", "Saldo de contratos"]);
    expect(html(vendasOnlineSpec)).toContain("% do faturamento");
    const h = html(faturamentoSpec);
    expect(h.replace(/\u00a0/g, " ")).toMatch(/R\$ 1\.500/); // o número do cartão é o faturamento do mês (mergeEvo já o troca pelo Total de Vendas)
    expect(h).not.toContain("Recepção"); // o texto das parcelas saiu do cartão
    expect(h).not.toContain("Cartão recorrente");
  });

  it("contratos vendidos somam as unidades e comparam com o mês anterior citando o mês", () => {
    const h = html(find(comercialSpecs, "Contratos Vendidos"));
    expect(h).toContain("130"); // 80 + 50
    expect(h).toContain("-13,3% vs. ago. de 2026");
  });

  it("contratos vendidos, em mês em andamento, não escreve o texto de % do mês anterior (mas a projeção continua)", () => {
    const h = html(find(comercialSpecs, "Contratos Vendidos"), ctx(true));
    expect(h).not.toMatch(/\d+% de .+ de ago\. de 2026/);
    expect(h).toContain("Projeção do mês");
  });

  it("mês em andamento: fluxo mostra % do mês anterior; taxa/nível compara direto; ambos marcados", () => {
    const f = html(faturamentoSpec, ctx(true));
    expect(f).toContain("mês em andamento");
    expect(f).toMatch(/\d+% de .+ de ago\. de 2026/); // quanto do mês anterior já foi alcançado
    const t = html(find(retencaoSpecs(false), "Churn"), ctx(true));
    expect(t).toContain("p.p. vs. ago. de 2026");
  });

  it("receita complementar: sem dado vira '—'; com dado é neutra (sem verde/vermelho)", () => {
    const diarias = complementarSpec("Diárias", (v) => v.total.diarias);
    const sem = html(diarias, { cur: A, prev: undefined, partial: false });
    expect(sem).toContain("—");
    expect(sem).toContain("Sem dado neste mês");
    const com = html(diarias, { cur: B, prev: B, partial: false });
    expect(com).not.toContain("bg-success/10");
    expect(com).not.toContain("bg-destructive/10");
  });

  it("Reclame Aqui só entra para a rede; unidade selecionada usa a unidade", () => {
    expect(retencaoSpecs(true).map((s) => s.title)).toContain("Nota Reclame Aqui");
    expect(retencaoSpecs(false).map((s) => s.title)).not.toContain("Nota Reclame Aqui");
    dashboardData.push(A, B);
    const v = viewFor("2026-09", "A")!;
    expect(v.total.name).toBe("A");
    expect(viewFor("2026-09", "Z")).toBeUndefined();
    expect(viewFor("2026-09", null)).toBe(B);
  });

  it("card de metas da rede: progresso no arco, metas atingidas e estado vazio", () => {
    const h = renderToString(<MetasKpiCard goals={[{ tier: "abaixo", pct: 33.7, done: false, single: true }]} partial onOpen={() => {}} />).replace(/<!-- -->/g, "");
    for (const s of ["Metas da rede", "33%", "0 de 1 meta atingida", "mês em andamento", "Ver metas"]) expect(h).toContain(s);
    const ok = renderToString(<MetasKpiCard goals={[{ tier: "ouro", pct: 100, done: true, single: true }]} partial={false} onOpen={() => {}} />);
    expect(ok).toContain("100%");
    expect(renderToString(<MetasKpiCard goals={[]} partial onOpen={() => {}} />)).toContain("Sem metas da rede");
    const vazio = renderToString(<MetasKpiCard goals={[]} partial onOpen={() => {}} escopo="da unidade" />);
    expect(vazio).toContain("O gestor da unidade pode enviar a meta para a World Gym Brasil realizar o cadastro.");
    expect(vazio).not.toContain("planilha");
  });
});
