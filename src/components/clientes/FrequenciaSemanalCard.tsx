import { UnitLink } from "@/components/UnitLink";
import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { FAIXAS_FREQ, type QuadroFrequencia } from "@/data/frequencia";
import { formatMonthLong } from "@/data/periods";

const pct = (n: number, d: number) => (d > 0 ? `${((n / d) * 100).toFixed(1).replace(".", ",")}%` : "—");
const soma = (a: number[]) => a.reduce((n, v) => n + v, 0);
const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

function Barra({ a }: { a: number[] }) {
  const t = soma(a);
  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
      {FAIXAS_FREQ.map((f, i) => <div key={f.rotulo} className={f.cor} style={{ width: `${t ? (a[i] / t) * 100 : 0}%` }} />)}
    </div>
  );
}

/**
 * Quantas vezes por semana os alunos ativos vieram no mês, pelas entradas da catraca: não veio, até 2, 3 a 4 e 5 ou mais.
 * Na rede, a soma das unidades e as unidades ordenadas pela parcela que não veio.
 */
export function FrequenciaSemanalCard({ quadro, month, monthLabel, unit }: { quadro: QuadroFrequencia | null; month: string; monthLabel: string; unit: string | null }) {
  const titulo = "Frequência semanal dos alunos";
  if (!quadro) {
    return (
      <ChartCard title={titulo} subtitle={<>{unit ?? "Rede"} • {monthLabel}</>}>
        <ChartEmpty>Ainda não há frequência semanal para este mês. Ela é contada toda noite, para o mês atual e o anterior, a partir de dezembro de 2026.</ChartEmpty>
      </ChartCard>
    );
  }
  const a = quadro.faixas;
  const t = soma(a);
  const outroMes = quadro.mes !== month;
  const parcial = quadro.ate && quadro.ate.slice(0, 7) === quadro.mes && Number(quadro.ate.slice(8, 10)) < new Date(Date.UTC(Number(quadro.mes.slice(0, 4)), Number(quadro.mes.slice(5, 7)), 0)).getUTCDate();
  const subtitle = <>{unit ?? "Rede"} • {formatMonthLong(quadro.mes)}{parcial ? ` (até ${diaMes(quadro.ate)})` : ""}{outroMes ? " • o mês escolhido ainda não tem 7 dias para medir" : ""}</>;
  const unidades = unit ? [] : [...quadro.unidades].filter((u) => soma(u.faixas) > 0).sort((x, y) => x.faixas[0] / soma(x.faixas) < y.faixas[0] / soma(y.faixas) ? 1 : -1);
  return (
    <ChartCard
      title={titulo}
      subtitle={subtitle}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <HeadlineStat label="Não vieram no mês" value={pct(a[0], t)} swatch={<span className="h-2 w-2 rounded-full bg-destructive/80" />} />
          <HeadlineStat label="3 vezes ou mais por semana" value={pct(a[2] + a[3], t)} swatch={<span className="h-2 w-2 rounded-full bg-success" />} />
          <HeadlineStat label="Média de quem veio" value={quadro.media === null ? "—" : `${quadro.media.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} por semana`} swatch={<span className="h-2 w-2 rounded-full bg-foreground" />} />
        </div>
      }
    >
      <Barra a={a} />
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-4">
        {FAIXAS_FREQ.map((f, i) => <li key={f.rotulo} className="flex items-center gap-2"><span className={`h-2 w-2 shrink-0 rounded-full ${f.cor}`} />{f.rotulo}: <span className="font-semibold tabular-nums text-foreground">{a[i].toLocaleString("pt-BR")}</span> <span>({pct(a[i], t)})</span></li>)}
      </ul>
      {unidades.length > 0 && (
        <ul className="mt-4 space-y-2" aria-label="Alunos que não vieram no mês por unidade, da maior para a menor parcela">
          {unidades.map((u) => (
            <li key={u.name} className="grid grid-cols-[8rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)_4rem]">
              <span className="truncate font-medium text-foreground"><UnitLink name={u.name} /></span>
              <Barra a={u.faixas} />
              <span className="text-right font-semibold tabular-nums text-foreground">{pct(u.faixas[0], soma(u.faixas))}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Alunos ativos no mês, pelas entradas na catraca: visitas por semana = dias com entrada ÷ semanas em que o aluno esteve ativo (quem entrou ou
        saiu no meio do mês é medido só pelos dias em que esteve ativo; dias com o contrato trancado não contam). Duas entradas no mesmo dia são uma visita,
        e entrada em outra unidade da rede conta para a unidade do aluno. {quadro.fora > 0 ? `${quadro.fora.toLocaleString("pt-BR")} alunos ativos menos de 7 dias no período ficaram de fora. ` : ""}
        {unit ? "" : "A coluna da direita é a parcela que não veio no mês. "}
        {quadro.unidades.length < quadro.esperadas ? `Soma de ${quadro.unidades.length} de ${quadro.esperadas} unidades (as demais entram na próxima carga). ` : ""}
        Diferente do "Último check-in", que é a foto de hoje (há quantos dias foi a última visita); por isso os dois "não veio" não batem.
      </p>
    </ChartCard>
  );
}
