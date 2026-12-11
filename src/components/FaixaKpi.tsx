import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ItemKpi {
  id: string;
  rotulo: string;
  /** O número em destaque, já formatado. */
  valor: string;
  icone?: ReactNode;
  /** Logo abaixo do número: variação, gráfico pequeno... */
  extra?: ReactNode;
  detalhe?: ReactNode;
  /** Clicar no item (ex.: rolar até a parte da tela que detalha o número). Sem isto, o item não é clicável. */
  aoClicar?: () => void;
  /** Texto para quem usa leitor de tela, quando o item é clicável (ex.: "Ver as inaugurações"). */
  dicaClique?: string;
}

/** Rola a tela até o elemento com esse id (o cabeçalho fixo fica acima por causa do scroll-mt do alvo). */
export function rolarPara(...ids: string[]) {
  const alvo = ids.map((id) => document.getElementById(id)).find(Boolean);
  alvo?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/**
 * Faixa de números do topo de uma tela: um cartão só, com linhas finas entre os itens e o número em Oswald
 * (o mesmo estilo dos KPIs do Overview e do Gerencial). Quebra em quantas colunas couberem.
 */
export function FaixaKpi({ itens, rotulo }: { itens: ItemKpi[]; rotulo: string }) {
  return (
    <section aria-label={rotulo} className="card-surface overflow-hidden p-0">
      {/* As margens negativas escondem a linha do último item de cada fila, qualquer que seja o número de colunas. */}
      <ul className="-mb-px -mr-px grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(10.5rem, 1fr))" }}>
        {itens.map((i) => {
          const conteudo = <>
            <p className="flex items-start gap-1.5 text-xs leading-snug text-muted-foreground">{i.icone && <span className="mt-px shrink-0">{i.icone}</span>}<span>{i.rotulo}</span></p>
            <p className="mt-1.5 font-display text-[2rem] font-semibold leading-none tracking-tight text-foreground tabular-nums">{i.valor}</p>
            {i.extra && <div className="mt-2">{i.extra}</div>}
            {i.detalhe && <p className="mt-1.5 text-xs text-muted-foreground">{i.detalhe}</p>}
          </>;
          return (
            <li key={i.id} className="min-w-0 border-b border-r border-border">
              {i.aoClicar
                ? <button type="button" onClick={i.aoClicar} aria-label={i.dicaClique ? `${i.rotulo}: ${i.valor}. ${i.dicaClique}` : undefined} title={i.dicaClique}
                    className="group block h-full w-full px-5 py-4 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    {conteudo}
                    {i.dicaClique && <span className="mt-1.5 block text-[11px] font-medium text-primary opacity-70 group-hover:opacity-100">{i.dicaClique}</span>}
                  </button>
                : <div className="px-5 py-4">{conteudo}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const numero = (n: number) => n.toLocaleString("pt-BR");

/** Variação com seta: verde quando sobe, vermelho quando desce (`bomQuandoCai`: o contrário, para custo). `valor` null = ainda sem histórico. */
export function Delta({ valor, formatar = numero, sufixo = "", titulo, semHistorico = "sem histórico ainda", bomQuandoCai = false }: {
  valor: number | null; formatar?: (n: number) => string; sufixo?: string; titulo?: string; semHistorico?: string; bomQuandoCai?: boolean;
}) {
  if (valor == null) return <span className="text-xs text-muted-foreground">{semHistorico}</span>;
  const sobe = valor > 0;
  const igual = valor === 0;
  const bom = bomQuandoCai ? !sobe : sobe;
  const Seta = sobe ? ArrowUpRight : ArrowDownRight;
  return (
    <span title={titulo} className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums", igual ? "text-muted-foreground" : bom ? "text-success" : "text-destructive")}>
      {!igual && <Seta className="h-3.5 w-3.5" aria-hidden />}
      {sobe ? "+" : valor < 0 ? "−" : ""}{formatar(Math.abs(valor))}{sufixo}
    </span>
  );
}

/** Linha pequena de evolução (sem eixos), no vermelho da marca. Menos de 2 pontos não desenha nada. */
export function Sparkline({ valores, rotulo, className }: { valores: number[]; rotulo: string; className?: string }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores);
  const max = Math.max(...valores);
  const faixa = max - min;
  const W = 100, H = 28, pad = 2;
  const pontos = valores.map((v, i) => [(i / (valores.length - 1)) * W, faixa === 0 ? H / 2 : H - pad - ((v - min) / faixa) * (H - 2 * pad)]);
  const linha = pontos.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg role="img" aria-label={rotulo} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn("h-7 w-full", className)}>
      <path d={`${linha} L${W} ${H} L0 ${H} Z`} fill="hsl(350 83% 42% / 0.10)" />
      <path d={linha} fill="none" stroke="hsl(350 83% 42%)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
