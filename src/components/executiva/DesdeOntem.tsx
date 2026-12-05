import { ArrowDown, ArrowUp } from "lucide-react";
import type { MetricDetail } from "@/components/MetricCard";
import type { KpiSpec } from "@/components/kpi/KpiGrid";
import { brlCurto } from "@/components/kpi/tabSpecs";
import type { Nivel, QuadroDesdeOntem } from "@/data/desdeOntem";
import { cn } from "@/lib/utils";

const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const int = (n: number) => n.toLocaleString("pt-BR");
const fmtNivel = (n: Nivel, v: number) => (n.taxa ? `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : int(v));
const comSinal = (v: number, fmt: (x: number) => string) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v))}`;
const plural = (n: number, um: string, varios: string) => `${int(n)} ${n === 1 ? um : varios}`;

/** Linha "ontem" de cada cartão do Overview (só o que entrou no dia; os números de nível ficam no resumo do topo). */
export function linhasDeOntem(q: QuadroDesdeOntem | null): Record<string, MetricDetail | null> {
  if (!q) return {};
  const d = q.doDia, rot = `ontem (${diaMes(q.dia)})`;
  const linha = (text: string | null): MetricDetail | null => (text ? { text, tone: "neutral" } : null);
  return {
    Faturamento: linha(d.faturamento === null ? null : `${rot}: ${comSinal(d.faturamento, brlCurto)}`),
    "Pagamentos dos clientes": linha(d.recebimento === null ? null : `${rot}: ${comSinal(d.recebimento, brlCurto)}`),
    "Vendas Online": linha(d.vendasOnline === null ? null : `${rot}: ${comSinal(d.vendasOnline, brlCurto)}`),
    Churn: linha(d.cancelados === null ? null : `${rot}: ${comSinal(d.cancelados, (x) => plural(x, "cancelamento", "cancelamentos"))}`),
    "Conversão de cadastros": linha(d.conversoes === null || d.oportunidades === null ? null : `${rot}: ${plural(d.conversoes, "conversão", "conversões")}, ${plural(d.oportunidades, "cadastro", "cadastros")}`),
  };
}

/** Põe a linha "ontem" embaixo das informações que o cartão já tem. */
export function comLinhaDeOntem(spec: KpiSpec, linha: MetricDetail | null | undefined): KpiSpec {
  if (!linha) return spec;
  const antes = spec.extra;
  return { ...spec, extra: (v) => [...(typeof antes === "function" ? antes(v) : antes ?? []), linha] };
}

/** Resumo do topo do Overview: quantos números de nível melhoraram ou pioraram desde ontem, com os valores. */
export function DesdeOntem({ quadro }: { quadro: QuadroDesdeOntem | null }) {
  if (!quadro || !quadro.niveis.length) return null;
  const melhoraram = quadro.niveis.filter((n) => n.situacao === "melhorou").length;
  const pioraram = quadro.niveis.filter((n) => n.situacao === "piorou").length;
  const partes = [melhoraram ? plural(melhoraram, "número melhorou", "números melhoraram") : null, pioraram ? plural(pioraram, "piorou", "pioraram") : null].filter(Boolean);
  return (
    <div className="mb-4 rounded-lg border border-border bg-white px-4 py-3" aria-label="O que mudou desde ontem">
      <p className="text-sm text-foreground">
        <span className="font-medium">Desde ontem ({diaMes(quadro.dia)}):</span> {partes.length ? `${partes.join(" e ")}.` : "nenhum dos números abaixo mudou."}
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {quadro.niveis.map((n) => (
          <li key={n.chave} className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
            {n.rotulo}: <span className="tabular-nums text-foreground">{fmtNivel(n, n.antes)} → {fmtNivel(n, n.agora)}</span>
            <span className={cn("inline-flex items-center gap-0.5 font-medium", n.situacao === "igual" ? "text-muted-foreground" : n.situacao === "melhorou" ? "text-success" : "text-destructive")}>
              {n.agora > n.antes ? <ArrowUp className="h-3 w-3" aria-hidden /> : n.agora < n.antes ? <ArrowDown className="h-3 w-3" aria-hidden /> : null}
              {n.situacao === "igual" ? "igual" : n.situacao}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        Comparação entre a carga desta madrugada e a da madrugada anterior. Os números que só crescem no mês (faturamento, pagamentos, cancelamentos) aparecem
        em cada cartão como "ontem": o que entrou no dia, que pode ser negativo quando o EVO corrige ou estorna um lançamento.
        {quadro.unidades < quadro.esperadas ? ` Soma de ${quadro.unidades} de ${quadro.esperadas} unidades (as demais não têm a foto de ontem).` : ""}
      </p>
    </div>
  );
}
