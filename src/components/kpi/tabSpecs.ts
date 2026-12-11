import { type KpiSpec } from "@/components/kpi/KpiGrid";
import { sumUnits, type MonthView } from "@/data/kpiView";
import { type MetricDetail } from "@/components/MetricCard";
import { ltv, receitaComplementar, saldoAlunos } from "@/data/dashboardData";

const brl = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
const pct = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;
const int = (v: number) => Math.round(v).toLocaleString("pt-BR");
const score = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });

/** Receitas complementares não têm direção favorável definida: cor neutra. */
const complementar = (title: string, pick: KpiSpec["pick"]): KpiSpec => ({ title, kind: "flow", direction: null, noDataIfZero: true, projecao: true, pick, fmt: brl });

/**
 * Conversão como no cartão "Visitantes x conversões" do Dashboard do EVO: convertidos (com contrato vendido, sem VIP) ÷ visitantes (presenciais).
 * Os meses lidos antes dessa regra seguem com a conversão por cadastros (oportunidades).
 */
export const taxaDoCartao = (v: MonthView): number => (v.total.visitantes ? Math.round(((v.total.convertidos ?? 0) / v.total.visitantes) * 1000) / 10 : v.total.icv);

/** Abaixo do velocímetro de conversão (Gerencial e Overview): quantos visitantes e quantos convertidos, como no EVO. */
export const oportunidadesCadastradas = (v: MonthView): MetricDetail[] => {
  if (v.total.visitantes) return [{ text: `${int(v.total.visitantes)} visitantes · ${int(v.total.convertidos ?? 0)} convertidos`, tone: "neutral" }];
  return v.total.oportunidades > 0 ? [{ text: `${int(v.total.oportunidades)} oportunidades cadastradas`, tone: "neutral" }] : [];
};

