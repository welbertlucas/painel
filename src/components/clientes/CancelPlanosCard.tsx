import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { BASE_MINIMA } from "@/components/clientes/CancelPerfilCard";
import type { LinhaPlano, QuadroPlanos } from "@/data/cancelPlanos";
import { formatMonthLong } from "@/data/periods";

const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const fmtTaxa = (t: number | null) => (t === null ? "—" : `${t.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const fmtLtv = (v: number | null) => (v === null ? "—" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v));
const fmtCasa = (m: number | null) => (m === null ? "—" : `${m.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${m >= 0.95 && m < 1.05 ? "mês" : "meses"}`);

/**
 * Cancelamento e tempo de casa por plano nos 12 meses fechados (foto da carga da noite): a taxa de cada plano é a média mensal
 * (cancelados ÷ soma dos ativos no início de cada mês), comparável ao churn; o tempo de casa é de quem cancelou.
 * Numa unidade, os planos pelo nome; na rede, por tipo de contrato.
 */
export function CancelPlanosCard({ quadro, unitLabel, porTipo }: { quadro: QuadroPlanos | null; unitLabel: string; porTipo: boolean }) {
  const titulo = porTipo ? "Cancelamento por tipo de contrato" : "Cancelamento por plano";
  if (!quadro) {
    return (
      <ChartCard title={titulo} subtitle={<>{unitLabel} • últimos 12 meses fechados</>}>
        <ChartEmpty>O cancelamento por plano aparece depois da próxima carga noturna do EVO.</ChartEmpty>
      </ChartCard>
    );
  }
  const { linhas, geral, meses } = quadro;
  // A base é aluno-mês: o mínimo é o mesmo do cartão "Quem cancela", por mês do período.
  const minimo = BASE_MINIMA * meses;
  const comparaveis = linhas.filter((l) => l.base >= minimo && l.rotulo !== "Demais planos");
  const topoLinha = comparaveis.filter((l) => l.t !== null).reduce<LinhaPlano | null>((m, l) => (!m || l.t! > m.t! ? l : m), null);
  const saiCedo = comparaveis.filter((l) => l.casa !== null).reduce<LinhaPlano | null>((m, l) => (!m || l.casa! < m.casa! ? l : m), null);
  const maior = Math.max(...linhas.filter((l) => l.base >= minimo).map((l) => l.t ?? 0), geral.t ?? 0, 0.1);
  const periodo = `${formatMonthLong(quadro.de)} a ${formatMonthLong(quadro.ate)}`;

  return (
    <ChartCard
      title={titulo}
      subtitle={<>{unitLabel} • {periodo} ({meses} meses fechados)</>}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <HeadlineStat label="Churn médio por mês" value={fmtTaxa(geral.t)} swatch={<span className="h-0.5 w-3 bg-foreground/70" />} />
          {topoLinha && <HeadlineStat label={`${porTipo ? "Tipo" : "Plano"} que mais cancela: ${topoLinha.rotulo}`} value={fmtTaxa(topoLinha.t)} swatch={<span className="h-2 w-2 rounded-full bg-primary" />} />}
          <HeadlineStat label="Tempo de casa de quem saiu" value={fmtCasa(geral.casa)} swatch={<span className="h-2 w-2 rounded-full bg-foreground" />} />
          {geral.ltv !== null && <HeadlineStat label="LTV de quem saiu" value={fmtLtv(geral.ltv)} swatch={<span className="h-2 w-2 rounded-full bg-success" />} />}
          {saiCedo && <HeadlineStat label={`Sai mais cedo: ${saiCedo.rotulo}`} value={fmtCasa(saiCedo.casa)} swatch={<span className="h-2 w-2 rounded-full bg-foreground/40" />} />}
        </div>
      }
    >
      <div className="mb-2 hidden grid-cols-[minmax(0,14rem)_minmax(0,1fr)_9rem_5.5rem_7rem] gap-3 text-xs font-medium text-muted-foreground sm:grid">
        <span>{porTipo ? "Tipo" : "Plano"}</span><span>Cancelamento por mês</span><span className="text-right">Taxa · cancelados de ativos</span><span className="text-right">Tempo de casa</span><span className="text-right">LTV</span>
      </div>
      <ul className="space-y-2" aria-label={`${titulo}: taxa média por mês e tempo de casa de quem saiu`}>
        {linhas.map((l) => {
          const pequena = l.base < minimo;
          const acima = !pequena && geral.t !== null && l.t !== null && l.t > geral.t;
          return (
            <li key={l.rotulo} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_9rem_5.5rem_7rem] ${pequena ? "opacity-50" : ""}`}>
              <span className="truncate text-foreground" title={l.rotulo}>{l.rotulo}</span>
              <span className="relative col-span-2 h-2.5 rounded-full bg-secondary sm:col-span-1" aria-hidden>
                <span className={`block h-full rounded-full ${acima ? "bg-primary" : "bg-foreground/55"}`} style={{ width: `${Math.min(100, ((l.t ?? 0) / maior) * 100)}%` }} />
                {geral.t !== null && <span className="absolute -top-1 h-[18px] w-0.5 bg-foreground/70" style={{ left: `${Math.min(100, (geral.t / maior) * 100)}%` }} />}
              </span>
              <span className="text-right tabular-nums text-muted-foreground"><span className="font-semibold text-foreground">{fmtTaxa(l.t)}</span> · {int(l.canc)} de {int(l.base)}</span>
              <span className="text-right tabular-nums text-muted-foreground">{fmtCasa(l.casa)}</span>
              <span className="text-right font-semibold tabular-nums text-foreground"><span className="font-normal text-muted-foreground sm:sr-only">LTV </span>{fmtLtv(l.ltv)}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted-foreground">
        Taxa de cada {porTipo ? "tipo" : "plano"}: alunos que cancelaram nos {meses} meses ÷ soma dos alunos ativos no plano no início de cada mês, ou seja, a média
        por mês, comparável ao churn do painel (o traço vertical é o churn médio; em vermelho, quem cancela acima dele). O aluno conta no plano do contrato
        vigente no início do mês e, ao cancelar, no plano do contrato cancelado. Contrato de prazo fixo que vence sem renovar não é cancelamento: fica na aba
        Renovação (por isso planos como o WG 30 aparecem com taxa baixa). Tempo de casa: meses desde o primeiro contrato do aluno até o cancelamento, contando planos anteriores e o tempo em que ficou fora (não é o tempo no plano). LTV: mensalidade de tabela do plano × meses de casa de quem saiu; não é o que cada aluno pagou (desconto e inadimplência ficam de fora) e é outra conta, diferente do LTV de Alunos, aba Tamanho da base. "—": cortesia, plano sem preço no EVO ou carga anterior a esta coluna.
        "—" na taxa: plano sem alunos no início do mês (quem entrou e saiu no mesmo mês, como diárias). Apagados: menos de {BASE_MINIMA} alunos por mês em média,
        fora dos destaques. {porTipo ? "Escolha uma unidade para ver os planos pelo nome. " : ""}{quadro.esperadas && quadro.unidades < quadro.esperadas ? `Soma de ${quadro.unidades} de ${quadro.esperadas} unidades (as demais entram na próxima carga). ` : quadro.unidades > 1 ? `Soma de ${quadro.unidades} unidades. ` : ""}Atualizado toda noite; vale para qualquer mês escolhido. Só contagens: nenhum dado do aluno é guardado.
      </p>
    </ChartCard>
  );
}
