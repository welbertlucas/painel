// Marketing > Concorrência: o que as redes concorrentes estão anunciando (Biblioteca de Anúncios da Meta, lida toda terça). Pedido do dono, 29/11/2026.
// Layout no estilo da aba Instagram (pedido do dono, 29/11/2026): faixa de números, um cartão por rede, preço de entrada e tipo de oferta,
// anúncios em destaque. Tudo leva ao anúncio original na Biblioteca. Dono e Master veem tudo; unidades, as campanhas nacionais e a
// própria praça. Só o dono troca a lista de páginas monitoradas.
// Seção "No Instagram" (pedido do dono, 30/11/2026): perfis públicos das redes, em components/ConcorrenciaInstagram.tsx.
import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Flag, Megaphone, Plus, Sparkles, Store, Tag, X } from "lucide-react";
import { API_BASE, authFetch } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { FaixaKpi, type ItemKpi, rolarPara } from "@/components/FaixaKpi";
import { cn } from "@/lib/utils";
import { ConcorrenciaInstagram, useFotoConcorrente } from "@/components/ConcorrenciaInstagram";
import { usuarioDaRede } from "@/lib/instagramConcorrentes";
import {
  type AnuncioConcorrente, type CartaoConcorrente, type OrdemConcorrentes, type PaginaMonitorada, type Praca, type RespostaConcorrencia, type TipoOferta,
  ROTULO_OFERTA, ROTULO_ORDEM_CONCORRENTES, ROTULO_PRACA, anunciosEmDestaque, cartoesDaConcorrencia, filtrarAnuncios, linkDaPagina, linkDoAnuncio,
  menorPrecoDoAnuncio, ofertasDoTexto, ordenarCartoes, pedacosComPreco, pracasPresentes, reais, resumoDaConcorrencia,
} from "@/lib/concorrencia";

const dataCurta = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "");
const TIPOS = Object.keys(ROTULO_OFERTA) as TipoOferta[];
const COR_OFERTA: Record<TipoOferta, string> = {
  "primeiro-mes": "bg-destructive/10 text-destructive", "mes-gratis": "bg-success/10 text-success", matricula: "bg-primary/10 text-primary",
  experimental: "bg-secondary text-muted-foreground", "pre-venda": "bg-warning/15 text-foreground",
};
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
const diasDesde = (d: string | null) => (d ? Math.max(0, Math.round((Date.now() - Date.parse(`${d}T12:00:00`)) / 864e5)) : null);
const anunciouHa = (d: string | null) => { const n = diasDesde(d); return n == null ? "" : n === 0 ? "Anunciou hoje" : n === 1 ? "Anunciou ontem" : `Anunciou há ${n} dias`; };

function LinkBiblioteca({ href, children, className }: { href: string | null; children: React.ReactNode; className?: string }) {
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={cn("inline-flex items-center gap-1 text-[11.5px] font-medium text-primary underline-offset-2 hover:underline", className)}>{children}<ExternalLink className="h-3 w-3" aria-hidden /></a>;
}

function EtiquetasOferta({ a }: { a: AnuncioConcorrente }) {
  const tipos = ofertasDoTexto(`${a.titulo ?? ""} ${a.texto}`);
  return (
    <>
      {a.inauguracao && a.praca !== "nacional" && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10.5px] font-medium text-foreground">Inauguração</span>}
      {tipos.map((t) => <span key={t} className={cn("rounded-full px-2 py-0.5 text-[10.5px] font-medium", COR_OFERTA[t])}>{ROTULO_OFERTA[t]}</span>)}
    </>
  );
}

