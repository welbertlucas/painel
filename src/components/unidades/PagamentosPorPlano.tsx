import { useMemo } from "react";
import { type UnitData } from "@/data/dashboardData";
import { pagamentosPorPlano, pctTexto } from "@/data/contratosAtivos";

const n = (v: number) => v.toLocaleString("pt-BR");
const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const FORMAS = ["Cartão de crédito", "Cartão de débito", "Pix e depósito", "Dinheiro"];

/**
 * Como cada tipo de plano (WG 30, Local, Rede, promoções...) foi pago no mês: cobranças pagas e valor por forma de pagamento,
 * pela data do pagamento. O WG 30 vem primeiro. Com uma unidade em `foco`, só a dela. Só totais: nenhum dado de aluno.
 */
export function PagamentosPorPlano({ units, foco = null, monthLabel }: { units: UnitData[]; foco?: string | null; monthLabel: string }) {
  const linhas = useMemo(() => pagamentosPorPlano(units, foco), [units, foco]);
  if (!linhas) return null;
  return (
    <section id="pagamentos-por-plano" aria-labelledby="pagamentos-plano-titulo" className="space-y-3">
      <div>
        <h3 id="pagamentos-plano-titulo" className="text-base font-semibold text-foreground">Forma de pagamento por tipo de plano</h3>
        <p className="text-sm text-muted-foreground">
          Cobranças pagas em {monthLabel}{foco ? <> · <b className="font-semibold text-foreground">{foco}</b></> : " · rede"}, pela data do pagamento, e a forma usada. Cada cobrança conta uma vez; o plano vem da venda que gerou a cobrança.
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {linhas.map((l) => {
          const outras = l.formas.filter((f) => !FORMAS.includes(f.forma));
          const itens = [...FORMAS.map((forma) => l.formas.find((f) => f.forma === forma) ?? { forma, cobrancas: 0, valor: 0 }), ...(outras.length ? [{ forma: "Outras", cobrancas: outras.reduce((s, f) => s + f.cobrancas, 0), valor: outras.reduce((s, f) => s + f.valor, 0) }] : [])];
          return (
            <li key={l.tipo} className={`card-surface p-4 ${l.tipo === "WG 30" ? "ring-2 ring-primary" : ""}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="truncate text-sm font-semibold text-foreground">{l.tipo}</h4>
                <span className="text-xs tabular-nums text-muted-foreground">{n(l.cobrancas)} cobranças · {reais(l.valor)}</span>
              </div>
              <table className="mt-3 w-full text-sm">
                <thead><tr className="text-left text-xs text-muted-foreground"><th className="font-medium">Forma</th><th className="text-right font-medium">Cobranças</th><th className="text-right font-medium">%</th><th className="text-right font-medium">Valor</th></tr></thead>
                <tbody>
                  {itens.map((f) => (
                    <tr key={f.forma} className="border-t border-border tabular-nums">
                      <td className="py-1 text-foreground">{f.forma}</td>
                      <td className="py-1 text-right">{n(f.cobrancas)}</td>
                      <td className="py-1 text-right text-muted-foreground">{pctTexto(l.cobrancas ? (f.cobrancas / l.cobrancas) * 100 : 0)}</td>
                      <td className="py-1 text-right">{reais(f.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
