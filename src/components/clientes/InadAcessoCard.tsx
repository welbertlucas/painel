import { UnitLink } from "@/components/UnitLink";
import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { FAIXAS } from "@/components/clientes/AcessosCard";
import { GRUPOS_INAD, somaGrupo, type QuadroInadAcesso } from "@/data/inadAcesso";

const int = (n: number) => n.toLocaleString("pt-BR");
const pct = (n: number, d: number) => (d > 0 ? `${((n / d) * 100).toFixed(1).replace(".", ",")}%` : "—");
const soma = (a: number[]) => a.reduce((n, v) => n + v, 0);
const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
const COR_GRUPO = ["bg-success", "bg-warning", "bg-destructive/80"] as const;

function Barra({ a }: { a: number[] }) {
  const t = soma(a);
  return (
    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
      {FAIXAS.map((f, i) => <div key={f.rotulo} className={f.cor} style={{ width: `${t ? (a[i] / t) * 100 : 0}%` }} />)}
    </div>
  );
}

/**
 * Quem está devendo, separado por há quantos dias passou na catraca pela última vez: quem ainda vem dá para cobrar no balcão;
 * quem parou de vir está perto de cancelar. Foto da noite; só existe a partir do mês em andamento.
 */
export function InadAcessoCard({ quadro, monthLabel, unitLabel, partial }: { quadro: QuadroInadAcesso | null; monthLabel: string; unitLabel: string; partial: boolean }) {
  const titulo = "Quem deve e ainda vem treinar";
  const subtitle = <>{unitLabel} • {monthLabel}{quadro ? ` (foto de ${diaMes(quadro.em)})` : ""}</>;
  if (!quadro) {
    return (
      <ChartCard title={titulo} subtitle={subtitle}>
        <ChartEmpty>{partial ? "O cruzamento aparece depois da próxima carga noturna do EVO." : "Este cruzamento começou a ser guardado em dezembro de 2026; meses anteriores não têm a foto."}</ChartEmpty>
      </ChartCard>
    );
  }
  const a = quadro.faixas;
  const t = soma(a);
  if (!t) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>Nenhum aluno devendo nesta foto.</ChartEmpty></ChartCard>;
  const grupos = GRUPOS_INAD.map((g, k) => ({ ...g, n: somaGrupo(a, g), cor: COR_GRUPO[k] }));
  const unidades = quadro.unidades.filter((u) => soma(u.faixas) > 0).sort((x, y) => somaGrupo(y.faixas, GRUPOS_INAD[0]) - somaGrupo(x.faixas, GRUPOS_INAD[0]));
  return (
    <ChartCard
      title={titulo}
      subtitle={subtitle}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          {grupos.map((g) => <HeadlineStat key={g.rotulo} label={`${g.rotulo} (${g.detalhe})`} value={`${int(g.n)} · ${pct(g.n, t)}`} swatch={<span className={`h-2 w-2 rounded-full ${g.cor}`} />} />)}
        </div>
      }
    >
      <Barra a={a} />
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-muted-foreground sm:grid-cols-3">
        {FAIXAS.map((f, i) => <li key={f.rotulo} className="flex items-center gap-2"><span className={`h-2 w-2 shrink-0 rounded-full ${f.cor}`} />{f.rotulo}: <span className="font-semibold tabular-nums text-foreground">{int(a[i])}</span></li>)}
      </ul>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="O que fazer com cada grupo">
        {grupos.map((g) => (
          <li key={g.rotulo} className="rounded-lg border border-border px-3 py-2 text-sm">
            <p className="flex items-center gap-2 font-medium text-foreground"><span className={`h-2 w-2 rounded-full ${g.cor}`} />{g.rotulo}: <span className="tabular-nums">{int(g.n)}</span></p>
            <p className="mt-0.5 text-xs text-muted-foreground">{g.acao[0].toUpperCase() + g.acao.slice(1)}.</p>
          </li>
        ))}
      </ul>
      {unidades.length > 1 && (
        <ul className="mt-4 space-y-2" aria-label="Devedores que ainda vêm treinar, por unidade, do maior para o menor número">
          {unidades.map((u) => (
            <li key={u.name} className="grid grid-cols-[8rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm sm:grid-cols-[11rem_minmax(0,1fr)_4rem]">
              <span className="truncate font-medium text-foreground"><UnitLink name={u.name} /></span>
              <Barra a={u.faixas} />
              <span className="text-right font-semibold tabular-nums text-foreground">{int(somaGrupo(u.faixas, GRUPOS_INAD[0]))}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Alunos com título vencido e não pago no mês (os inadimplentes do painel), pelo último acesso registrado na catraca até a noite da foto.
        {quadro.fora > 0 ? ` Somam ${int(t)}; outros ${int(quadro.fora)} inadimplentes não são alunos cadastrados na unidade (pagaram por um prospect ou por outra pessoa) e ficam de fora.` : ""}
        {unidades.length > 1 ? " Na lista, o número à direita é quantos devem e ainda vêm treinar em cada unidade." : ""}
        {quadro.unidades.length < quadro.esperadas ? ` Soma de ${quadro.unidades.length} de ${quadro.esperadas} unidades (as demais entram na próxima carga).` : ""}
        {" "}O último acesso é sempre o do dia da foto: num mês fechado, fica a última foto daquele mês. Só contagens: nenhum dado do aluno é guardado.
      </p>
    </ChartCard>
  );
}
