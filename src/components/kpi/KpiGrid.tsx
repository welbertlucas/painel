import { fracaoDoMes, projetarFechamento } from "@/data/periods";
import { evoAtualizadoEm } from "@/data/dashboardData";
import type { ReactNode } from "react";
import { KpiGaugeCard } from "@/components/executiva/KpiGaugeCard";
import { type MetricDetail } from "@/components/MetricCard";
import { absoluteGauge, rateGauge, type GaugeModel } from "@/data/kpiGauge";
import { type MonthView, shortMonth } from "@/data/kpiView";
import { INDICATOR_BY_KEY } from "@/data/unitIndicators";
import { AJUDA } from "@/data/indicadorAjuda";
import { cn } from "@/lib/utils";

/**
 * flow  = acumula ao longo do mês (faturamento, contratos…): em mês parcial mostra quanto do mês anterior já foi alcançado.
 * level = fotografia (adimplentes, ticket, notas): compara direto com o mês anterior, de forma provisória se parcial.
 * rate  = taxa com faixas de leitura já existentes (churn, inadimplência, renovação, conversão).
 */
export type KpiKind = "flow" | "level" | "rate";

export interface KpiSpec {
  title: string;
  pick: (v: MonthView) => number;
  fmt: (n: number) => string;
  kind: KpiKind;
  /** Só para kind "rate": indicador cujas faixas e direção valem. */
  rateKey?: "churn" | "inadimplenciaPerc" | "renovacoes" | "icv";
  /** Favorável quando maior (padrão), menor, ou null = sem regra (cor neutra). */
  direction?: "higher" | "lower" | null;
  /** Informações fixas (sem direção) mostradas antes da comparação. */
  extra?: MetricDetail[] | ((v: MonthView) => MetricDetail[]);
  /** Mês em andamento: mostra a projeção linear de fechamento (ritmo atual repetido até o fim do mês). */
  projecao?: boolean;
  /** Zero significa "sem dado" (notas, NPS, receitas ainda não lançadas). */
  noDataIfZero?: boolean;
  /** Mês em andamento: não escreve o "N% de X de <mês anterior>" embaixo do número (o medidor continua comparando com o mês anterior). */
  semTextoDoMesAnterior?: boolean;
  /** O número já é uma porcentagem: a comparação é em pontos percentuais (p.p.), não em variação relativa. */
  emPontos?: boolean;
}

const EVO_TITLES = new Set(["Faturamento", "Pagamentos dos clientes"]);
/** Fonte do número: faturamento e recebimento vêm do EVO; inadimplência também, nos meses em que o EVO a calculou. */
function sourceOf(title: string, v: MonthView): string {
  if (EVO_TITLES.has(title)) return "EVO";
  if (title === "Inadimplência" && v.total.inadimplenciaEvo) return "EVO";
  if (["Contratos Vendidos", "Novos Contratos", "Saldo de contratos", "Vendas Online", "Diárias", "Camisetas", "Coqueteleiras", "Brinquedoteca", "WG Plus", "Pro+", "Receita Complementar"].includes(title) && v.total.vendasEvo) return "EVO";
  if (title === "Desconto dado" && v.total.descontoResumo) return "EVO";
  if (title === "Renovação" && v.total.renovacoesEvo) return "EVO";
  if (title === "Taxa de Personal" && v.total.personalEvo) return "EVO";
  if ((title === "Conversão de cadastros" || title === "Conversão") && v.total.icvEvo) return "EVO";
  if (["Alunos Ativos", "Variação da base de alunos", "Permanência Média", "LTV"].includes(title) && v.total.ativosFim !== undefined) return "EVO";
  if (title === "NPS" && v.total.npsEvo) return "WeHelp";
  if (title === "Churn" && v.total.cancelados > 0 && v.units.some((u) => u.ativosIni !== undefined)) return "EVO";
  if ((title === "Adimplentes" || title === "Ticket Médio") && v.total.ativosEvo) return "EVO";
  return "planilha";
}

export interface KpiContext {
  cur: MonthView;
  prev?: MonthView;
  /** Mesmo mês do ano anterior (só para mês fechado). */
  ly?: MonthView;
  partial: boolean;
  /** Como chamar a comparação quando `prev` não é um mês (Overview por período: "mar–jun/2026"). */
  prevLabel?: string;
}

/** Variação vs. uma referência: direção (seta) e tom (favorável/desfavorável/neutro). */
export function variation(cur: number, base: number | undefined, mode: "pct" | "pp", higherIsBetter: boolean | null, ref: string): MetricDetail | undefined {
  if (base === undefined || !base || (mode === "pct" && base < 0)) return undefined;
  const d = mode === "pct" ? ((cur - base) / base) * 100 : cur - base;
  const flat = Math.abs(d) < 0.05;
  return {
    text: `${d > 0 ? "+" : ""}${d.toFixed(1).replace(".", ",")}${mode === "pct" ? "%" : " p.p."} vs. ${ref}`,
    direction: flat ? "flat" : d > 0 ? "up" : "down",
    tone: flat || higherIsBetter === null ? "neutral" : d > 0 === higherIsBetter ? "good" : "bad",
  };
}
const only = (...xs: (MetricDetail | undefined)[]) => xs.filter((x): x is MetricDetail => !!x);