/** Número do cartão de faturamento: exato até 1 milhão (como no EVO) e "R$ 5,57 mi" daí para cima, para caber no medidor. */
/** Número grande de tela: "R$ 7,96 mi", "R$ 815 mil" e, abaixo de R$ 100 mil, o valor inteiro. Metas não usam: lá o valor é completo. */
export const brlResumo = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return brlCurto(v);
  if (a >= 1e5) return `${v < 0 ? "−" : ""}R$ ${Math.round(a / 1e3).toLocaleString("pt-BR")} mil`;
  return brlCurto(v);
};
export const brlCurto = (v: number) => (Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mi` : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 }));

/**
 * O ÚNICO cartão de faturamento do Atlas (Overview e Gerencial): o Total de Vendas do EVO, somando recepção, cartão recorrente e online.
 * Os mesmos números, com o mesmo nome, em todas as telas.
 */
export const faturamentoSpec: KpiSpec = {
  title: "Faturamento", kind: "flow", noDataIfZero: true, direction: "higher",
  pick: (v) => v.total.faturamento, fmt: brlCurto,
};

/**
 * Cartões do Overview: o único lugar dos números principais do mês (rede, soma das unidades da pessoa ou a unidade do filtro).
 * As abas não repetem esses cartões; mostram o detalhe (gráficos, quebras, por unidade). Metas é o único lugar da comparação com a meta.
 */
export const conversaoSpec: KpiSpec = {
  title: "Conversão de cadastros", kind: "rate", rateKey: "icv", pick: taxaDoCartao, fmt: pct,
  extra: oportunidadesCadastradas,
};
export const vendasOnlineSpec: KpiSpec = {
  title: "Vendas Online", kind: "flow", projecao: true, pick: (v) => v.total.vendasOnline, fmt: brl,
  extra: (v) => (v.total.faturamento ? [{ text: `${((v.total.vendasOnline / v.total.faturamento) * 100).toFixed(2).replace(".", ",")}% do faturamento`, tone: "neutral" }] : []),
};

/** Gerencial › Vendas (antigo Comercial › Resumo): o que é só do comercial (faturamento, vendas online e conversão ficam no Overview). */
export const comercialSpecs: KpiSpec[] = [
  {
    title: "Contratos Vendidos", kind: "flow", noDataIfZero: true, semTextoDoMesAnterior: true, projecao: true, pick: (v) => sumUnits(v, (u) => u.vendasContratos ?? 0), fmt: int,
    // Do total, quantos são contratos especiais (VIP e cortesias de valor R$ 0): explica a diferença para o EVO em algumas unidades
    extra: (v) => { const n = sumUnits(v, (u) => u.vendasContratosEspeciais ?? 0); return n > 0 ? [{ text: `${int(n)} ${n === 1 ? "é contrato especial" : "são contratos especiais"}`, tone: "neutral" }] : []; },
  },
  { title: "Saldo de contratos", kind: "flow", pick: (v) => sumUnits(v, (u) => u.novosContratos) - v.total.cancelados, fmt: int },
];

/** Receitas complementares: o total, com a participação no faturamento (cada uma das sete fica na rosca da mesma aba). */
export const receitaComplementarSpec: KpiSpec = {
  ...complementar("Receita Complementar", (v) => receitaComplementar(v.total)),
  extra: (v) => (v.total.faturamento ? [{ text: `${((receitaComplementar(v.total) / v.total.faturamento) * 100).toFixed(2).replace(".", ",")}% do faturamento`, tone: "neutral" }] : []),
};
/** Cada receita complementar (cartão neutro: sem dado vira "—"). */
export const complementarSpec = complementar;

/** Gerencial › Recebimentos (antigo Financeiro › Resumo): o que é só do financeiro (faturamento, pagamentos e inadimplência ficam no Overview). */
export const financeiroSpecs: KpiSpec[] = [
  // Ticket = pagamentos dos clientes ÷ ativos: no mês em andamento acumula como o recebimento (comparado como fluxo).
  { title: "Ticket Médio", kind: "flow", pick: (v) => v.total.ticketMedio, fmt: brl },
];

/**
 * Segunda leitura do churn, como a evasão do painel do EVO: soma os contratos que venceram e não foram renovados aos cancelados (a conta do Atlas só conta os
 * cancelados). Só aparece quando todas as unidades da vista têm ativos no início, cancelados e não renovados do mês.
 */
export const churnComNaoRenovados = (v: MonthView): MetricDetail[] => {
  const us = v.units.filter((u) => u.ativosIni !== undefined && u.ativosIni > 0);
  if (!us.length || us.some((u) => u.naoRenovados === undefined)) return [];
  const ini = us.reduce((a, u) => a + (u.ativosIni as number), 0);
  const saidas = us.reduce((a, u) => a + u.cancelados + (u.naoRenovados as number), 0);
  return [{ text: `Com não renovados: ${pct(Math.round((saidas / ini) * 1000) / 10)}`, tone: "neutral" }];
};

/** Nota do Reclame Aqui só existe para a rede (a planilha não a traz por unidade). */
export const retencaoSpecs = (withReclameAqui: boolean): KpiSpec[] => [
  { title: "Adimplentes", kind: "level", pick: (v) => v.total.adimplentes, fmt: int },
  { title: "Renovação", kind: "rate", rateKey: "renovacoes", pick: (v) => v.total.renovacoes, fmt: pct },
  {
    title: "Churn", kind: "rate", rateKey: "churn", pick: (v) => v.total.churn, fmt: pct,
    extra: churnComNaoRenovados,
  },
  { title: "Inadimplência", kind: "rate", rateKey: "inadimplenciaPerc", pick: (v) => v.total.inadimplenciaPerc, fmt: pct },
  { title: "Nota do Google", kind: "level", noDataIfZero: true, pick: (v) => v.total.notaGoogle, fmt: score },
  {
    title: "NPS", kind: "level", noDataIfZero: true, pick: (v) => v.total.nps, fmt: score,
    // Promotores, neutros e detratores que formam o NPS (WeHelp): o NPS sozinho esconde quantos reclamaram
    extra: (v) => {
      const r = v.total.npsRespostas, p = v.total.npsPromotores, d = v.total.npsDetratores;
      if (!r || p === undefined || d === undefined) return [];
      return [{ text: `${int(p)} promotores · ${int(r - p - d)} neutros · ${int(d)} detratores (${int(r)} respostas)`, tone: "neutral" }];
    },
  },
  ...(withReclameAqui ? [{ title: "Nota Reclame Aqui", kind: "level", noDataIfZero: true, pick: (v) => v.total.reclameAqui, fmt: score } as KpiSpec] : []),
];

const meses = (v: number) => `${v.toFixed(1).replace(".", ",")} meses`;
const sinal = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v).toLocaleString("pt-BR")}`;

/** Clientes: base de alunos ativos, saldo do mês, permanência média e LTV (tudo do EVO). */
export const clientesSpecs: KpiSpec[] = [
  {
    title: "Alunos Ativos", kind: "level", noDataIfZero: true, pick: (v) => v.total.ativosFim ?? 0, fmt: int,
    // Suspensos (contrato trancado) seguem nos ativos; o número sai à parte, como no EVO Insights.
    extra: (v) => {
      const s = v.total.suspensosFim, a = v.total.ativosFim;
      if (s === undefined || !a) return [];
      return [{ text: `${int(s)} ${s === 1 ? "suspenso" : "suspensos"} (contrato trancado) · ${pct((s / a) * 100)}`, tone: "neutral" }];
    },
  },
  { title: "Variação da base de alunos", kind: "flow", noDataIfZero: true, pick: (v) => saldoAlunos(v.total) ?? 0, fmt: sinal },
  { title: "Permanência Média", kind: "level", noDataIfZero: true, pick: (v) => v.total.permanenciaMeses ?? 0, fmt: meses },
  { title: "LTV", kind: "flow", noDataIfZero: true, pick: (v) => ltv(v.total), fmt: brl },
];
