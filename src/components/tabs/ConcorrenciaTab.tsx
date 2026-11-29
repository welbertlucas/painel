// Marketing > Concorrência: o que as grandes redes estão anunciando (Biblioteca de Anúncios da Meta, lida toda terça). Pedido do dono, 29/11/2026.
// Dono e Master veem tudo; unidades, as campanhas nacionais e a própria praça. Só o dono troca a lista de páginas monitoradas.
import { useEffect, useMemo, useState } from "react";
import { Megaphone, Plus, Store, X } from "lucide-react";
import { API_BASE, authFetch } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { type AnuncioConcorrente, type PaginaMonitorada, type Praca, type RespostaConcorrencia, ROTULO_PRACA, blocosDaConcorrencia, pedacosComPreco } from "@/lib/concorrencia";

const dataCurta = (d: string | null) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "");

function CartaoAnuncio({ a, mostrarPagina = true }: { a: AnuncioConcorrente; mostrarPagina?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const longo = a.texto.length > 260;
  const texto = aberto || !longo ? a.texto : `${a.texto.slice(0, 260)}…`;
  return (
    <div className="rounded-xl border bg-white p-3 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
        {mostrarPagina && <span className="font-medium text-foreground">{a.pagina}</span>}
        {a.desde && <span>no ar desde {dataCurta(a.desde)}</span>}
        {a.versoes > 1 && <span>· {a.versoes} versões</span>}
        {a.novo && <span className="rounded bg-primary/10 px-1.5 py-0.5 font-medium text-primary">nova nesta semana</span>}
      </div>
      {a.titulo && <p className="mt-1 font-medium text-foreground">{a.titulo}</p>}
      <p className="mt-1 whitespace-pre-line text-foreground/90">{pedacosComPreco(texto).map((p, i) => (p.preco ? <mark key={i} className="rounded bg-warning/15 px-0.5 font-semibold text-foreground">{p.t}</mark> : <span key={i}>{p.t}</span>))}</p>
      {longo && <button type="button" onClick={() => setAberto((x) => !x)} className="mt-1 text-[11px] font-medium underline underline-offset-2">{aberto ? "mostrar menos" : "ler tudo"}</button>}
    </div>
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
  const carregar = () => authFetch(`${API_BASE}/instagram?concorrencia=1`).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "Não consegui carregar agora."); setRes(j); }).catch((e) => setErro((e as Error).message));
  useEffect(() => { void carregar(); }, []);
  const blocos = useMemo(() => (res ? blocosDaConcorrencia(res.anuncios) : null), [res]);
  const salvar = async (paginas: PaginaMonitorada[]) => {
    const r = await authFetch(`${API_BASE}/instagram?concorrencia=1`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paginas }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "Não consegui salvar.");
    setRes((x) => (x ? { ...x, paginas: j.paginas } : x));
  };

  if (erro) return <p role="alert" className="card-surface p-4 text-sm text-red-700">{erro}</p>;
  if (!res || !blocos) return <p className="card-surface p-4 text-sm text-muted-foreground">Carregando…</p>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Anúncios ativos das grandes redes no Facebook e no Instagram, lidos na Biblioteca de Anúncios da Meta (pública) toda terça de manhã.
        {res.em ? ` Última leitura: ${new Date(res.em).toLocaleDateString("pt-BR")}.` : " A primeira leitura ainda não aconteceu."} Os preços aparecem destacados.
      </p>
      {res.em && <>
        <section className="card-surface p-4" aria-labelledby="t-inauguracoes">
          <div className="flex items-center gap-2"><Store className="h-4 w-4 text-primary" aria-hidden /><h3 id="t-inauguracoes" className="text-sm font-semibold text-foreground">Inaugurações anunciadas nas nossas praças</h3></div>
          {blocos.inauguracoes.length ? <div className="mt-3 grid gap-2 lg:grid-cols-2">{blocos.inauguracoes.map((a, i) => <div key={i}><p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{ROTULO_PRACA[a.praca]}</p><CartaoAnuncio a={a} /></div>)}</div>
            : <p className="mt-2 text-sm text-muted-foreground">Nenhuma inauguração anunciada nas nossas praças nesta semana.</p>}
          {blocos.inauguracoesFora > 0 && <p className="mt-2 text-[11px] text-muted-foreground">Mais {blocos.inauguracoesFora} {blocos.inauguracoesFora === 1 ? "inauguração anunciada" : "inaugurações anunciadas"} em outras cidades (nas campanhas nacionais não entram).</p>}
        </section>
        {blocos.locais.map((b) => (
          <section key={b.praca} className="card-surface p-4" aria-label={`Promoções locais em ${ROTULO_PRACA[b.praca]}`}>
            <h3 className="text-sm font-semibold text-foreground">Promoções locais · {ROTULO_PRACA[b.praca]}</h3>
            <div className="mt-3 grid gap-2 lg:grid-cols-2">{b.anuncios.map((a, i) => <CartaoAnuncio key={i} a={a} />)}</div>
          </section>))}
        <section className="card-surface p-4" aria-labelledby="t-nacionais">
          <div className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" aria-hidden /><h3 id="t-nacionais" className="text-sm font-semibold text-foreground">Campanhas nacionais</h3></div>
          {blocos.nacionais.length ? blocos.nacionais.map((g) => (
            <div key={g.rede} className="mt-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.rede}</p>
              <div className="mt-1 grid gap-2 lg:grid-cols-2">{g.anuncios.slice(0, 4).map((a, i) => <CartaoAnuncio key={i} a={a} mostrarPagina={false} />)}</div>
              {g.anuncios.length > 4 && <p className="mt-1 text-[11px] text-muted-foreground">e mais {g.anuncios.length - 4} anúncios diferentes desta rede.</p>}
            </div>)) : <p className="mt-2 text-sm text-muted-foreground">Nenhuma campanha nacional ativa nesta semana.</p>}
        </section>
      </>}
      {res.podeEditar && res.paginas && <EditarPaginas paginas={res.paginas} salvar={salvar} />}
      <p className="text-[11px] text-muted-foreground">Só o texto público dos anúncios ativos, até 15 por página; nada de quem curtiu ou comentou. Versões repetidas do mesmo anúncio aparecem uma vez. Fonte: Biblioteca de Anúncios da Meta, lida pela Apify.</p>
    </div>
  );
}
