import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { MESES_NO_QUADRO, rotuloMesCasa } from "@/components/retencao/safrasRotulos";
import { retencaoMedia, SAFRA_MINIMA, SAFRAS_NA_MEDIA, type QuadroSafras } from "@/data/safras";
import { formatMonthLong } from "@/data/periods";
import { cn } from "@/lib/utils";

const curto = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(". de ", "/").replace(" de ", "/").replace(".", "");
const fmtPct = (p: number | null | undefined) => (p === null || p === undefined ? "—" : `${Math.round(p)}%`);

/** Cor da célula: quanto menos alunos seguem na base, mais vermelha. */
export function corDaRetencao(pct: number | null | undefined): string | undefined {
  if (pct === null || pct === undefined) return undefined;
  const perda = Math.min(Math.max(1 - pct / 100, 0), 1);
  return `hsl(4 55% 50% / ${0.06 + perda * 0.6})`;
}

/**
 * Retenção por safra de entrada: de quem entrou em cada mês, quantos % seguiam ativos no fim do mês de entrada e de cada mês seguinte.
 * Foto da carga da noite (sempre os meses fechados): não muda com o mês escolhido.
 */
export function SafrasCard({ quadro, unitLabel }: { quadro: QuadroSafras | null; unitLabel: string }) {
  const titulo = "Retenção por safra de entrada";
  if (!quadro) {
    return (
      <ChartCard title={titulo} subtitle={<>{unitLabel} • meses fechados</>}>
        <ChartEmpty>As safras aparecem depois da próxima carga noturna do EVO.</ChartEmpty>
      </ChartCard>
    );
  }
  const destaques = [3, 6, 12].map((k) => ({ k, r: retencaoMedia(quadro.linhas, k) }));
  const colunas = Array.from({ length: MESES_NO_QUADRO + 1 }, (_, k) => k);
  return (
    <ChartCard
      title={titulo}
      subtitle={<>{unitLabel} • entradas de {formatMonthLong(quadro.linhas[0]?.mes ?? quadro.ate)} a {formatMonthLong(quadro.ate)}</>}
      headline={
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          {destaques.map(({ k, r }) => (
            <HeadlineStat key={k} label={`Seguem na base depois de ${k} meses`} value={fmtPct(r?.pct)} swatch={<span className="h-2 w-2 rounded-full" style={{ background: corDaRetencao(r?.pct) ?? "hsl(var(--secondary))" }} />} />
          ))}
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm tabular-nums" aria-label="Retenção por safra: % de alunos ainda ativos em cada mês de casa">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-white py-2 pr-3 text-left text-xs font-medium text-muted-foreground">Entrada</th>
              <th className="px-1 py-2 text-right text-xs font-medium text-muted-foreground">Entraram</th>
              {colunas.map((k) => <th key={k} className="px-1 py-2 text-center text-xs font-medium text-muted-foreground" title={k === 0 ? "Ativos no fim do mês de entrada" : `Ativos no fim do ${k}º mês depois da entrada`}>{rotuloMesCasa(k)}</th>)}
            </tr>
          </thead>
          <tbody>
            {quadro.linhas.map((l) => {
              const pequena = l.entraram < SAFRA_MINIMA;
              return (
                <tr key={l.mes} className={cn(pequena && "opacity-50")}>
                  <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-white py-1 pr-3 text-left text-sm font-medium text-foreground">{curto(l.mes)}</th>
                  <td className="px-1 py-1 text-right text-xs text-muted-foreground">{l.entraram.toLocaleString("pt-BR")}</td>
                  {colunas.map((k) => (
                    <td key={k} className="px-0.5 py-0.5">
                      <div className="rounded-md px-1 py-1.5 text-center text-xs font-medium text-foreground" style={{ background: corDaRetencao(l.pct[k]) }} title={l.ativos[k] === undefined ? "Mês ainda não fechado" : `${curto(l.mes)}: ${l.ativos[k].toLocaleString("pt-BR")} de ${l.entraram.toLocaleString("pt-BR")} ativos`}>
                        {l.ativos[k] === undefined ? "" : fmtPct(l.pct[k])}
                      </div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Safra = mês do primeiro contrato do aluno; diária, free pass e aula experimental não contam como entrada (a entrada é o primeiro plano de verdade).
        Cada célula é a % da safra ativa no último dia do mês: "No mês" é o fim do próprio mês de entrada, "1" o fim do mês seguinte e assim por diante.
        Quem saiu e voltou conta de novo como ativo. Os destaques são a média das {SAFRAS_NA_MEDIA} safras mais recentes que já chegaram ao mês; safras com
        menos de {SAFRA_MINIMA} alunos aparecem apagadas e ficam fora das médias. A safra não bate com os "Novos" do Fluxo de clientes: o Fluxo conta só quem
        seguia ativo no fim do mês, a safra conta todo mundo que entrou, inclusive quem saiu no mesmo mês.
        {quadro.unidades < quadro.esperadas ? ` Soma de ${quadro.unidades} de ${quadro.esperadas} unidades (as demais entram na próxima carga).` : ""} Atualizado toda noite; vale para
        qualquer mês escolhido. Só contagens: nenhum dado do aluno é guardado.
      </p>
    </ChartCard>
  );
}
