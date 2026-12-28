import { ChartCard, ChartEmpty } from "@/components/ChartCard";
import { GENEROS, pct, ROTULOS_IDADE } from "@/components/perfil/blocos";
import type { UnitData } from "@/data/dashboardData";

const soma = (v: number[]) => v.reduce((s, n) => s + n, 0);
const fmt = (n: number) => n.toLocaleString("pt-BR");
/** Diferença em pontos percentuais entre o peso do grupo nos ex-alunos e nos ativos. */
export const diferenca = (ex: number, totalEx: number, at: number, totalAt: number) =>
  totalEx > 0 && totalAt > 0 ? Math.round((ex / totalEx - at / totalAt) * 1000) / 10 : null;

function Comparacao({ titulo, rotulos, ex, ativos }: { titulo: string; rotulos: readonly string[]; ex: number[]; ativos: number[] }) {
  const totalEx = soma(ex), totalAt = soma(ativos);
  return (
    <div>
      <h4 className="mb-3 text-xs font-medium text-muted-foreground">{titulo}</h4>
      <ul className="space-y-3">
        {rotulos.map((rotulo, k) => {
          const d = diferenca(ex[k], totalEx, ativos[k], totalAt);
          return (
            <li key={rotulo}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-sm text-foreground">{rotulo}</span>
                <span className="text-sm tabular-nums text-muted-foreground">
                  <span className="font-semibold text-foreground">{pct(ex[k], totalEx)}</span> · {fmt(ex[k])} · ativos {pct(ativos[k], totalAt)}
                  {d !== null && Math.abs(d) >= 0.1 && <span className={d > 0 ? " text-destructive" : " text-success"}> ({d > 0 ? "+" : "−"}{Math.abs(d).toFixed(1).replace(".", ",")} p.p.)</span>}
                </span>
              </div>
              <div className="mt-1 space-y-0.5" aria-hidden>
                <div className="h-2 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${totalEx ? (ex[k] / totalEx) * 100 : 0}%` }} /></div>
                <div className="h-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-foreground/30" style={{ width: `${totalAt ? (ativos[k] / totalAt) * 100 : 0}%` }} /></div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Quem saiu nos últimos 12 meses (gênero e idade), ao lado de quem segue ativo. */
export function PerfilExAlunos({ total, monthLabel, unitLabel }: { total: UnitData; monthLabel: string; unitLabel: string }) {
  const subtitle = <>{unitLabel} • saíram nos últimos 12 meses (foto de {monthLabel})</>;
  const p = total.perfilExAlunos;
  const n = p ? soma(p.ex.g) : 0;
  if (!p || n === 0) return <ChartCard title="Perfil dos ex-alunos" subtitle={subtitle}><ChartEmpty>Sem perfil dos ex-alunos neste mês. Ele é calculado na carga da madrugada.</ChartEmpty></ChartCard>;
  return (
    <ChartCard title="Perfil dos ex-alunos" subtitle={subtitle}>
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Comparacao titulo="Gênero" rotulos={GENEROS.map((g) => g.rotulo)} ex={p.ex.g} ativos={p.ativos.g} />
        <Comparacao titulo="Faixa etária" rotulos={ROTULOS_IDADE} ex={p.ex.i} ativos={p.ativos.i} />
      </div>
      <p className="mt-4 text-xs text-muted-foreground">{fmt(n)} ex-alunos: já tiveram contrato, saíram nos últimos 12 meses e não voltaram. Barra grossa: ex-alunos; barra fina: ativos. "p.p." é a diferença em pontos percentuais; positiva quer dizer que o grupo pesa mais entre quem saiu. Idade calculada no dia da leitura. Só contagens: nenhum dado pessoal é guardado.</p>
    </ChartCard>
  );
}
