import { useEffect, useMemo, useState } from "react";
import { ChartCard, ChartEmpty } from "@/components/ChartCard";
import { campanhasDaUnidade, carregarCampanhas, ctr, custoPorContato, nomeDoObjetivo, type Campanha, type FotoCampanhas } from "@/data/campanhas";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const reais2 = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const dia = (iso: string | null) => (iso ? iso.split("-").reverse().slice(0, 2).join("/") : null);

/** Uma campanha no ar em cartão (no estilo dos cartões de conta do Instagram): gasto de 7 dias em destaque e os números embaixo. */
function CartaoCampanha({ c, mostrarUnidade, maior }: { c: Campanha; mostrarUnidade: boolean; maior: number }) {
  const contatos = c.leads7d + c.conversas7d;
  const custo = custoPorContato(c);
  const taxa = ctr(c.cliques7d, c.impressoes7d);
  const periodo = c.fim ? `${dia(c.inicio) ?? "?"} a ${dia(c.fim)}` : c.inicio ? `desde ${dia(c.inicio)}` : "sem data";
  return (
    <li className="card-surface flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground" title={c.nome}>{c.nome}</p>
          <p className="truncate text-xs text-muted-foreground">{mostrarUnidade && <>{c.unidade ?? "Institucional"} · </>}{periodo}</p>
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{nomeDoObjetivo(c.objetivo)}</span>
      </div>
      <div>
        <p className="font-display text-[1.75rem] font-semibold leading-none tracking-tight tabular-nums text-foreground">{reais(c.gasto7d)}</p>
        <p className="mt-1 text-xs text-muted-foreground">em 7 dias{c.orcamentoDiario ? ` · ${reais(c.orcamentoDiario)}/dia` : ""}</p>
      </div>
      <div className="h-1.5 rounded-full bg-secondary" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max((c.gasto7d / Math.max(maior, 1)) * 100, 2)}%` }} /></div>
      <div className="grid grid-cols-3 gap-3 border-t border-border pt-3">
        <div className="min-w-0"><p className="text-[11px] text-muted-foreground">Contatos</p><p className="mt-1 font-display text-base font-semibold tabular-nums text-foreground">{contatos > 0 ? contatos.toLocaleString("pt-BR") : "—"}</p></div>
        <div className="min-w-0"><p className="text-[11px] text-muted-foreground">Custo/contato</p><p className="mt-1 whitespace-nowrap font-display text-base font-semibold tabular-nums text-foreground">{custo !== null ? reais2(custo) : "—"}</p></div>
        <div className="min-w-0"><p className="text-[11px] text-muted-foreground">CTR</p><p className="mt-1 font-display text-base font-semibold tabular-nums text-foreground">{taxa !== null ? `${taxa.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : "—"}</p></div>
      </div>
    </li>
  );
}

/** Campanhas de anúncio ativas hoje no Meta (Facebook e Instagram): da unidade escolhida e da rede. Foto diária, só leitura. */
export function CampanhasNoAr({ unit }: { unit: string | null }) {
  const [foto, setFoto] = useState<FotoCampanhas | null | undefined>(undefined);
  useEffect(() => { let vivo = true; carregarCampanhas().then((f) => vivo && setFoto(f)); return () => { vivo = false; }; }, []);
  const lista = useMemo(() => (foto ? campanhasDaUnidade(foto.campanhas, unit) : []), [foto, unit]);
  const subtitle = <>{unit ?? "Rede"} • foto de hoje{foto?.geradoEm ? ` (${new Date(foto.geradoEm).toLocaleDateString("pt-BR")})` : ""}</>;
  if (foto === undefined) return <ChartCard title="Campanhas no ar" subtitle={subtitle}><ChartEmpty>Carregando…</ChartEmpty></ChartCard>;
  if (!foto?.geradoEm) return <ChartCard title="Campanhas no ar" subtitle={subtitle}><ChartEmpty>As campanhas do Meta aparecem aqui depois da primeira leitura diária.</ChartEmpty></ChartCard>;
  if (lista.length === 0) return <ChartCard title="Campanhas no ar" subtitle={subtitle}><ChartEmpty>{unit ? `Nenhuma campanha veiculando ${unit === "Institucional" ? "na conta Institucional" : `para ${unit}`} no Meta hoje.` : "Nenhuma campanha veiculando no Meta hoje."}</ChartEmpty></ChartCard>;
  const maior = Math.max(...lista.map((c) => c.gasto7d));
  return (
    <ChartCard title="Campanhas no ar" subtitle={<>{subtitle} • {lista.length} {lista.length === 1 ? "campanha" : "campanhas"}, das que mais gastam para as que menos gastam</>}>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Campanhas no ar, das que mais gastam para as que menos gastam">
        {lista.map((c) => <CartaoCampanha key={c.id} c={c} mostrarUnidade={!unit} maior={maior} />)}
      </ul>
      {!unit && foto.erros.length > 0 && <p className="mt-3 text-xs text-warning">{foto.erros.length} {foto.erros.length === 1 ? "conta não pôde" : "contas não puderam"} ser lida{foto.erros.length === 1 ? "" : "s"} na última atualização; as campanhas dela{foto.erros.length === 1 ? "" : "s"} podem faltar.</p>}
      <p className="mt-3 text-xs text-muted-foreground">Campanhas veiculando no Meta (Facebook e Instagram): ativas, não encerradas e com entrega nos últimos 7 dias (ou começadas nesta semana). Campanhas antigas que o Meta ainda marca como ativas ficam de fora. Contato = lead ou conversa iniciada. CTR = cliques a cada 100 exibições. A unidade vem da conta de anúncio; a conta Institucional aparece só quando escolhida, separada das unidades.</p>
    </ChartCard>
  );
}
