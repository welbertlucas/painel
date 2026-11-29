import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { AlertasVigentesLista, tiposDeAlerta } from "@/components/AlertasVigentes";
import { PlanoAcaoTab } from "@/components/tabs/PlanoAcaoTab";
import type { AlertaVigente, ResultadoVigente } from "@/data/alertasVigentes";

// Alertas INVENTADOS (unidades genéricas), no formato do mês em andamento.
const al = (id: string, unit: string, title: string, severity: AlertaVigente["severity"], tipo: AlertaVigente["tipo"] = "pendencia") =>
  ({ id, unit, kind: `k-${id}`, tipo, severity, month: "2026-11", title, fact: `fato ${id}`, action: `ação ${id}`, tela: "gerencial", peso: 1 }) as unknown as AlertaVigente;
const ALERTAS = [
  al("1", "Unidade A", "Cartões recusados em aberto", "critical"), al("2", "Unidade B", "Cartões recusados em aberto", "attention"),
  al("3", "Unidade C", "Cartões recusados em aberto", "critical"), al("4", "Unidade A", "Ponto de contato abaixo da rede", "attention"),
  al("5", "Unidade B", "Renovações vencendo", "info"), al("6", "Rede", "Faturamento no ritmo do mês", "attention", "ritmo"),
];
const RES = { month: "2026-11", dias: 28, comRitmo: true, alertas: ALERTAS } as unknown as ResultadoVigente;

describe("Alertas e Plano de ação no estilo do Marketing", () => {
  it("tipos de alerta: pior nível do grupo, contagem e unidades; críticos primeiro", () => {
    const t = tiposDeAlerta(ALERTAS);
    expect(t.map((x) => [x.titulo, x.n, x.sev])).toEqual([
      ["Cartões recusados em aberto", 3, "critical"], ["Faturamento no ritmo do mês", 1, "attention"], ["Ponto de contato abaixo da rede", 1, "attention"], ["Renovações vencendo", 1, "info"],
    ]);
    expect(t[0].unidades).toEqual(["Unidade A", "Unidade B", "Unidade C"]);
  });
  it("Alertas do mês: faixa clicável, quadrados por tipo e as duas listas", () => {
    const html = renderToString(<AlertasVigentesLista res={RES} />);
    expect(html).toContain("Ver os críticos");
    expect(html).toContain("Por tipo de alerta");
    expect(html).toContain("Unidades com crítico");
    expect(html).toContain("Resolver agora");
    expect(html).toContain("Acelerar o mês");
    expect(renderToString(<AlertasVigentesLista res={RES} unit="Unidade A" />)).not.toContain("Unidades com crítico");
  });
  it("Plano de ação: faixa e um cartão por unidade; com uma unidade só, o plano já aberto", () => {
    const html = renderToString(<PlanoAcaoTab res={RES} atualizadoEm="2026-11-29T04:00:00Z" />);
    expect(html).toContain("Itens no plano");
    expect(html).toContain("Por unidade");
    expect(html).toContain("Abrir o plano");
    const so = renderToString(<PlanoAcaoTab res={RES} unit="Unidade A" atualizadoEm="2026-11-29T04:00:00Z" />);
    expect(so).not.toContain("Abrir o plano");
    expect(so).toContain("Plano de");
    expect(so).toContain("Marcar como feito");
  });
});
