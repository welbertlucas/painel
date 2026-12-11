import { useMemo, useState } from "react";
import { AlertOctagon, AlertTriangle, Building2, ListChecks, Repeat } from "lucide-react";
import { UnitLink } from "@/components/UnitLink";
import { FaixaKpi, type ItemKpi, rolarPara } from "@/components/FaixaKpi";
import { formatMonthLong } from "@/data/periods";
import { type AlertaVigente, type ResultadoVigente, type SeveridadeVigente } from "@/data/alertasVigentes";
import { DIAS_MINIMOS } from "@/data/vendasDia";
import { cn } from "@/lib/utils";

export const SEV_VIGENTE: Record<SeveridadeVigente, [string, string]> = {
  critical: ["Crítico", "bg-destructive/10 text-destructive"],
  attention: ["Atenção", "bg-warning/10 text-warning"],
  info: ["Para fazer", "bg-secondary text-muted-foreground"],
};

/** "novembro de 2026, até 14/11" (dias fechados na leitura do EVO). */
export const periodoVigente = (res: ResultadoVigente) =>
  res.month ? `${formatMonthLong(res.month)}${res.dias ? `, até ${res.dias}/${res.month.slice(5)}` : ""}` : "";

/** Nota que explica como inadimplência e cartões ganham nível. */
export const NOTA_SEM_NIVEL =
  "Inadimplência e cartões recusados são comparados com o mesmo dia dos 3 meses anteriores: no meio do mês o que está em aberto ainda inclui quem paga com alguns dias de atraso. Dentro do normal da unidade eles aparecem como “para fazer”, sem nível.";

/** Um alerta do mês vigente: unidade, nível, o fato, o que fazer e o atalho para a tela com o detalhe. */
export function ItemVigente({ a, comUnidade = true, onAbrirTela }: { a: AlertaVigente; comUnidade?: boolean; onAbrirTela?: (tela: string) => void }) {
  const [rot, cor] = SEV_VIGENTE[a.severity];
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", cor)}>{rot}</span>
        {comUnidade && <span className="text-sm font-semibold text-foreground">{a.unit === "Rede" ? "Rede" : <UnitLink name={a.unit} />}</span>}
        <span className="text-sm font-semibold text-foreground">{comUnidade ? `· ${a.title}` : a.title}</span>
      </div>
      <p className="line-clamp-3 text-sm text-foreground" title={a.fact}>{a.fact}</p>
      <p className="line-clamp-2 text-sm text-muted-foreground" title={a.action}><b className="font-medium text-foreground">O que fazer:</b> {a.action}</p>
      {onAbrirTela && (
        <button type="button" onClick={() => onAbrirTela(a.tela)} className="inline-flex items-center gap-1 text-xs font-medium text-primary-ink underline-offset-4 hover:underline">
          Ver o detalhe
        </button>
      )}
    </div>
  );
}