function CartaoAnuncio({ a, mostrarPagina = true }: { a: AnuncioConcorrente; mostrarPagina?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const longo = a.texto.length > 260;
  const texto = aberto || !longo ? a.texto : `${a.texto.slice(0, 260)}…`;
  const preco = menorPrecoDoAnuncio(a);
  const link = linkDoAnuncio(a.id);
  return (
    <li className="card-surface flex min-w-0 flex-col gap-2 p-4 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-1.5"><EtiquetasOferta a={a} /><span className="rounded-full bg-secondary px-2 py-0.5 text-[10.5px] text-muted-foreground">{ROTULO_PRACA[a.praca]}</span>{a.novo && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10.5px] font-medium text-primary">Novo na semana</span>}</div>
      <div className="min-w-0">
        {mostrarPagina && (link
          ? <a href={link} target="_blank" rel="noopener noreferrer" title="Abrir o anúncio na Biblioteca de Anúncios da Meta" className="block truncate text-sm font-semibold text-foreground underline-offset-2 hover:underline">{a.pagina}</a>
          : <p className="truncate text-sm font-semibold text-foreground">{a.pagina}</p>)}
        <p className="text-[11px] text-muted-foreground">{a.desde ? `No ar desde ${dataCurta(a.desde)}` : ""}{a.versoes > 1 ? ` · ${a.versoes} versões` : ""}</p>
      </div>
      {preco != null && <p className="font-display text-2xl font-semibold leading-none tabular-nums text-destructive">{reais(preco)}</p>}
      {a.titulo && <p className="font-medium text-foreground">{a.titulo}</p>}
      <p className="whitespace-pre-line text-foreground/90">{pedacosComPreco(texto).map((p, i) => (p.preco ? <mark key={i} className="rounded bg-warning/15 px-0.5 font-semibold text-foreground">{p.t}</mark> : <span key={i}>{p.t}</span>))}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
        {longo && <button type="button" onClick={() => setAberto((x) => !x)} className="text-[11.5px] font-medium underline underline-offset-2">{aberto ? "Mostrar menos" : "Ler tudo"}</button>}
        <LinkBiblioteca href={link}>Ver o anúncio original</LinkBiblioteca>
      </div>
    </li>
  );
}

function Numero({ rotulo, valor, destaque, texto }: { rotulo: string; valor: string; destaque?: string; texto?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] leading-tight text-muted-foreground">{rotulo}</p>
      <p className={cn("mt-1 font-semibold leading-tight text-foreground", texto ? "text-[13px]" : "whitespace-nowrap font-display text-base tabular-nums", destaque)}>{valor}</p>
    </div>
  );
}

