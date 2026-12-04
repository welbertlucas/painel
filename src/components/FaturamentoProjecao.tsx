import { ChartCard, HeadlineStat } from "@/components/ChartCard";
import { type UnitData } from "@/data/dashboardData";
import { formatMetaValue } from "@/data/metas";
import { formatMonthLong } from "@/data/periods";
import { acertoDaPrevisao, DIA_MINIMO_PROJECAO, DIAS_CONFERENCIA, projecaoFaturamento, type AcertoPrevisao } from "@/data/projecaoMes";

const brl = (n: number) => formatMetaValue("faturamento", n);
const pct = (n: number) => n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const comSinal = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${pct(Math.abs(n))}%`;
const mesCurto = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""); };

/**
 * Previsão de faturamento do mês em andamento em duas linhas (decisão do dono, 23/11/2026): "vendido até agora", o mesmo número do
 * cartão Faturamento, e "deve fechar o mês em". A estimativa segue a curva de vendas dos 3 meses anteriores até o mesmo dia.
 * O nível da meta fica só em Metas (cada informação numa tela só). Embaixo, quanto a mesma conta acertou nos meses fechados.
 */
export function FaturamentoProjecao({ total, month, partial, unit, atualizadoEm }: {
  total: UnitData; month: string; partial: boolean; unit: string | null; atualizadoEm: string | null;
}) {
  const p = projecaoFaturamento(total, month, partial, unit, atualizadoEm);
  if (!p) return null;
  const { vendido, estimativa, fracao, dia, meses } = p;
  const escala = Math.max(estimativa ?? vendido, 1) * 1.05;
  const w = (v: number) => `${(v / escala) * 100}%`;
  return (
    <ChartCard
      title="Previsão de faturamento do mês"
      subtitle={<>{unit ?? "Rede"} • {formatMonthLong(month)} (mês em andamento, dados até o dia {dia})</>}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <HeadlineStat label="Vendido até agora" value={brl(vendido)} swatch={<span className="h-2 w-2 rounded-full bg-primary" />} />
          {estimativa !== null && <HeadlineStat label="Deve fechar o mês em" value={`≈ ${brl(estimativa)}`} swatch={<span className="h-2 w-2 rounded-full bg-primary/30" />} />}
        </div>
      }
    >
      <div className="relative h-3 rounded-full bg-secondary" role="img" aria-label={`Vendido ${brl(vendido)}${estimativa !== null ? `, deve fechar em ${brl(estimativa)}` : ""}`}>
        {estimativa !== null && <span className="absolute inset-y-0 left-0 rounded-full bg-primary/25" style={{ width: w(estimativa) }} />}
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: w(vendido) }} />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
        {estimativa !== null
          ? <>Escuro: vendido até agora. Claro: o que ainda deve entrar até o fim do mês. O nível da meta com essa previsão está em Metas.</>
          : dia < DIA_MINIMO_PROJECAO ? <>A previsão de fechamento aparece a partir do dia {DIA_MINIMO_PROJECAO}.</> : <>Ainda não há meses anteriores com as vendas por semana para estimar o fechamento.</>}
      </p>
      {estimativa !== null && fracao !== null && (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground">Como é calculado</summary>
          <div className="mt-2 space-y-2">
            <p>
              <b className="text-foreground">Vendido até agora ({brl(vendido)}):</b> o faturamento do mês até a véspera, o mesmo número do cartão Faturamento (o Total de vendas do EVO: recepção, cartão recorrente e online).
            </p>
            <p>
              <b className="text-foreground">Deve fechar o mês em (≈ {brl(estimativa)}):</b> em {meses.map(mesCurto).join(", ")}, até o dia {dia} {unit ? "a unidade" : "a rede"} já tinha vendido em média {pct(fracao * 100)}% do mês.
              {" "}Então {brl(vendido)} ÷ {pct(fracao * 100)}% ≈ {brl(estimativa)}.
            </p>
            <p>É uma estimativa, não uma promessa: o ritmo de vendas muda de um dia para o outro, e o cartão recorrente concentra parte do faturamento nos dias de vencimento.</p>
          </div>
        </details>
      )}
      <AcertoDaPrevisao linhas={acertoDaPrevisao(month, unit)} unit={unit} />
    </ChartCard>
  );
}

/** Projetado × realizado nos meses fechados: o que a previsão diria nos dias de conferência e quanto o mês fechou. */
function AcertoDaPrevisao({ linhas, unit }: { linhas: AcertoPrevisao[]; unit: string | null }) {
  if (!linhas.length) return null;
  const erroMedio = (dia: number) => {
    const es = linhas.flatMap((l) => l.previsoes.filter((p) => p.dia === dia).map((p) => Math.abs(p.erroPct)));
    return es.length ? es.reduce((a, b) => a + b, 0) / es.length : null;
  };
  const medias = DIAS_CONFERENCIA.flatMap((d) => { const e = erroMedio(d); return e === null ? [] : [{ d, e }]; });
  return (
    <div className="mt-4 border-t border-border pt-3">
      <p className="text-sm font-medium text-foreground">Quanto a previsão acertou nos meses passados</p>
      {medias.length > 0 && (
        <p className="mt-0.5 text-xs text-muted-foreground">
          Em média errou {medias.map(({ d, e }) => `${pct(e)}% no dia ${d}`).join(" e ")}, para mais ou para menos.
        </p>
      )}
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm" aria-label="Previsão de faturamento contra o fechamento dos meses passados">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-2 pr-3 font-medium">Mês</th>
              {DIAS_CONFERENCIA.map((d) => <th key={d} className="px-3 py-2 text-right font-medium">Previsão no dia {d}</th>)}
              <th className="py-2 pl-3 text-right font-medium">Fechou em</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.mes} className="border-t border-border">
                <td className="py-2 pr-3 font-medium text-foreground">{mesCurto(l.mes)}/{l.mes.slice(2, 4)}</td>
                {DIAS_CONFERENCIA.map((d) => {
                  const p = l.previsoes.find((x) => x.dia === d);
                  return (
                    <td key={d} className="px-3 py-2 text-right tabular-nums text-foreground">
                      {p ? <>{brl(p.valor)} <span className="text-xs text-muted-foreground">({comSinal(p.erroPct)})</span></> : "—"}
                    </td>
                  );
                })}
                <td className="py-2 pl-3 text-right tabular-nums font-semibold text-foreground">{brl(l.real)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        A previsão de cada mês foi refeita com a mesma conta de hoje, usando as vendas por semana daquele mês e dos 3 meses anteriores a ele{unit ? "" : ", na rede"}.
        É uma reconstrução: supõe que o faturamento do mês entrou no mesmo ritmo das vendas por semana, então o valor que apareceu na tela naquele dia pode ter sido um pouco diferente.
        Entre parênteses, quanto ela ficou acima (+) ou abaixo (−) do que o mês fechou. &quot;Fechou em&quot; é o cartão Faturamento do mês.
      </p>
    </div>
  );
}
