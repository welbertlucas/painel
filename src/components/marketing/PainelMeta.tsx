// Aba Campanhas no estilo da aba Instagram (pedido do dono, 29/11/2026): faixa de números do mês e um cartão por unidade.
import { useEffect, useMemo, useState } from "react";
import { DollarSign, MessageCircle, Percent, ShoppingCart, Target } from "lucide-react";
import { Delta, FaixaKpi, type ItemKpi, rolarPara } from "@/components/FaixaKpi";
import { ChartCard, ChartEmpty } from "@/components/ChartCard";
import { carregarCampanhas, type FotoCampanhas } from "@/data/campanhas";
import { getDataByMonth } from "@/data/dashboardData";
import { isPartialMonth } from "@/data/periods";
import { type CartaoUnidadeMeta, type OrdemUnidadesMeta, ROTULO_ORDEM_UNIDADES, cartoesUnidadesMeta, kpisDoMes, ordenarUnidadesMeta, variacao } from "@/data/marketingPainel";
import { cn } from "@/lib/utils";

const reais = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const reais2 = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const int = (n: number | null) => (n == null ? "—" : Math.round(n).toLocaleString("pt-BR"));
const pctBr = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const pctDelta = (n: number) => `${Math.round(n).toLocaleString("pt-BR")}%`;
const nomeDoMes = (ym: string) => { const [a, m] = ym.split("-").map(Number); return new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); };
const faturamentoNoMes = (month: string) => { const evo = getDataByMonth(month); return (nome: string) => evo?.units.find((u) => u.name === nome)?.faturamento; };

function useFotoCampanhas() {
  const [foto, setFoto] = useState<FotoCampanhas | null | undefined>(undefined);
  useEffect(() => { let vivo = true; carregarCampanhas().then((f) => vivo && setFoto(f)); return () => { vivo = false; }; }, []);
  return foto;
}

/** Faixa de números do mês no Meta: investido, contatos, custo por contato, % do faturamento e vendas online, com a variação contra o mês anterior. */
export function FaixaMeta({ unit, month }: { unit: string | null; month: string }) {
  const foto = useFotoCampanhas();
  const k = useMemo(() => kpisDoMes(foto, month, unit, faturamentoNoMes(month)), [foto, month, unit]);
  if (foto === undefined || !k) return null;
  const parcial = isPartialMonth(month);
  const vs = parcial ? "vs mês anterior inteiro" : "vs mês anterior";
  const itens: ItemKpi[] = [
    { id: "inv", rotulo: "Investido no mês", valor: reais(k.investido), icone: <DollarSign className="h-3.5 w-3.5" aria-hidden />, extra: <Delta valor={variacao(k.investido, k.investidoAnt)} formatar={pctDelta} titulo={`Investido ${vs}`} semHistorico="" />, detalhe: parcial ? "Mês em andamento" : nomeDoMes(month), aoClicar: () => rolarPara("mkt-unidades", "mkt-evolucao"), dicaClique: unit ? "Ver a evolução" : "Ver por unidade" },
    { id: "contatos", rotulo: "Contatos", valor: int(k.contatos), icone: <MessageCircle className="h-3.5 w-3.5" aria-hidden />, extra: <Delta valor={variacao(k.contatos, k.contatosAnt)} formatar={pctDelta} titulo={`Contatos ${vs}`} semHistorico="" />, detalhe: "Leads e conversas iniciadas", aoClicar: () => rolarPara("mkt-unidades", "mkt-evolucao"), dicaClique: unit ? "Ver a evolução" : "Ver por unidade" },
    { id: "custo", rotulo: "Custo por contato", valor: reais2(k.custo), icone: <Target className="h-3.5 w-3.5" aria-hidden />, extra: <Delta valor={variacao(k.custo, k.custoAnt)} formatar={pctDelta} titulo={`Custo por contato ${vs} (verde = ficou mais barato)`} semHistorico="" bomQuandoCai />, detalhe: "Investido ÷ contatos", aoClicar: () => rolarPara("mkt-custo", "mkt-evolucao"), dicaClique: unit ? "Ver a evolução" : "Ver por unidade" },
    { id: "fat", rotulo: "Do faturamento", valor: pctBr(k.pctFat), icone: <Percent className="h-3.5 w-3.5" aria-hidden />, detalhe: "Investido no Meta ÷ faturamento no EVO", aoClicar: () => rolarPara("mkt-unidades", "mkt-detalhes"), dicaClique: unit ? "Ver os detalhes" : "Ver por unidade" },
    { id: "vendas", rotulo: "Vendas online (pixel)", valor: k.temPixel ? int(k.compras) : "—", icone: <ShoppingCart className="h-3.5 w-3.5" aria-hidden />, detalhe: k.custoVenda != null ? `${reais2(k.custoVenda)} por venda` : "Compras no site marcadas pelo Meta", aoClicar: () => rolarPara("mkt-detalhes"), dicaClique: "Ver as vendas online" },
  ];
  return <FaixaKpi itens={itens} rotulo={`Números do Meta, ${unit ?? "Rede"}, ${nomeDoMes(month)}`} />;
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] leading-tight text-muted-foreground">{rotulo}</p>
      <p className={cn("mt-1 whitespace-nowrap font-display text-base font-semibold leading-tight tabular-nums text-foreground", destaque)}>{valor}</p>
    </div>
  );
}

