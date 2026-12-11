import { DonutList } from "@/components/DonutList";
import type { DetGateway, UnitData } from "@/data/dashboardData";
import { brlCurto } from "@/components/kpi/tabSpecs";

const moeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v);
const CORES = ["hsl(222 25% 22%)", "hsl(350 83% 42%)", "hsl(222 14% 45%)", "hsl(222 12% 64%)", "hsl(220 14% 78%)", "hsl(222 10% 88%)"];

/** Formas de pagamento ordenadas pelo valor; da 6ª em diante viram "Outras". */
export function formasOrdenadas(f: Record<string, number>): [string, number][] {
  const l = Object.entries(f).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  return l.length > 6 ? [...l.slice(0, 5), ["Outras", l.slice(5).reduce((s, [, v]) => s + v, 0)]] : l;
}

/** Quanto do recebido no mês entrou por cartão de crédito, débito, Pix, dinheiro... */
export function FormasPagamento({ total, monthLabel, unitLabel }: { total: UnitData; monthLabel: string; unitLabel: string }) {
  const l = formasOrdenadas(total.formasPagamento ?? {});
  const soma = l.reduce((s, [, v]) => s + v, 0);
  return (
    <DonutList
      title="Pagamentos por forma de pagamento"
      subtitle={`${unitLabel} • ${monthLabel} • valor pago no mês, pela data do pagamento`}
      center={{ value: brlCurto(soma), caption: "pago" }}
      empty="Sem formas de pagamento do EVO neste mês."
      items={l.map(([label, value], k) => ({ label, value, color: CORES[k % CORES.length], valueText: moeda(value) }))}
    />
  );
}

const CORES_BANDEIRA: Record<string, string> = { Visa: "hsl(222 25% 22%)", Mastercard: "hsl(350 83% 42%)", Elo: "hsl(222 14% 45%)", Amex: "hsl(222 12% 64%)", Hipercard: "hsl(220 14% 78%)" };

/** Quanto do recebido em cartão (crédito e débito) entrou por bandeira. */
export function BandeirasCartao({ total, monthLabel, unitLabel }: { total: UnitData; monthLabel: string; unitLabel: string }) {
  const l = formasOrdenadas(total.bandeirasCartao ?? {});
  const soma = l.reduce((s, [, v]) => s + v, 0);
  return (
    <DonutList
      title="Pagamentos em cartão por bandeira"
      subtitle={`${unitLabel} • ${monthLabel} • crédito e débito, pela data do pagamento`}
      center={{ value: brlCurto(soma), caption: "em cartão" }}
      empty="Sem bandeiras do EVO neste mês."
      items={l.map(([label, value], k) => ({ label, value, color: CORES_BANDEIRA[label] ?? CORES[(k + 2) % CORES.length], valueText: moeda(value) }))}
    />
  );
}

const CORES_GATEWAY: Record<string, string> = { Stone: "hsl(222 25% 22%)", Rede: "hsl(350 83% 42%)", Cielo: "hsl(222 14% 45%)", Getnet: "hsl(222 12% 64%)", PagSeguro: "hsl(220 14% 78%)" };

/** Por qual gateway / adquirente (Stone, Rede, Cielo...) passou o recebido em cartão. */
/** "689 cobranças · ticket R$ 159": só quando o mês tem o detalhe (meses antigos não têm). As taxas não aparecem aqui; a comparação delas é do dono, em Taxa de cartão por unidade. */
export function detalheDoGateway(det: DetGateway | undefined, valor: number): string | undefined {
  if (!det || !(det[0] > 0)) return undefined;
  const n = det[0];
  return [`${n.toLocaleString("pt-BR")} ${n === 1 ? "cobrança" : "cobranças"}`, `ticket ${moeda(valor / n)}`].join(" · ");
}

export function GatewaysCartao({ total, monthLabel, unitLabel }: { total: UnitData; monthLabel: string; unitLabel: string }) {
  const l = formasOrdenadas(total.gatewaysCartao ?? {});
  const soma = l.reduce((s, [, v]) => s + v, 0);
  return (
    <DonutList
      title="Pagamentos em cartão por gateway"
      subtitle={`${unitLabel} • ${monthLabel} • adquirente da transação, crédito e débito`}
      center={{ value: brlCurto(soma), caption: "em cartão" }}
      empty="Sem gateways do EVO neste mês."
      items={l.map(([label, value], k) => ({ label, value, color: CORES_GATEWAY[label] ?? CORES[(k + 2) % CORES.length], valueText: moeda(value), detail: detalheDoGateway(total.gatewaysDet?.[label], value) }))}
    />
  );
}
