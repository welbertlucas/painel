import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, LabelList } from "recharts";
import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { AXIS_TICK, GRID, TOOLTIP_STYLE } from "@/components/chartTheme";
import type { QuadroBaseProjetada } from "@/data/baseProjetada";

const TOTAL = "hsl(222 25% 22%)";
const PROJ = "hsl(222 25% 22% / 0.45)";
const GOOD = "hsl(142 71% 45%)";
const BAD = "hsl(0 72% 51%)";
const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const comSinal = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const mesCurto = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Cascata da projeção: hoje + entradas − cancelamentos − vencimentos = fim do mês. */
export function passosDaProjecao(q: QuadroBaseProjetada) {
  const aposEnt = q.ativosHoje + q.entradas, aposCanc = aposEnt - q.cancelados;
  return [
    { nome: "Hoje", base: 0, valor: q.ativosHoje, cor: TOTAL, texto: int(q.ativosHoje) },
    { nome: "Novos e retornos", base: q.ativosHoje, valor: q.entradas, cor: GOOD, texto: `+${int(q.entradas)}` },
    { nome: "Cancelamentos", base: aposCanc, valor: q.cancelados, cor: BAD, texto: `−${int(q.cancelados)}` },
    { nome: "Vencimentos", base: q.fim, valor: q.vencidos, cor: BAD, texto: `−${int(q.vencidos)}` },
    { nome: "Fim do mês", base: 0, valor: q.fim, cor: PROJ, texto: int(q.fim) },
  ];
}

/**
 * Com quantos alunos ativos o mês em andamento deve fechar. Cada parte repete o que aconteceu nos mesmos dias (de amanhã ao fim do mês)
 * dos 3 meses anteriores; embaixo, quanto a mesma conta errou nos meses fechados, no mesmo dia do mês.
 */
export function BaseProjetadaCard({ quadro, unitLabel, monthLabel }: { quadro: QuadroBaseProjetada | null; unitLabel: string; monthLabel: string }) {
  const titulo = "Base de alunos projetada";
  const subtitle = <>{unitLabel} • {monthLabel}{quadro ? ` (projeção feita em ${diaMes(quadro.em)})` : ""}</>;
  if (!quadro) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>A projeção aparece depois da próxima carga noturna do EVO.</ChartEmpty></ChartCard>;

  const passos = passosDaProjecao(quadro);
  const niveis = passos.flatMap((p) => [p.base, p.base + p.valor]).filter((n) => n > 0);
  const maxVar = Math.max(...passos.filter((p) => p.cor !== TOTAL && p.cor !== PROJ).map((p) => p.valor), 1);
  const piso = Math.max(0, Math.floor((Math.min(...niveis) - maxVar * 1.5) / 100) * 100);
  const dados = passos.map((p) => ({ ...p, visivel: p.valor }));
  const variacao = quadro.fim - quadro.ativosHoje;

  return (
    <ChartCard
      title={titulo}
      subtitle={subtitle}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <HeadlineStat label="Deve fechar o mês com" value={`${int(quadro.fim)} alunos`} swatch={<span className="h-2 w-2 rounded-full" style={{ background: PROJ }} />} />
          {quadro.faixa && <HeadlineStat label={`Faixa pelo erro médio de ${quadro.acerto.length} ${quadro.acerto.length === 1 ? "mês" : "meses"}`} value={`${int(quadro.faixa[0])} a ${int(quadro.faixa[1])}`} swatch={<span className="h-0.5 w-3 bg-foreground/50" />} />}
          <HeadlineStat label="Até o fim do mês" value={`${variacao > 0 ? "+" : variacao < 0 ? "−" : ""}${int(Math.abs(variacao))} alunos`} swatch={<span className="h-2 w-2 rounded-full" style={{ background: variacao >= 0 ? GOOD : BAD }} />} />
        </div>
      }
    >
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={dados} margin={{ top: 22, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
          <XAxis dataKey="nome" tick={AXIS_TICK} interval={0} />
          <YAxis tick={AXIS_TICK} width={48} domain={[piso, "dataMax"]} tickFormatter={(v) => int(v)} allowDataOverflow />
          <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: "hsl(222 16% 96%)" }} formatter={(_v: number, _n: string, ctx) => [ctx.payload.texto, ctx.payload.nome]} labelFormatter={() => ""} />
          <Bar dataKey="base" stackId="p" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="visivel" stackId="p" radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {dados.map((d) => <Cell key={d.nome} fill={d.cor} />)}
            <LabelList dataKey="texto" position="top" style={{ fontSize: 11, fontWeight: 600, fill: "hsl(222 25% 14%)" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      {quadro.acerto.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-sm font-medium text-foreground">Quanto a projeção acertou nos meses passados</p>
          {quadro.erroMedio !== null && <p className="mt-0.5 text-xs text-muted-foreground">Feita no mesmo dia do mês, errou em média {quadro.erroMedio.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%, para mais ou para menos.</p>}
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm" aria-label="Projeção da base contra o fechamento dos meses passados">
              <thead className="text-left text-xs text-muted-foreground">
                <tr><th className="py-2 pr-3 font-medium">Mês</th><th className="px-3 py-2 text-right font-medium">Projeção no dia {Number(quadro.em.slice(8, 10))}</th><th className="py-2 pl-3 text-right font-medium">Fechou com</th></tr>
              </thead>
              <tbody>
                {quadro.acerto.map((a) => (
                  <tr key={a.mes} className="border-t border-border">
                    <td className="py-2 pr-3 font-medium text-foreground">{mesCurto(a.mes)}/{a.mes.slice(2, 4)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">{int(a.projetado)} <span className="text-xs text-muted-foreground">({comSinal(a.erroPct)})</span></td>
                    <td className="py-2 pl-3 text-right tabular-nums font-semibold text-foreground">{int(a.real)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Hoje = alunos ativos no último dia lido do EVO, o mesmo número do indicador Alunos Ativos. Novos e retornos = a média de quantos entraram, nos 3 meses
        anteriores, nos mesmos dias que faltam do mês; cancelamentos e vencimentos = a parte da base que saiu nesses mesmos dias, aplicada aos alunos de hoje.
        A faixa é o erro médio da mesma conta nos meses fechados, não uma garantia. Os meses passados são refeitos com o histórico de hoje, então o "Fechou com" pode diferir em poucos alunos do Alunos Ativos guardado naquele mês (cancelamentos lançados com data antiga). Escala do gráfico a partir de {int(piso)} alunos.
        {quadro.unidades < quadro.esperadas ? ` Soma de ${quadro.unidades} de ${quadro.esperadas} unidades (as demais entram na próxima carga).` : ""}
      </p>
    </ChartCard>
  );
}
