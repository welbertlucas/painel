import { useEffect, useMemo, useState } from "react";
import { ChartCard, ChartEmpty } from "@/components/ChartCard";
import { cn } from "@/lib/utils";
import { anunciosDaUnidade, carregarCampanhas, contatosDoAnuncio, ctr, rankingDeAnuncios, type Anuncio, type FotoCampanhas } from "@/data/campanhas";

const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const reais2 = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const MIN_CONTATOS = 5;
const GASTO_SEM_CONTATO = 100;

function Miniatura({ src, nome, className }: { src: string | null; nome: string; className?: string }) {
  const [erro, setErro] = useState(false);
  if (!src || erro) return <div className={cn("bg-secondary", className)} aria-hidden />;
  return <img src={src} alt={`Criativo do anúncio ${nome}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setErro(true)} className={cn("bg-secondary object-cover", className)} />;
}

/** Cartão da galeria (no estilo de "Posts que mais engajaram" do Instagram): a imagem, a posição e o custo por contato em destaque. */
function CartaoGaleria({ a, pos, mostrarUnidade, grande }: { a: Anuncio & { custo: number }; pos: number; mostrarUnidade: boolean; grande: boolean }) {
  const contatos = contatosDoAnuncio(a);
  const taxa = ctr(a.cliques30d, a.impressoes30d);
  return (
    <li className={cn("min-w-0", grande && "col-span-2 lg:row-span-2")}>
      <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card">
        <div className={cn("relative", grande && "lg:min-h-[14rem] lg:flex-1")}>
          <Miniatura src={a.imagem} nome={a.nome} className={cn("w-full aspect-square", grande && "lg:absolute lg:inset-0 lg:aspect-auto lg:h-full")} />
          <span className={cn("absolute left-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full px-2 font-display text-sm font-semibold", grande ? "bg-primary text-primary-foreground" : "bg-black/65 text-white")}>{pos}º</span>
        </div>
        <div className="space-y-1 p-3">
          <p className="truncate text-[11px] text-muted-foreground" title={a.campanha}>{mostrarUnidade && <>{a.unidade ?? "Institucional"} · </>}{a.campanha}</p>
          <p className="truncate text-sm font-medium text-foreground" title={a.nome}>{a.nome || "Anúncio sem nome"}</p>
          <p className="font-display text-2xl font-semibold leading-none tabular-nums text-foreground">{reais2(a.custo)} <span className="font-sans text-xs font-normal text-muted-foreground">por contato</span></p>
          <p className="text-xs tabular-nums text-muted-foreground">{reais(a.gasto30d)} · {contatos.toLocaleString("pt-BR")} contatos{taxa !== null && <> · CTR {taxa.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</>}</p>
        </div>
      </div>
    </li>
  );
}

function SemContato({ a, mostrarUnidade }: { a: Anuncio; mostrarUnidade: boolean }) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
      <Miniatura src={a.imagem} nome={a.nome} className="h-12 w-12 shrink-0 rounded-md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground" title={a.nome}>{a.nome || "Anúncio sem nome"}</p>
        <p className="truncate text-xs text-muted-foreground" title={a.campanha}>{mostrarUnidade && <>{a.unidade ?? "Institucional"} · </>}{a.campanha}</p>
      </div>
      <span className="shrink-0 text-right"><span className="block font-display text-base font-semibold tabular-nums text-destructive">{reais(a.gasto30d)}</span><span className="text-[11px] text-muted-foreground">sem contato</span></span>
    </li>
  );
}

/** Ranking dos anúncios dos últimos 30 dias: os que trazem contato mais barato e os que gastaram sem trazer contato. */
export function RankingAnuncios({ unit }: { unit: string | null }) {
  const [foto, setFoto] = useState<FotoCampanhas | null | undefined>(undefined);
  useEffect(() => { let vivo = true; carregarCampanhas().then((f) => vivo && setFoto(f)); return () => { vivo = false; }; }, []);
  const r = useMemo(() => rankingDeAnuncios(anunciosDaUnidade(foto?.anuncios, unit), { minContatos: MIN_CONTATOS, gastoSemContato: GASTO_SEM_CONTATO, limite: 7 }), [foto, unit]);
  const titulo = "Anúncios que trazem contato mais barato";
  const subtitle = <>{unit ?? "Rede"} • últimos 30 dias</>;
  if (foto === undefined) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>Carregando…</ChartEmpty></ChartCard>;
  if (!foto?.anuncios) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>O ranking aparece depois da próxima leitura diária do Meta.</ChartEmpty></ChartCard>;
  if (r.total === 0) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>Nenhum anúncio com gasto nos últimos 30 dias.</ChartEmpty></ChartCard>;
  return (
    <ChartCard title={titulo} subtitle={subtitle}>
      {r.melhores.length ? (
        <ol className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-label="Anúncios com o contato mais barato, do mais barato para o mais caro">
          {r.melhores.slice(0, 7).map((a, i) => <CartaoGaleria key={a.id} a={a} pos={i + 1} mostrarUnidade={!unit} grande={i === 0} />)}
        </ol>
      ) : <p className="text-sm text-muted-foreground">Nenhum anúncio com {MIN_CONTATOS} contatos ou mais no período.</p>}
      {r.semContato.length > 0 && (
        <>
          <h4 className="mb-2 mt-5 text-sm font-semibold text-foreground">Gastaram sem trazer contato</h4>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Anúncios que gastaram sem trazer contato">
            {r.semContato.map((a) => <SemContato key={a.id} a={a} mostrarUnidade={!unit} />)}
          </ul>
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {r.total} {r.total === 1 ? "anúncio gastou" : "anúncios gastaram"} nos últimos 30 dias; entram no ranking os com {MIN_CONTATOS} contatos ou mais ({r.avaliados}). Contato = lead ou conversa iniciada; inclui anúncios já pausados. Use os do topo como referência para os próximos criativos.
      </p>
    </ChartCard>
  );
}