function Bloco({ titulo, descricao, itens, onAbrirTela, vazio }: { titulo: string; descricao: string; itens: AlertaVigente[]; onAbrirTela?: (t: string) => void; vazio: string }) {
  const comNivel = itens.filter((a) => a.severity !== "info");
  const info = itens.filter((a) => a.severity === "info");
  return (
    <section className="card-surface overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-2 p-5">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">{titulo}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p>
        </div>
        {itens.length > 0 && <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">{itens.length} {itens.length === 1 ? "item" : "itens"}</span>}
      </div>
      {comNivel.length === 0 && info.length === 0 && <p className="border-t border-border p-5 text-sm text-muted-foreground">{vazio}</p>}
      {comNivel.length > 0 && (
        <ul className="grid gap-3 border-t border-border p-4 xl:grid-cols-2">
          {comNivel.map((a) => <li key={a.id} className={cn("rounded-xl border bg-card p-4", a.severity === "critical" ? "border-destructive/30" : "border-border")}><ItemVigente a={a} onAbrirTela={onAbrirTela} /></li>)}
        </ul>
      )}
      {info.length > 0 && (
        <details className="group border-t border-border" open={comNivel.length === 0 && info.length <= 6}>
          <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-foreground hover:bg-secondary/50 [&::-webkit-details-marker]:hidden">
            {info.length} {info.length === 1 ? "item para fazer" : "itens para fazer"} sem nível de alerta <span className="text-muted-foreground group-open:hidden">(mostrar)</span>
          </summary>
          <ul className="grid gap-3 border-t border-border p-4 xl:grid-cols-2">
            {info.map((a) => <li key={a.id} className="rounded-xl border border-border bg-card p-4"><ItemVigente a={a} onAbrirTela={onAbrirTela} /></li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

const PESO_SEV: Record<SeveridadeVigente, number> = { critical: 0, attention: 1, info: 2 };
/** Alertas agrupados por tipo (título): o pior nível do grupo, quantos e quais unidades. Críticos primeiro, depois os mais numerosos. */
export function tiposDeAlerta(lista: AlertaVigente[]) {
  const m = new Map<string, AlertaVigente[]>();
  for (const a of lista) { if (!m.has(a.title)) m.set(a.title, []); m.get(a.title)!.push(a); }
  return [...m.entries()].map(([titulo, xs]) => ({
    titulo, n: xs.length, sev: xs.reduce<SeveridadeVigente>((p, a) => (PESO_SEV[a.severity] < PESO_SEV[p] ? a.severity : p), "info"),
    unidades: [...new Set(xs.map((a) => a.unit))],
  })).sort((a, b) => PESO_SEV[a.sev] - PESO_SEV[b.sev] || b.n - a.n || a.titulo.localeCompare(b.titulo, "pt-BR"));
}

/**
 * Tela Alertas → Mês em andamento: pendências (desde o dia 1) e ritmo (a partir do dia 10). No estilo do Marketing (pedido do dono, 29/11/2026):
 * faixa de números clicável, um quadrado por tipo de alerta que filtra a lista, e a lista em cartões.
 */
export function AlertasVigentesLista({ res, unit = null, onAbrirTela }: { res: ResultadoVigente; unit?: string | null; onAbrirTela?: (tela: string) => void }) {
  const [sev, setSev] = useState<SeveridadeVigente | null>(null);
  const [tipo, setTipo] = useState<string | null>(null);
  const todos = useMemo(() => (unit ? res.alertas.filter((a) => a.unit === unit) : res.alertas), [res.alertas, unit]);
  const tipos = useMemo(() => tiposDeAlerta(todos), [todos]);
  if (!res.month) return <p className="card-surface p-6 text-sm text-muted-foreground">O mês atual ainda não foi lido do EVO. Os alertas aparecem depois da primeira leitura (de madrugada).</p>;
  const vistos = todos.filter((a) => (!sev || a.severity === sev) && (!tipo || a.title === tipo));
  const pend = vistos.filter((a) => a.tipo === "pendencia"), ritmo = vistos.filter((a) => a.tipo === "ritmo");
  const n = (s: SeveridadeVigente) => todos.filter((a) => a.severity === s).length;
  const unidadesCriticas = new Set(todos.filter((a) => a.severity === "critical" && a.unit !== "Rede").map((a) => a.unit)).size;
  const filtrar = (s: SeveridadeVigente | null, t: string | null) => { setSev(s); setTipo(t); rolarPara("alertas-lista"); };
  const maisComum = [...tipos].sort((a, b) => b.n - a.n)[0];
  const itens: ItemKpi[] = [
    { id: "criticos", rotulo: "Críticos", valor: String(n("critical")), icone: <AlertOctagon className="h-3.5 w-3.5" aria-hidden />, detalhe: "Pedem ação hoje", aoClicar: () => filtrar("critical", null), dicaClique: "Ver os críticos" },
    { id: "atencao", rotulo: "Em atenção", valor: String(n("attention")), icone: <AlertTriangle className="h-3.5 w-3.5" aria-hidden />, detalhe: "Fora do normal da unidade", aoClicar: () => filtrar("attention", null), dicaClique: "Ver os em atenção" },
    { id: "info", rotulo: "Para fazer", valor: String(n("info")), icone: <ListChecks className="h-3.5 w-3.5" aria-hidden />, detalhe: "Sem nível de alerta", aoClicar: () => filtrar("info", null), dicaClique: "Ver os itens" },
    ...(unit ? [] : [{ id: "unidades", rotulo: "Unidades com crítico", valor: String(unidadesCriticas), icone: <Building2 className="h-3.5 w-3.5" aria-hidden />, detalhe: "Ao menos um alerta crítico", aoClicar: () => filtrar("critical", null), dicaClique: "Ver os críticos" }]),
    { id: "comum", rotulo: "Alerta mais comum", valor: maisComum ? String(maisComum.n) : "—", icone: <Repeat className="h-3.5 w-3.5" aria-hidden />, detalhe: maisComum?.titulo ?? "Nenhum alerta", ...(maisComum ? { aoClicar: () => filtrar(null, maisComum.titulo), dicaClique: "Ver esse alerta" } : {}) },
  ];
  const filtro = [sev ? SEV_VIGENTE[sev][0] : null, tipo].filter(Boolean).join(" · ");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Dados do EVO de {periodoVigente(res)} (o EVO é lido de madrugada; o dia de hoje entra amanhã).</p>
      <FaixaKpi itens={itens} rotulo={`Alertas de ${periodoVigente(res)}`} />
      {tipos.length > 0 && (
        <section aria-label="Alertas por tipo" className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Por tipo de alerta</h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tipos.map((t) => {
              const [rot, cor] = SEV_VIGENTE[t.sev];
              const ativo = tipo === t.titulo;
              return (
                <li key={t.titulo}>
                  <button type="button" aria-pressed={ativo} onClick={() => filtrar(null, ativo ? null : t.titulo)}
                    className={cn("flex h-full w-full flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors hover:border-foreground/30", ativo ? "border-foreground bg-secondary/60" : "border-border bg-card")}>
                    <span className="flex items-center justify-between gap-2"><span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", cor)}>{rot}</span><span className="font-display text-2xl font-semibold leading-none tabular-nums text-foreground">{t.n}</span></span>
                    <span className="text-sm font-medium text-foreground">{t.titulo}</span>
                    {!unit && <span className="line-clamp-2 text-xs text-muted-foreground">{t.unidades.slice(0, 4).join(", ")}{t.unidades.length > 4 ? ` e mais ${t.unidades.length - 4}` : ""}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div id="alertas-lista" className="scroll-mt-4 space-y-4">
        {filtro && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Mostrando:</span><span className="rounded-full bg-foreground px-2.5 py-0.5 text-xs font-medium text-white">{filtro}</span>
            <span className="text-muted-foreground">({vistos.length} {vistos.length === 1 ? "item" : "itens"})</span>
            <button type="button" onClick={() => { setSev(null); setTipo(null); }} className="text-xs font-medium underline underline-offset-2">Mostrar todos</button>
          </p>
        )}
        <Bloco
          titulo="Resolver agora"
          descricao="O que está em aberto e dá para resolver já: cobrança, cartões, retorno aos detratores, renovações (as que venceram e as que vencem em 7 dias), alunos que pararam de vir e liberações na catraca."
          itens={pend}
          onAbrirTela={onAbrirTela}
          vazio={filtro ? "Nada com esse filtro." : "Nada em aberto que peça ação agora."}
        />
        <Bloco
          titulo="Acelerar o mês"
          descricao={res.comRitmo ? "Se o mês vai fechar bem: a projeção de faturamento e de novos contratos contra a meta (ou contra a média dos 3 meses anteriores, sem meta) e os cancelamentos e a conversão das oportunidades até agora contra o mesmo dia dos meses anteriores." : `As regras de ritmo começam no dia ${DIAS_MINIMOS}: antes disso a projeção do mês erra demais.`}
          itens={ritmo}
          onAbrirTela={onAbrirTela}
          vazio={filtro ? "Nada com esse filtro." : res.comRitmo ? "Nenhuma unidade fora do ritmo." : `Aparecem a partir do dia ${DIAS_MINIMOS}.`}
        />
      </div>
      <p className="text-xs text-muted-foreground">{NOTA_SEM_NIVEL}</p>
    </div>
  );
}
