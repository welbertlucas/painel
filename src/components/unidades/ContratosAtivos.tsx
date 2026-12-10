import { contratosView, pctTexto, somaContratos } from "@/data/contratosAtivos";
import { type UnitData } from "@/data/dashboardData";
import { ContratosTiles, COR_LOCAL, COR_OUTROS, COR_REDE, COR_WG30 } from "@/components/unidades/ContratosTiles";

const n = (v: number) => v.toLocaleString("pt-BR");

/**
 * Contratos ativos hoje, da rede ou da unidade em `foco`: contratos e alunos ativos por grupo (especiais/VIP, personal, local, rede, WG 30 e outros).
 * Só aparece quando o EVO trouxe a foto do dia. Sem comparativo entre unidades: isso fica no Ranking.
 */
export function ContratosAtivos({ units, foco = null }: { units: UnitData[]; foco?: string | null }) {
  const v = foco ? (() => { const u = units.find((x) => x.name === foco); return u ? contratosView(u) : null; })() : somaContratos(units);
  if (!v) return null;
  const partes = [
    { label: "Local", f: v.local, cor: COR_LOCAL },
    { label: "Rede", f: v.rede, cor: COR_REDE },
    ...(v.wg30 ? [{ label: "WG 30", f: v.wg30, cor: COR_WG30 }] : []),
    ...(v.outros ? [{ label: "Outros", f: v.outros, cor: COR_OUTROS }] : []),
  ];
  return (
    <section id="contratos-ativos" aria-labelledby="contratos-titulo" className="space-y-4">
      <div className="relative">
        <h3 id="contratos-titulo" className="text-base font-semibold text-foreground">Contratos e alunos ativos: especiais, personal e plano local, rede ou WG 30</h3>
        <p className="hidden text-xs text-muted-foreground print:block">World Gym · emitido em {new Date().toLocaleDateString("pt-BR")}</p>
        <p className="text-sm text-muted-foreground">
          Foto de hoje{foco ? <> de <b className="font-semibold text-foreground">{foco}</b></> : ""}, direto do EVO. {n(v.total)} contratos ativos{v.alunos !== undefined ? <> de {n(v.alunos)} alunos ativos</> : ""}; o percentual é sobre os contratos.
          {v.alunos !== undefined && v.especiais.alunos !== undefined && " Em cada grupo, os alunos são pessoas distintas: quem tem dois contratos ativos conta uma vez em cada grupo."}
        </p>
      </div>
      <ContratosTiles v={v} />
      <div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary" role="img" aria-label={partes.map((p) => `${p.label} ${pctTexto(p.f.pct)}`).join(", ")}>
          {partes.map((p) => <div key={p.label} style={{ width: `${p.f.pct}%`, background: p.cor }} />)}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
          {partes.map((p) => (
            <li key={p.label} className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.cor }} aria-hidden />
              {p.label} <b className="font-semibold text-foreground">{n(p.f.n)}</b> ({pctTexto(p.f.pct)})
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
