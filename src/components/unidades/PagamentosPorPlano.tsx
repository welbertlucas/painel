import { useMemo } from "react";
import { type UnitData } from "@/data/dashboardData";
import { pagamentosPorPlano, pctTexto } from "@/data/contratosAtivos";

const n = (v: number) => v.toLocaleString("pt-BR");
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const FORMAS = ["Cartão de crédito", "Cartão de débito", "Pix e depósito", "Dinheiro"];
// Degraus do mesmo cinza-azulado, do mais escuro ao mais claro: a ordem das formas é a mesma em todas as barras.
const COR_FORMA: Record<string, string> = {
  "Cartão de crédito": "hsl(222 25% 22%)", "Cartão de débito": "hsl(222 16% 45%)", "Pix e depósito": "hsl(222 12% 64%)", Dinheiro: "hsl(222 12% 80%)", Outras: "hsl(222 12% 90%)",
};
const ORDEM = [...FORMAS, "Outras"];

/**
 * Como cada tipo de plano (WG 30, Local, Rede, promoções...) foi pago no mês: uma barra por tipo com a parte de cada forma de pagamento,
 * e a tabela de cobranças e valores logo abaixo, recolhida. Pela data do pagamento. O WG 30 vem primeiro.
 * Com uma unidade em `foco`, só a dela. Só totais: nenhum dado de aluno.
 */
export function PagamentosPorPlano({ units, foco = null, monthLabel }: { units: UnitData[]; foco?: string | null; monthLabel: string }) {
  const linhas = useMemo(() => pagamentosPorPlano(units, foco), [units, foco]);
  if (!linhas) return null;
  return (
    <section id="pagamentos-por-plano" aria-labelledby="pagamentos-plano-titulo" className="space-y-3">
      <div>
        <h3 id="pagamentos-plano-titulo" className="text-base font-semibold text-foreground">Forma de pagamento por tipo de plano</h3>
        <p className="text-sm text-muted-foreground">
          Cobranças pagas em {monthLabel}{foco ? <> · <b className="font-semibold text-foreground">{foco}</b></> : " · rede"}, pela data do pagamento. Cada cobrança conta uma vez; o plano é o da venda que gerou a cobrança.
        </p>
      </div>
      <div className="card-surface p-5">
        <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Formas de pagamento">
          {ORDEM.map((f) => (
            <li key={f} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: COR_FORMA[f] }} aria-hidden />{f}</li>
          ))}
        </ul>
        <ul className="divide-y divide-border">
          {linhas.map((l) => {
            const outras = l.formas.filter((f) => !FORMAS.includes(f.forma));
            const itens = [
              ...FORMAS.map((forma) => l.formas.find((f) => f.forma === forma) ?? { forma, cobrancas: 0, valor: 0 }),
              { forma: "Outras", cobrancas: outras.reduce((s, f) => s + f.cobrancas, 0), valor: Math.round(outras.reduce((s, f) => s + f.valor, 0) * 100) / 100 },
            ];
            const usadas = itens.filter((f) => f.cobrancas > 0).sort((x, y) => y.cobrancas - x.cobrancas || y.valor - x.valor); // do maior para o menor
            const pct = (q: number) => (l.cobrancas ? (q / l.cobrancas) * 100 : 0);
            const foco30 = l.tipo === "WG 30";
            return (
              <li key={l.tipo} className={`py-4 first:pt-0 last:pb-0 ${foco30 ? "border-l-2 border-primary pl-4" : ""}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="truncate text-sm font-semibold text-foreground">{l.tipo}</h4>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{n(l.cobrancas)} cobranças · {reais(l.valor)}</span>
                </div>
                <div className="mt-2 flex h-2.5 w-full gap-px overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${l.tipo}: ${usadas.map((f) => `${f.forma} ${pctTexto(pct(f.cobrancas))}`).join(", ")}`}>
                  {usadas.map((f) => <div key={f.forma} style={{ width: `${pct(f.cobrancas)}%`, background: COR_FORMA[f.forma] }} />)}
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                  {usadas.map((f) => <li key={f.forma}>{f.forma} <b className="font-semibold text-foreground">{pctTexto(pct(f.cobrancas))}</b></li>)}
                </ul>
                <details className="group mt-2">
                  <summary className="cursor-pointer text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">Ver cobranças e valores</summary>
                  <table className="mt-2 w-full text-sm">
                    <thead><tr className="text-left text-xs text-muted-foreground"><th className="font-medium">Forma</th><th className="text-right font-medium">Cobranças</th><th className="text-right font-medium">%</th><th className="text-right font-medium">Valor</th></tr></thead>
                    <tbody>
                      {usadas.map((f) => (
                        <tr key={f.forma} className="border-t border-border tabular-nums">
                          <td className="py-1 text-foreground">{f.forma}</td>
                          <td className="py-1 text-right">{n(f.cobrancas)}</td>
                          <td className="py-1 text-right text-muted-foreground">{pctTexto(pct(f.cobrancas))}</td>
                          <td className="py-1 text-right">{reais(f.valor)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