function CartaoUnidade({ c, maior, media }: { c: CartaoUnidadeMeta; maior: number; media: number | null }) {
  const caro = c.custo != null && media != null && c.contatos >= 10 && c.custo > media * 1.25;
  const barato = c.custo != null && media != null && c.contatos >= 10 && c.custo < media * 0.75;
  return (
    <li className="card-surface flex min-w-0 flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{c.nome}</p>
          <p className="truncate text-xs text-muted-foreground">{int(c.contatos)} {c.contatos === 1 ? "contato" : "contatos"} no mês</p>
        </div>
        {caro ? <span className="shrink-0 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">Contato caro</span>
          : barato ? <span className="shrink-0 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">Contato barato</span>
            : c.contatos === 0 ? <span className="shrink-0 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">Sem contatos</span> : null}
      </div>
      <div>
        <p className="font-display text-[2rem] font-semibold leading-none tracking-tight tabular-nums text-foreground">{reais(c.investimento)}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">investido <Delta valor={variacao(c.investimento, c.investimentoAnt)} formatar={pctDelta} titulo="Investido contra o mês anterior" semHistorico="" /></p>
      </div>
      <div className="h-1.5 rounded-full bg-secondary" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max((c.investimento / Math.max(maior, 1)) * 100, 2)}%` }} /></div>
      <div className="grid grid-cols-3 gap-3 border-t border-border pt-3">
        <Numero rotulo="Custo/contato" valor={reais2(c.custo)} destaque={caro ? "text-destructive" : barato ? "text-success" : undefined} />
        <Numero rotulo="Do faturamento" valor={pctBr(c.pct)} />
        <Numero rotulo="Vendas online" valor={c.compras > 0 ? int(c.compras) : "—"} />
      </div>
    </li>
  );
}

/** Um cartão por unidade com investimento no mês (só na rede). */
export function UnidadesMeta({ unit, month }: { unit: string | null; month: string }) {
  const foto = useFotoCampanhas();
  const [ordem, setOrdem] = useState<OrdemUnidadesMeta>("investido");
  const { cartoes, media } = useMemo(() => cartoesUnidadesMeta(foto, month, faturamentoNoMes(month)), [foto, month]);
  const lista = useMemo(() => ordenarUnidadesMeta(cartoes, ordem), [cartoes, ordem]);
  if (unit) return null;
  const sub = <>Rede • {nomeDoMes(month)}{isPartialMonth(month) && " (mês em andamento: valores parciais)"}</>;
  if (foto === undefined) return <ChartCard title="Unidades" subtitle={sub}><ChartEmpty>Carregando…</ChartEmpty></ChartCard>;
  if (!lista.length) return null;
  const maior = Math.max(...lista.map((c) => c.investimento));
  const erros = foto?.meses?.[month]?.erros.length ?? 0;
  return (
    <section aria-label="Unidades" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">Unidades</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{sub}{media != null ? ` • média da rede: ${reais2(media)} por contato` : ""}</p>
        </div>
        <div role="group" aria-label="Ordenar as unidades por" className="inline-flex max-w-full overflow-x-auto rounded-full border border-border bg-white p-0.5">
          {(Object.keys(ROTULO_ORDEM_UNIDADES) as OrdemUnidadesMeta[]).map((o) => (
            <button key={o} type="button" aria-pressed={ordem === o} onClick={() => setOrdem(o)} className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors", ordem === o ? "bg-foreground text-white" : "text-muted-foreground hover:text-foreground")}>{ROTULO_ORDEM_UNIDADES[o]}</button>))}
        </div>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{lista.map((c) => <CartaoUnidade key={c.nome} c={c} maior={maior} media={media} />)}</ul>
      <p className="text-xs text-muted-foreground">A barra compara o investimento com o da unidade que mais investiu. "Contato caro" ou "barato": 25% acima ou abaixo da média da rede (só com 10 contatos ou mais). A conta Institucional fica de fora: escolha "Institucional" no filtro para vê-la.{erros ? ` ${erros} ${erros === 1 ? "conta de anúncio não pôde ser lida" : "contas de anúncio não puderam ser lidas"} neste mês.` : ""}</p>
    </section>
  );
}
