import { type ContratosView, pctTexto } from "@/data/contratosAtivos";

export const COR_LOCAL = "hsl(222 25% 22%)";
export const COR_REDE = "hsl(222 16% 45%)";
export const COR_WG30 = "hsl(350 83% 42%)";
export const COR_OUTROS = "hsl(222 10% 62%)";

const n = (v: number) => v.toLocaleString("pt-BR");

/**
 * As categorias lado a lado (seis; quatro nas fotos antigas, sem WG 30 e outros): contratos e percentual dos contratos ativos, e embaixo
 * quantos alunos ativos têm contrato do grupo (quando a foto traz). O comparativo entre unidades fica no Ranking, não aqui.
 */
export function ContratosTiles({ v }: { v: ContratosView }) {
  const itens = [
    { label: "Especiais/VIP", f: v.especiais, cor: null as string | null },
    { label: "Personal", f: v.personal, cor: null },
    { label: "Plano local", f: v.local, cor: COR_LOCAL },
    { label: "Plano rede (10+)", f: v.rede, cor: COR_REDE },
    ...(v.wg30 ? [{ label: "WG 30", f: v.wg30, cor: COR_WG30 }] : []),
    ...(v.outros ? [{ label: "Outros planos", f: v.outros, cor: COR_OUTROS }] : []),
  ];
  return (
    <dl className={`grid grid-cols-2 gap-3 ${itens.length > 4 ? "sm:grid-cols-3 xl:grid-cols-6" : "sm:grid-cols-4"}`}>
      {itens.map(({ label, f, cor }) => (
        <div key={label} className="rounded-xl border border-border bg-white px-4 py-3">
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {cor && <span className="h-2 w-2 rounded-full" style={{ background: cor }} aria-hidden />}
            {label}
          </dt>
          <dd className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums text-foreground">{n(f.n)}</span>
            <span className="text-sm font-medium tabular-nums text-muted-foreground">{pctTexto(f.pct)}</span>
          </dd>
          {f.alunos !== undefined && <dd className="mt-1.5 text-xs tabular-nums text-muted-foreground">{n(f.alunos)} {f.alunos === 1 ? "aluno ativo" : "alunos ativos"}</dd>}
        </div>
      ))}
    </dl>
  );
}
