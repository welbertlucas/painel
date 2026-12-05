import { InfoTip } from "@/components/InfoTip";
import type { MetricDetail } from "@/components/MetricCard";
import type { KpiSpec } from "@/components/kpi/KpiGrid";
import { brlCurto } from "@/components/kpi/tabSpecs";
import type { ChaveNivel, Nivel, QuadroDesdeOntem } from "@/data/desdeOntem";
import { cn } from "@/lib/utils";

const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const int = (n: number) => n.toLocaleString("pt-BR");
const fmtNivel = (n: Nivel, v: number) => (n.taxa ? `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : int(v));
const comSinal = (v: number, fmt: (x: number) => string) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v))}`;
const plural = (n: number, um: string, varios: string) => `${int(n)} ${n === 1 ? um : varios}`;
const r1 = (x: number) => Math.round(x * 10) / 10;
/** Diferença entre ontem e hoje como aparece na tela: "−0,6 p.p." nas taxas, "+263" nas contagens. */
const diferenca = (n: Nivel) =>
  n.taxa ? `${comSinal(r1(n.agora - n.antes), (x) => x.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }))} p.p.` : comSinal(n.agora - n.antes, int);
const corDa = (n: Nivel) => (n.situacao === "igual" ? "text-muted-foreground" : n.situacao === "melhorou" ? "text-success" : "text-destructive");

/** Números de nível que têm cartão próprio no Overview: a mudança desde ontem vira uma etiqueta no cartão. Os demais ficam na linha do topo. */
const CARTAO_DO_NIVEL: Partial<Record<ChaveNivel, string>> = { inadimplencia: "Inadimplência", renovacao: "Renovação" };

/** Etiqueta "vs. ontem" dos cartões que têm número de nível (verde se melhorou, vermelho se piorou, mesmo no mês em andamento). */
function etiquetaDeOntem(n: Nivel): MetricDetail {
  if (n.situacao === "igual") return { text: "igual a ontem", tone: "neutral", manterTom: true };
  return { text: `${diferenca(n)} vs. ontem`, tone: n.situacao === "melhorou" ? "good" : "bad", manterTom: true };
}

/** Linha "ontem" de cada cartão do Overview: o que entrou no dia e, nos cartões de taxa, a mudança desde ontem. */
export function linhasDeOntem(q: QuadroDesdeOntem | null): Record<string, MetricDetail | null> {
  if (!q) return {};
  const d = q.doDia, rot = `ontem (${diaMes(q.dia)})`;
  const linha = (text: string | null): MetricDetail | null => (text ? { text, tone: "neutral" } : null);
  const etiquetas = Object.fromEntries(q.niveis.filter((n) => CARTAO_DO_NIVEL[n.chave]).map((n) => [CARTAO_DO_NIVEL[n.chave]!, etiquetaDeOntem(n)]));
  return {
    Faturamento: linha(d.faturamento === null ? null : `${rot}: ${comSinal(d.faturamento, brlCurto)}`),
    "Pagamentos dos clientes": linha(d.recebimento === null ? null : `${rot}: ${comSinal(d.recebimento, brlCurto)}`),
    "Vendas Online": linha(d.vendasOnline === null ? null : `${rot}: ${comSinal(d.vendasOnline, brlCurto)}`),
    Churn: linha(d.cancelados === null ? null : `${rot}: ${comSinal(d.cancelados, (x) => plural(x, "cancelamento", "cancelamentos"))}`),
    "Conversão de cadastros": linha(d.conversoes === null || d.oportunidades === null ? null : `${rot}: ${plural(d.conversoes, "conversão", "conversões")}, ${plural(d.oportunidades, "cadastro", "cadastros")}`),
    ...etiquetas,
  };
}

/** Põe a linha "ontem" embaixo das informações que o cartão já tem. */
export function comLinhaDeOntem(spec: KpiSpec, linha: MetricDetail | null | undefined): KpiSpec {
  if (!linha) return spec;
  const antes = spec.extra;
  return { ...spec, extra: (v) => [...(typeof antes === "function" ? antes(v) : antes ?? []), linha] };
}

const EXPLICACAO =
  "Comparação entre a carga desta madrugada e a da madrugada anterior. Inadimplência e renovação mostram a mudança no próprio cartão (\"vs. ontem\"). " +
  "Os números que só crescem no mês (faturamento, pagamentos, cancelamentos) trazem em cada cartão a linha \"ontem\": o que entrou no dia, que pode ser negativo quando o EVO corrige ou estorna um lançamento.";

/** Linha curta no topo do Overview: os números de nível que não têm cartão na tela (cartões recusados em aberto, alunos ativos). */
export function DesdeOntem({ quadro }: { quadro: QuadroDesdeOntem | null }) {
  if (!quadro) return null;
  const soltos = quadro.niveis.filter((n) => !CARTAO_DO_NIVEL[n.chave]);
  const parcial = quadro.unidades < quadro.esperadas;
  if (!soltos.length && !parcial) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm" aria-label="O que mudou desde ontem">
      <span className="inline-flex items-center gap-1 font-medium text-foreground">
        Desde ontem ({diaMes(quadro.dia)})
        <InfoTip label="desde ontem" centro>{EXPLICACAO}</InfoTip>
      </span>
      {soltos.map((n) => (
        <span key={n.chave} className="text-muted-foreground">
          {n.rotulo} <span className="tabular-nums text-foreground">{fmtNivel(n, n.agora)}</span>{" "}
          <span className={cn("tabular-nums font-medium", corDa(n))}>{n.situacao === "igual" ? "igual" : diferenca(n)}</span>
        </span>
      ))}
      {parcial && <span className="text-xs text-muted-foreground">Soma de {quadro.unidades} de {quadro.esperadas} unidades (as demais não têm a foto de ontem).</span>}
    </div>
  );
}