function CartaoRede({ c, maior, abrir, usuarioFoto }: { c: CartaoConcorrente; maior: number; abrir: () => void; usuarioFoto: string | null }) {
  const foto = useFotoConcorrente(usuarioFoto);
  const ofertaPrincipal = (Object.entries(c.ofertas) as [TipoOferta, number][]).sort((a, b) => b[1] - a[1])[0];
  const pracas = c.pracas.map((p) => ROTULO_PRACA[p]).join(", ");
  return (
    <li className="card-surface flex min-w-0 flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        {foto
          ? <img src={foto} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-border" />
          : <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-foreground">{iniciais(c.rede)}</span>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{c.rede}</p>
          <p className="truncate text-xs text-muted-foreground">{pracas} · {c.paginas.length} {c.paginas.length === 1 ? "página" : "páginas"}</p>
        </div>
        {c.inauguracoes > 0
          ? <span className="shrink-0 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-foreground">{c.inauguracoes === 1 ? "1 inauguração" : `${c.inauguracoes} inaugurações`}</span>
          : c.maisRecente && <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{anunciouHa(c.maisRecente)}</span>}
      </div>
      <div>
        <p className="font-display text-[2rem] font-semibold leading-none tracking-tight tabular-nums text-foreground">{c.n}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">{c.n === 1 ? "anúncio ativo" : "anúncios ativos"}{c.novos ? ` · ${c.novos} ${c.novos === 1 ? "novo" : "novos"} na semana` : ""}</p>
      </div>
      <div className="h-1.5 rounded-full bg-secondary" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max((c.n / Math.max(maior, 1)) * 100, 2)}%` }} /></div>
      <div className="grid grid-cols-[auto_1fr_auto] gap-3 border-t border-border pt-3">
        <Numero rotulo="Menor preço" valor={reais(c.menorPreco)} destaque={c.menorPreco != null && c.menorPreco < 50 ? "text-destructive" : undefined} />
        <Numero rotulo="Oferta mais usada" valor={ofertaPrincipal ? ROTULO_OFERTA[ofertaPrincipal[0]] : "—"} texto />
        <Numero rotulo="Inaugurações" valor={String(c.inauguracoes)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={abrir} className="text-[12px] font-medium text-foreground underline underline-offset-2">{c.n === 1 ? "Ver o anúncio" : `Ver os ${c.n} anúncios`}</button>
        <LinkBiblioteca href={linkDaPagina(c.paginaId)}>Ver na Biblioteca</LinkBiblioteca>
      </div>
    </li>
  );
}

function PrecoDeEntrada({ cartoes, abrir }: { cartoes: CartaoConcorrente[]; abrir: (c: CartaoConcorrente) => void }) {
  const comPreco = cartoes.filter((c) => c.menorPreco != null).sort((a, b) => a.menorPreco! - b.menorPreco!);
  const semPreco = cartoes.filter((c) => c.menorPreco == null).length;
  const maior = Math.max(1, ...comPreco.map((c) => c.menorPreco!));
  if (!comPreco.length) return <ChartCard title="Preço de entrada" subtitle="Menor preço citado nos anúncios de cada rede"><ChartEmpty>Nenhum anúncio com preço nesta seleção.</ChartEmpty></ChartCard>;
  const menor = comPreco[0];
  return (
    <ChartCard title="Preço de entrada" subtitle="Menor preço citado nos anúncios de cada rede"
      headline={<div className="grid grid-cols-2 gap-4">
        <HeadlineStat label="Menor entrada anunciada" value={reais(menor.menorPreco)} swatch={<span className="h-2 w-2 rounded-full bg-destructive" />} />
        <HeadlineStat label="Quem anuncia" value={comPreco.filter((c) => c.menorPreco === menor.menorPreco).map((c) => c.rede).join(", ")} swatch={<span className="h-2 w-2 rounded-full bg-foreground/40" />} />
      </div>}>
      <ul className="space-y-2">
        {comPreco.map((c) => (
          <li key={c.rede}>
            <button type="button" onClick={() => abrir(c)} className="grid w-full grid-cols-[7rem_1fr_5.5rem] items-center gap-3 rounded-md px-1 py-0.5 text-left hover:bg-secondary/60" title={`Ver os anúncios de ${c.rede}`}>
              <span className="truncate text-[12.5px] text-foreground">{c.rede}</span>
              <span className="h-2.5 rounded-full bg-secondary"><span className="block h-full rounded-full bg-destructive" style={{ width: `${Math.max((c.menorPreco! / maior) * 100, 3)}%` }} /></span>
              <span className="text-right font-display text-base font-semibold tabular-nums text-foreground">{reais(c.menorPreco)}</span>
            </button>
          </li>))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">O menor valor em reais que aparece no texto de cada rede (primeiro mês, plano ou mensalidade; valores abaixo de R$ 5 ficam de fora).{semPreco ? ` ${semPreco} ${semPreco === 1 ? "rede não cita" : "redes não citam"} preço.` : ""} Clique numa rede para ver os anúncios.</p>
    </ChartCard>
  );
}

function TipoDeOferta({ cartoes, abrir }: { cartoes: CartaoConcorrente[]; abrir: (c: CartaoConcorrente, t: TipoOferta) => void }) {
  const linhas = cartoes.filter((c) => TIPOS.some((t) => c.ofertas[t])).sort((a, b) => b.n - a.n);
  if (!linhas.length) return <ChartCard title="Tipo de oferta por rede" subtitle="Anúncios ativos com cada tipo de oferta"><ChartEmpty>Nenhuma oferta reconhecida nesta seleção.</ChartEmpty></ChartCard>;
  const maior = Math.max(1, ...linhas.flatMap((c) => TIPOS.map((t) => c.ofertas[t] ?? 0)));
  const total = Object.fromEntries(TIPOS.map((t) => [t, linhas.reduce((s, c) => s + (c.ofertas[t] ?? 0), 0)])) as Record<TipoOferta, number>;
  const top = [...TIPOS].sort((a, b) => total[b] - total[a])[0];
  return (
    <ChartCard title="Tipo de oferta por rede" subtitle="Anúncios ativos com cada tipo de oferta"
      headline={<div className="grid grid-cols-2 gap-4">
        <HeadlineStat label="Oferta mais usada" value={ROTULO_OFERTA[top]} swatch={<span className="h-2 w-2 rounded-full bg-primary" />} />
        <HeadlineStat label="Anúncios com ela" value={String(total[top])} swatch={<span className="h-2 w-2 rounded-full bg-foreground/40" />} />
      </div>}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] table-fixed border-separate border-spacing-1">
          <caption className="sr-only">Quantos anúncios de cada rede usam cada tipo de oferta</caption>
          <thead><tr><td className="w-24" />{TIPOS.map((t) => <th key={t} scope="col" className="pb-1 text-center text-[11px] font-medium text-muted-foreground">{ROTULO_OFERTA[t]}</th>)}</tr></thead>
          <tbody>
            {linhas.map((c) => (
              <tr key={c.rede}>
                <th scope="row" className="truncate pr-2 text-left text-[11px] font-medium text-muted-foreground">{c.rede}</th>
                {TIPOS.map((t) => {
                  const n = c.ofertas[t] ?? 0;
                  const alfa = n ? 0.12 + 0.78 * (n / maior) : 0;
                  return (
                    <td key={t} className="p-0">
                      {n ? <button type="button" onClick={() => abrir(c, t)} title={`${c.rede}: ${n} ${n === 1 ? "anúncio" : "anúncios"} com ${ROTULO_OFERTA[t].toLowerCase()}`} className="flex h-11 w-full items-center justify-center rounded-md text-sm font-semibold tabular-nums" style={{ background: `hsl(350 83% 42% / ${alfa})`, color: alfa > 0.5 ? "white" : "hsl(222 25% 14%)" }}>{n}</button>
                        : <div className="h-11 rounded-md bg-secondary/40" />}
                    </td>);
                })}
              </tr>))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Quanto mais vermelho, mais anúncios da rede com essa oferta. O tipo é lido pelo texto do anúncio com regras fixas: alguns anúncios ficam sem tipo. Clique num quadrado para ver os anúncios.</p>
    </ChartCard>
  );
}

function EditarPaginas({ paginas, salvar }: { paginas: PaginaMonitorada[]; salvar: (p: PaginaMonitorada[]) => Promise<void> }) {
  const [lista, setLista] = useState(paginas);
  const [nome, setNome] = useState("");
  const [praca, setPraca] = useState<Praca>("df");
  const [estado, setEstado] = useState("");
  const mudou = JSON.stringify(lista) !== JSON.stringify(paginas);
  return (
    <details className="card-surface p-4 text-[12.5px]">
      <summary className="cursor-pointer text-sm font-semibold text-foreground">Páginas monitoradas ({paginas.length})</summary>
      <p className="mt-1 text-xs text-muted-foreground">O nome da página como aparece na Biblioteca de Anúncios da Meta. As mudanças valem na próxima leitura (toda terça de manhã).</p>
      <ul className="mt-2 divide-y">
        {lista.map((p) => (
          <li key={p.nome} className="flex items-center justify-between gap-2 py-1">
            <span className="text-foreground">{p.nome} <span className="text-muted-foreground">· {ROTULO_PRACA[p.praca]}</span></span>
            <button type="button" aria-label={`Tirar ${p.nome}`} onClick={() => setLista((l) => l.filter((x) => x.nome !== p.nome))} className="grid h-7 w-7 place-items-center rounded hover:bg-muted"><X className="h-3.5 w-3.5" aria-hidden /></button>
          </li>))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da página (ex.: Bluefit Setor Bueno T8)" className="h-8 min-w-[16rem] flex-1 rounded-md border px-2" />
        <select aria-label="Praça" value={praca} onChange={(e) => setPraca(e.target.value as Praca)} className="h-8 rounded-md border bg-white px-2">
          {(Object.keys(ROTULO_PRACA) as Praca[]).map((p) => <option key={p} value={p}>{ROTULO_PRACA[p]}</option>)}
        </select>
        <Button size="sm" variant="outline" disabled={!nome.trim()} onClick={() => { setLista((l) => [...l, { nome: nome.trim(), praca }]); setNome(""); }}><Plus className="mr-1 h-3.5 w-3.5" aria-hidden />Acrescentar</Button>
        <Button size="sm" disabled={!mudou || estado === "salvando"} onClick={async () => { setEstado("salvando"); try { await salvar(lista); setEstado("salvo"); } catch (e) { setEstado((e as Error).message); } }}>Salvar a lista</Button>
        {estado && estado !== "salvando" && <span className="text-[11px] text-muted-foreground">{estado === "salvo" ? "Salvo" : estado}</span>}
      </div>
    </details>
  );
}

export function ConcorrenciaTab() {
  const [res, setRes] = useState<RespostaConcorrencia | null>(null);
  const [erro, setErro] = useState("");
  const [praca, setPraca] = useState<Praca | null>(null);
  const [soNovos, setSoNovos] = useState(false);
  const [ordem, setOrdem] = useState<OrdemConcorrentes>("anuncios");
  const [foco, setFoco] = useState<{ titulo: string; anuncios: AnuncioConcorrente[] } | null>(null);
  const focoRef = useRef<HTMLElement>(null);
  const carregar = () => authFetch(`${API_BASE}/instagram?concorrencia=1`).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "Não consegui carregar agora."); setRes(j); }).catch((e) => setErro((e as Error).message));
  useEffect(() => { void carregar(); }, []);
  const todos = res?.anuncios ?? [];
  const vistos = useMemo(() => filtrarAnuncios(todos, praca, soNovos), [todos, praca, soNovos]);
  const cartoes = useMemo(() => ordenarCartoes(cartoesDaConcorrencia(vistos), ordem), [vistos, ordem]);
  const resumo = useMemo(() => resumoDaConcorrencia(vistos), [vistos]);
  const destaques = useMemo(() => anunciosEmDestaque(vistos), [vistos]);
  const pracas = useMemo(() => pracasPresentes(todos), [todos]);
  useEffect(() => { setFoco(null); }, [praca, soNovos]);
  useEffect(() => { if (foco) focoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [foco]);
  const salvar = async (paginas: PaginaMonitorada[]) => {
    const r = await authFetch(`${API_BASE}/instagram?concorrencia=1`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paginas }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Não consegui salvar.");
    setRes((x) => (x ? { ...x, paginas: j.paginas } : x));
  };

  if (erro) return <p role="alert" className="card-surface p-4 text-sm text-red-700">{erro}</p>;
  if (!res) return <p className="card-surface p-4 text-sm text-muted-foreground">Carregando…</p>;
  const leitura = res.em ? `Última leitura: ${new Date(res.em).toLocaleDateString("pt-BR")}` : "A primeira leitura ainda não aconteceu";
  const maior = Math.max(1, ...cartoes.map((c) => c.n));
  // cada número do topo leva à parte da tela que o detalha (pedido do dono, 29/11/2026)
  const abrirLista = (titulo: string, anuncios: AnuncioConcorrente[]) => setFoco({ titulo, anuncios });
  const itens: ItemKpi[] = [
    { id: "anuncios", rotulo: "Anúncios no ar", valor: String(resumo.anuncios), icone: <Megaphone className="h-3.5 w-3.5" aria-hidden />, detalhe: `${resumo.paginas} ${resumo.paginas === 1 ? "página" : "páginas"}`, aoClicar: () => rolarPara("conc-redes"), dicaClique: "Ver por rede" },
    { id: "redes", rotulo: "Redes anunciando", valor: String(resumo.redes), icone: <Store className="h-3.5 w-3.5" aria-hidden />, detalhe: praca ? ROTULO_PRACA[praca] : "Todas as praças e nacional", aoClicar: () => rolarPara("conc-redes"), dicaClique: "Ver as redes" },
    { id: "inauguracoes", rotulo: "Inaugurações", valor: String(resumo.inauguracoes), icone: <Flag className="h-3.5 w-3.5" aria-hidden />, detalhe: "Anunciadas nas nossas praças", aoClicar: () => abrirLista("Inaugurações anunciadas nas nossas praças", vistos.filter((a) => a.inauguracao && a.praca !== "nacional")), dicaClique: "Ver as inaugurações" },
    { id: "entrada", rotulo: "Menor entrada", valor: reais(resumo.menorEntrada), icone: <Tag className="h-3.5 w-3.5" aria-hidden />, detalhe: resumo.redesNoMenor.length ? resumo.redesNoMenor.join(", ") : "Nenhum anúncio com preço", aoClicar: () => abrirLista(`Anúncios com entrada de ${reais(resumo.menorEntrada)}`, vistos.filter((a) => resumo.menorEntrada != null && menorPrecoDoAnuncio(a) === resumo.menorEntrada)), dicaClique: "Ver os anúncios" },
    { id: "novos", rotulo: "Novos na semana", valor: String(resumo.novos), icone: <Sparkles className="h-3.5 w-3.5" aria-hidden />, detalhe: "Desde a leitura anterior", aoClicar: () => abrirLista("Anúncios novos na semana", vistos.filter((a) => a.novo)), dicaClique: "Ver os novos" },
  ];
  const abrirRede = (c: CartaoConcorrente) => setFoco({ titulo: `Anúncios de ${c.rede}`, anuncios: c.anuncios });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Anúncios ativos das redes concorrentes no Facebook e no Instagram, lidos na Biblioteca de Anúncios da Meta toda terça de manhã. {leitura}.</p>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Praça" className="inline-flex max-w-full overflow-x-auto rounded-full border border-border bg-white p-0.5">
            {[null, ...pracas].map((p) => (
              <button key={p ?? "todas"} type="button" aria-pressed={praca === p} onClick={() => setPraca(p)} className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors", praca === p ? "bg-foreground text-white" : "text-muted-foreground hover:text-foreground")}>{p ? ROTULO_PRACA[p] : "Todas"}</button>))}
          </div>
          <button type="button" aria-pressed={soNovos} onClick={() => setSoNovos((x) => !x)} className={cn("inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-medium transition-colors", soNovos ? "bg-foreground text-white" : "bg-white text-muted-foreground hover:text-foreground")}><Sparkles className="h-3 w-3" aria-hidden />Só novos</button>
        </div>
      </div>

      {res.em && <>
        <FaixaKpi itens={itens} rotulo="Números dos anúncios das concorrentes" />

        <section id="conc-redes" aria-label="Concorrentes" className="scroll-mt-4 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">Concorrentes</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">{praca ? ROTULO_PRACA[praca] : "Todas as praças e campanhas nacionais"} • {leitura.toLowerCase()}</p>
            </div>
            <div role="group" aria-label="Ordenar as redes por" className="inline-flex max-w-full overflow-x-auto rounded-full border border-border bg-white p-0.5">
              {(Object.keys(ROTULO_ORDEM_CONCORRENTES) as OrdemConcorrentes[]).map((o) => (
                <button key={o} type="button" aria-pressed={ordem === o} onClick={() => setOrdem(o)} className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors", ordem === o ? "bg-foreground text-white" : "text-muted-foreground hover:text-foreground")}>{ROTULO_ORDEM_CONCORRENTES[o]}</button>))}
            </div>
          </div>
          {cartoes.length
            ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cartoes.map((c) => <CartaoRede key={c.rede} c={c} maior={maior} abrir={() => abrirRede(c)} usuarioFoto={usuarioDaRede(res.instagram, c.rede)} />)}</ul>
            : <p className="card-surface p-4 text-sm text-muted-foreground">{soNovos ? "Nenhum anúncio novo nesta semana." : "Nenhum anúncio nesta praça."}</p>}
          <p className="text-xs text-muted-foreground">A barra de cada cartão compara a rede com a que mais anuncia. Páginas da marca e das unidades da mesma rede ficam juntas.</p>
        </section>

        {foco && (
          <section ref={focoRef} aria-label={foco.titulo} className="scroll-mt-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">{foco.titulo} <span className="font-normal text-muted-foreground">({foco.anuncios.length})</span></h3>
              <button type="button" onClick={() => setFoco(null)} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"><X className="h-3.5 w-3.5" aria-hidden />Fechar</button>
            </div>
            {foco.anuncios.length
              ? <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{foco.anuncios.map((a, i) => <CartaoAnuncio key={`${a.pagina}-${i}`} a={a} />)}</ul>
              : <p className="card-surface p-4 text-sm text-muted-foreground">Nenhum anúncio nesta seleção.</p>}
          </section>)}

        <div className="grid items-start gap-6 xl:grid-cols-2">
          <PrecoDeEntrada cartoes={cartoes} abrir={(c) => setFoco({ titulo: `Anúncios de ${c.rede} com preço`, anuncios: c.anuncios.filter((a) => menorPrecoDoAnuncio(a) != null) })} />
          <TipoDeOferta cartoes={cartoes} abrir={(c, t) => setFoco({ titulo: `${c.rede}: ${ROTULO_OFERTA[t].toLowerCase()}`, anuncios: c.anuncios.filter((a) => ofertasDoTexto(`${a.titulo ?? ""} ${a.texto}`).includes(t)) })} />
        </div>

        {destaques.length > 0 && (
          <section aria-label="Anúncios em destaque" className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Anúncios em destaque</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">Inaugurações nas nossas praças primeiro, depois os anúncios mais recentes com preço (um por rede)</p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{destaques.map((a, i) => <CartaoAnuncio key={`${a.pagina}-${i}`} a={a} />)}</ul>
          </section>)}
      </>}

      <ConcorrenciaInstagram dados={res.instagram} praca={praca} />

      {res.podeEditar && res.paginas && <EditarPaginas paginas={res.paginas} salvar={salvar} />}
      <p className="text-[11px] text-muted-foreground">Só o texto público dos anúncios ativos, até 15 por página; nada de quem curtiu ou comentou. Versões repetidas do mesmo anúncio aparecem uma vez. O link "ver o anúncio original" abre a Biblioteca de Anúncios da Meta, com a imagem ou o vídeo; ele aparece a partir da leitura de 1º/12/2026. Fonte: Biblioteca de Anúncios da Meta. No Instagram, só o que o perfil mostra a qualquer visitante (seguidores, legendas e totais de curtidas e comentários dos posts recentes); nada de quem curtiu ou comentou.</p>
    </div>
  );
}