export function KpiTile({ ctx, spec }: { ctx: KpiContext; spec: KpiSpec }) {
  const { cur: curV, prev: prevV, ly: lyV, partial } = ctx;
  const ind = spec.rateKey ? INDICATOR_BY_KEY[spec.rateKey] : undefined;
  const direction = spec.direction !== undefined ? spec.direction : ind ? ind.direction : "higher";
  const higher = direction === null ? null : direction === "higher";
  const cur = spec.pick(curV);
  const noBase = (v: number | undefined) => v === undefined || (spec.noDataIfZero && v === 0);
  const base = prevV && !noBase(spec.pick(prevV)) ? spec.pick(prevV) : undefined;
  const lyVal = !partial && lyV && !noBase(spec.pick(lyV)) ? spec.pick(lyV) : undefined;
  const extra = typeof spec.extra === "function" ? spec.extra(curV) : spec.extra ?? [];
  const prevLabel = ctx.prevLabel ?? (prevV ? shortMonth(prevV.month) : "");
  const lyLabel = lyV ? shortMonth(lyV.month) : "";

  const source = sourceOf(spec.title, curV);
  // Zero no mês em andamento quase sempre é "ainda não lançado" (a planilha só ganha a linha no fim): não vira queda de 100%.
  if ((spec.noDataIfZero || partial) && cur === 0) {
    return <KpiGaugeCard title={spec.title} value="—" fill={0} marker={null} tone="neutral" partial={partial} source={source} help={AJUDA[spec.title]} details={[{ text: partial && !spec.noDataIfZero ? "Ainda não lançado neste mês" : "Sem dado neste mês", tone: "neutral" }]} />;
  }

  let g: GaugeModel;
  if (ind) g = rateGauge(ind, cur, base);
  else {
    g = absoluteGauge(cur, base, spec.kind === "flow" && partial);
    if (higher === false && base && !(spec.kind === "flow" && partial)) g = { ...g, tone: cur <= base ? "good" : cur <= base * 1.05 ? "warn" : "bad" };
  }
  if (higher === null) g = { ...g, tone: "neutral" };
  // Taxa do mês em andamento é parcial (poucos dias de base): sem cor de alarme.
  if (partial && ind) g = { ...g, tone: "neutral" };

  // Número negativo (saldo, variação) não cabe num arco: fica só o número.
  if (cur < 0) g = { ...g, marker: null };

  const mode = ind || spec.emPontos ? "pp" : "pct";
  // Projeção de fechamento: o ritmo até o momento em que o EVO foi consultado, repetido até o fim do mês.
  const proj = spec.projecao && partial ? projetarFechamento(cur, fracaoDoMes(curV.month, evoAtualizadoEm ? new Date(evoAtualizadoEm) : new Date())) : null;
  const projDetalhe: MetricDetail | undefined = proj ? { text: `Projeção do mês: ${spec.fmt(proj)}`, tone: "neutral" } : undefined;
  const details = spec.kind === "flow" && partial
    ? only(...extra, projDetalhe, base && base > 0 && cur >= 0 && !spec.semTextoDoMesAnterior ? { text: `${Math.floor((cur / base) * 100)}% de ${spec.fmt(base)} de ${prevLabel}`, tone: "neutral" } : base !== undefined && !spec.semTextoDoMesAnterior ? { text: `Em ${prevLabel}: ${spec.fmt(base)}`, tone: "neutral" } : undefined)
    : only(...extra, variation(cur, base, mode, higher, prevLabel), variation(cur, lyVal, mode, higher, lyLabel));

  // Mês em andamento: as variações das taxas também ficam neutras (a base ainda é pequena).
  const shown = partial && ind ? details.map((d) => (d.manterTom ? d : { ...d, tone: "neutral" as const })) : details;
  return <KpiGaugeCard title={spec.title} value={spec.fmt(cur)} {...g} details={shown} partial={partial} source={source} help={AJUDA[spec.title] ? AJUDA[spec.title] + (proj ? " Projeção do mês: o ritmo até agora repetido até o último dia (estimativa linear)." : "") : undefined} />;
}

/** Grade de indicadores: uma única superfície com linhas finas entre os cartões (sem células cinzas no fim da linha). */
export function KpiGrid({ ctx, specs, columns = "xl:grid-cols-4", children }: { ctx: KpiContext; specs: KpiSpec[]; columns?: string; children?: ReactNode }) {
  return (
    <div className="card-surface overflow-hidden">
      <div className={cn("-mr-px -mb-px grid grid-cols-1 sm:grid-cols-2", columns)}>
        {specs.map((s) => <KpiTile key={s.title} ctx={ctx} spec={s} />)}
        {children}
      </div>
    </div>
  );
}
