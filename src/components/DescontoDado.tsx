import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { descontoPerc, type UnitData } from "@/data/dashboardData";

const moeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const pct = (v: number) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
/** "6 contratos com desconto: de R$ X por R$ Y (em média R$ Z cada)". Sem o valor final (leitura antiga), não escreve nada. */
function SaiuPor({ comDesconto, desconto, final }: { comDesconto: number; desconto: number; final?: number | null }) {
  if (final == null || !comDesconto) return null;
  return (
    <span className="col-span-2 col-start-2 text-xs tabular-nums text-foreground">
      Com desconto saíram por <strong>{moeda(final)}</strong> (preço cheio {moeda(final + desconto)}){comDesconto > 1 && <> · em média {moeda(final / comDesconto)} cada</>}
    </span>
  );
}
const porcento = (d: number, c: number) => (d + c > 0 ? (100 * d) / (d + c) : 0);

/**
 * Desconto dado nas vendas de contrato do mês (matrícula, rematrícula e renovação feitas na recepção ou no site; a recorrência automática do
 * cartão fica de fora): quanto saiu do preço cheio, em quais planos e quem mais dá desconto. O desconto vem de cada venda no EVO.
 */
export function DescontoDado({ total, monthLabel, unitLabel }: { total: UnitData; monthLabel: string; partial: boolean; unitLabel: string }) {
  const subtitle = <>{unitLabel} • {monthLabel}</>;
  if (total.descontoResumo === undefined) return <ChartCard title="Desconto dado" subtitle={subtitle}><ChartEmpty>O desconto deste mês aparece depois da próxima atualização das vendas do EVO.</ChartEmpty></ChartCard>;
  const [contratos, comDesconto, desconto, , final] = total.descontoResumo;
  if (!contratos) return <ChartCard title="Desconto dado" subtitle={subtitle}><ChartEmpty>Nenhum contrato foi vendido neste mês.</ChartEmpty></ChartCard>;
  const planos = total.descontoPlanos ?? [];
  const pessoas = total.descontoVendedores ?? [];
  const unidades = new Set(pessoas.map((p) => p[6]).filter(Boolean));
  const comUnidade = unidades.size > 1;
  const maiorPlano = planos[0]?.[3] || 1;
  const maiorPessoa = Math.max(...pessoas.map((p) => porcento(p[3], p[4])), 1);
  return (
    <ChartCard
      title="Desconto dado"
      subtitle={subtitle}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <HeadlineStat label="Desconto dado nas vendas" value={moeda(desconto)} swatch={<span className="h-2 w-2 rounded-full bg-foreground" />} />
          {final !== undefined && comDesconto > 0 && <HeadlineStat label="Esses contratos saíram por" value={moeda(final)} swatch={<span className="h-2 w-2 rounded-full bg-success" />} />}
          <HeadlineStat label="Do preço cheio" value={pct(descontoPerc(total.descontoResumo))} swatch={<span className="h-2 w-2 rounded-full bg-primary" />} />
          <HeadlineStat label="Contratos com desconto" value={`${comDesconto.toLocaleString("pt-BR")} de ${contratos.toLocaleString("pt-BR")}`} swatch={<span className="h-2 w-2 rounded-full bg-muted-foreground" />} />
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <section aria-labelledby="desc-planos">
          <h4 id="desc-planos" className="mb-3 text-sm font-semibold text-foreground">Em quais planos</h4>
          {planos.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum plano teve desconto neste mês.</p> : (
            <ol className="space-y-3" aria-label="Planos com mais desconto, em reais">
              {planos.map(([nome, q, c, d, v, f], k) => (
                <li key={nome} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold tabular-nums text-muted-foreground">{k + 1}º</span>
                  <span className="truncate text-sm font-medium text-foreground" title={nome}>{nome}</span>
                  <span className="text-sm font-semibold tabular-nums text-foreground">{moeda(d)}</span>
                  <div className="col-span-2 col-start-2 h-2 rounded-full bg-secondary" aria-hidden>
                    <div className="h-full rounded-full bg-foreground/70" style={{ width: `${Math.max((d / maiorPlano) * 100, 1.5)}%` }} />
                  </div>
                  <span className="col-span-2 col-start-2 text-xs tabular-nums text-muted-foreground">{pct(porcento(d, v))} do preço cheio · {c.toLocaleString("pt-BR")} de {q.toLocaleString("pt-BR")} contratos com desconto</span>
                  <SaiuPor comDesconto={c} desconto={d} final={f} />
                </li>
              ))}
            </ol>
          )}
        </section>
        {pessoas.length > 0 && (
          <section aria-labelledby="desc-pessoas">
            <h4 id="desc-pessoas" className="mb-3 text-sm font-semibold text-foreground">Quem mais dá desconto</h4>
            <ol className="space-y-3" aria-label="Colaboradores que mais dão desconto, em porcentagem do preço cheio">
              {pessoas.map(([nome, q, c, d, v, f, unidade], k) => (
                <li key={`${nome}|${unidade ?? ""}`} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-semibold tabular-nums text-muted-foreground">{k + 1}º</span>
                  <span className="truncate text-sm font-medium text-foreground" title={nome}>{nome}{comUnidade && unidade && <span className="font-normal text-muted-foreground"> · {unidade}</span>}</span>
                  <span className="text-sm font-semibold tabular-nums text-foreground">{pct(porcento(d, v))}</span>
                  <div className="col-span-2 col-start-2 h-2 rounded-full bg-secondary" aria-hidden>
                    <div className="h-full rounded-full bg-foreground/70" style={{ width: `${Math.max((porcento(d, v) / maiorPessoa) * 100, 1.5)}%` }} />
                  </div>
                  <span className="col-span-2 col-start-2 text-xs tabular-nums text-muted-foreground">{moeda(d)} de desconto · {c.toLocaleString("pt-BR")} de {q.toLocaleString("pt-BR")} contratos com desconto</span>
                  <SaiuPor comDesconto={c} desconto={d} final={f} />
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">
        Desconto registrado em cada contrato vendido no mês (inclui o dos vouchers). O preço cheio é o valor cobrado mais o desconto. Entram também contratos que o cartão Contratos Vendidos não conta (renovação antecipada da recorrência, personal, diária e cortesia de valor zero), por isso o total aqui pode ser maior. O dos vendedores conta só matrícula e rematrícula. A renovação automática do cartão fica de fora.
        {pessoas.length > 0 && " O ranking de colaboradores mostra quem fez ao menos 10 contratos no mês; vendas sem vendedor (online) não entram."}
      </p>
    </ChartCard>
  );
}
