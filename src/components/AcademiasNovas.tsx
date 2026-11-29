// Quadro "Academias novas perto das unidades" da tela de Alertas: academias que apareceram no Google a até 2 km de cada unidade desde o
// mês anterior (rotina mensal, server/academiasNovas.js). Pedido do dono, 29/11/2026. Quem tem acesso por unidade recebe só as próprias.
import { useEffect, useState } from "react";
import { Store } from "lucide-react";
import { API_BASE, authFetch } from "@/lib/auth";
import { formatMonthLong } from "@/data/periods";

export interface AvisoAcademiaNova { mes: string; unidade: string; nome: string; endereco: string; km: number; rede: string | null }
export interface RespostaAcademiasNovas { ultimaRodada: string | null; avisos: AvisoAcademiaNova[] }

/** Avisos dos últimos meses, agrupados por mês (mais recente primeiro) e, dentro do mês, por unidade. */
export function avisosPorMes(avisos: AvisoAcademiaNova[], unidade: string | null) {
  const meses = new Map<string, AvisoAcademiaNova[]>();
  for (const a of avisos.filter((x) => !unidade || x.unidade === unidade)) { if (!meses.has(a.mes)) meses.set(a.mes, []); meses.get(a.mes)!.push(a); }
  return [...meses.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([mes, lista]) => ({ mes, lista: lista.sort((a, b) => a.unidade.localeCompare(b.unidade) || a.km - b.km) }));
}

export function AcademiasNovas({ unit = null }: { unit?: string | null }) {
  const [res, setRes] = useState<RespostaAcademiasNovas | null>(null);
  useEffect(() => {
    let vivo = true;
    authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "academias-novas" }) })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo) setRes(j); }).catch(() => { /* sem o quadro */ });
    return () => { vivo = false; };
  }, []);
  if (!res) return null;
  const grupos = avisosPorMes(res.avisos ?? [], unit);
  return (
    <section className="card-surface p-4" aria-labelledby="titulo-academias-novas">
      <div className="flex items-center gap-2">
        <Store className="h-4 w-4 text-primary" aria-hidden />
        <h3 id="titulo-academias-novas" className="text-sm font-semibold text-foreground">Academias novas perto {unit ? `de ${unit}` : "das unidades"}</h3>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Academias que apareceram no Google a até 2 km de cada unidade desde o mês anterior (conferido no dia 1º de cada mês).
        {res.ultimaRodada ? ` Última conferência: ${new Date(res.ultimaRodada).toLocaleDateString("pt-BR")}.` : " A primeira conferência monta a lista de referência; os avisos começam no mês seguinte."}
      </p>
      {grupos.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{res.ultimaRodada ? `Nenhuma academia nova perto ${unit ? `de ${unit}` : "das unidades"} nos últimos meses.` : "Ainda não há conferência feita."}</p>
      ) : grupos.map((g) => (
        <div key={g.mes} className="mt-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{formatMonthLong(g.mes)}</p>
          <ul className="mt-1 divide-y">
            {g.lista.map((a, i) => (
              <li key={`${a.unidade}-${a.nome}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5 text-[13px]">
                <span className="min-w-0">
                  <span className="font-medium text-foreground">{a.nome}</span>
                  {a.rede && <span className="ml-1.5 rounded bg-warning/10 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">rede {a.rede}</span>}
                  {!unit && <span className="ml-1.5 text-muted-foreground">perto de {a.unidade}</span>}
                  {a.endereco && <span className="block truncate text-[11.5px] text-muted-foreground">{a.endereco}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{a.km.toLocaleString("pt-BR")} km</span>
              </li>))}
          </ul>
        </div>))}
    </section>
  );
}
