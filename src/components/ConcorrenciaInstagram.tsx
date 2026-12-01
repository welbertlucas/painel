// Marketing > Concorrência > "No Instagram": os perfis das redes concorrentes no mesmo molde da aba Instagram (faixa de números, um cartão
// por conta com o @, seguidores em destaque e os números embaixo) e as ofertas mais recentes. Lido toda terça (server/instagramConcorrentes.js).
// Pedido do dono, 30/11/2026: seguir o layout das abas Instagram e Influenciadores.
import { useEffect, useMemo, useState } from "react";
import { Heart, Megaphone, MessageCircle, Percent, Repeat, Users } from "lucide-react";
import { ChartCard, ChartEmpty } from "@/components/ChartCard";
import { Delta, FaixaKpi, type ItemKpi, rolarPara } from "@/components/FaixaKpi";
import { situacaoDoUltimoPost } from "@/components/instagram/CartaoDaConta";
import { Avatar } from "@/components/instagram/Midia";
import { cn } from "@/lib/utils";
import { type Praca, ROTULO_PRACA } from "@/lib/concorrencia";
import {
  type InstagramConcorrencia, type OrdemInstagram, type PerfilConcorrente, type PostConcorrente, type ResumoDoPerfil, ROTULO_ORDEM_INSTAGRAM,
  filtrarPerfis, fotoDaConcorrente, linkDoPerfil, linkDoPost, ofertasRecentes, ordenarResumos, porcento, resumoDoPerfil, temFoto,
} from "@/lib/instagramConcorrentes";

const int = (n: number | null | undefined) => (n == null ? "—" : Math.round(n).toLocaleString("pt-BR"));
const umaCasa = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const ROTULO_TIPO: Record<PostConcorrente["tipo"], string> = { foto: "Foto", video: "Vídeo", carrossel: "Carrossel" };
/** Rede e praça embaixo do @; nos perfis locais, o nome do perfil (várias unidades da mesma rede). */
const quemE = (p: PerfilConcorrente) => `${p.praca !== "nacional" && p.nome ? p.nome : p.rede} · ${ROTULO_PRACA[p.praca]}`;

function Numero({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11px] text-muted-foreground">{rotulo}</p>
      <p className="mt-0.5 font-display text-xl font-semibold leading-none tabular-nums text-foreground">{valor}</p>
    </div>
  );
}

function ArrobaComLink({ usuario }: { usuario: string }) {
  const href = linkDoPerfil(usuario);
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" title={`@${usuario}`} className="block truncate text-sm font-semibold text-foreground underline-offset-2 hover:underline">@{usuario}</a>
    : <p className="truncate text-sm font-semibold text-foreground">@{usuario}</p>;
}

/** Foto de perfil guardada do @ (null enquanto carrega ou quando não há): os cartões mostram a inicial até chegar. */
export function useFotoConcorrente(usuario: string | null) {
  const [foto, setFoto] = useState<string | null>(null);
  useEffect(() => {
    setFoto(null);
    if (!usuario) return;
    let vivo = true;
    fotoDaConcorrente(usuario).then((u) => vivo && setFoto(u));
    return () => { vivo = false; };
  }, [usuario]);
  return foto;
}

/** Um perfil concorrente: inicial, @, rede e praça, situação do último post, seguidores com a variação da semana e os números dos posts recentes. */
function CartaoDoPerfil({ r, comFoto }: { r: ResumoDoPerfil; comFoto: boolean }) {
  const sit = situacaoDoUltimoPost(r.diasDesdeUltimo);
  const foto = useFotoConcorrente(comFoto ? r.perfil.usuario : null);
  return (
    <li className="card-surface flex min-w-0 flex-col gap-4 p-4">
      <div className="flex items-start gap-3">
        <Avatar foto={foto} nome={r.perfil.rede} />
        <div className="min-w-0 flex-1">
          <ArrobaComLink usuario={r.perfil.usuario} />
          <p title={quemE(r.perfil)} className="truncate text-xs text-muted-foreground">{quemE(r.perfil)}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", sit.alerta ? "bg-destructive/10 text-destructive" : "bg-secondary text-muted-foreground")}>{sit.texto}</span>
      </div>
      <div className="min-w-0">
        <p className="font-display text-[2rem] font-semibold leading-none tracking-tight tabular-nums text-foreground">{int(r.seguidores)}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">seguidores <Delta valor={r.variacao} titulo="Variação de seguidores desde a leitura anterior" semHistorico="" /></p>
      </div>
      <div className="grid grid-cols-4 gap-2 border-t border-border pt-3">
        <Numero rotulo="Posts/semana" valor={umaCasa(r.postsPorSemana)} />
        <Numero rotulo="Engajamento" valor={porcento(r.engajamento)} />
        <Numero rotulo="Interações/post" valor={int(r.interacoesPorPost)} />
        <Numero rotulo="Ofertas" valor={`${r.ofertas}/${r.analisados}`} />
      </div>
    </li>
  );
}

function CartaoNaoLido({ p, comFoto }: { p: PerfilConcorrente; comFoto: boolean }) {
  const foto = useFotoConcorrente(comFoto ? p.usuario : null);
  return (
    <li className="card-surface flex min-w-0 flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <Avatar foto={foto} nome={p.rede} />
        <div className="min-w-0 flex-1">
          <ArrobaComLink usuario={p.usuario} />
          <p className="truncate text-xs text-muted-foreground">{quemE(p)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Não lido</span>
      </div>
      <p className="text-xs text-muted-foreground">Não deu para ler nesta semana ({p.erro}).</p>
    </li>
  );
}

/** As ofertas mais recentes: um cartão por perfil, no estilo dos posts em destaque (sem imagem: só a legenda), levando ao post no Instagram. */
function OfertasNoInstagram({ ofertas }: { ofertas: { perfil: PerfilConcorrente; post: PostConcorrente }[] }) {
  return (
    <ChartCard title="Ofertas no Instagram" subtitle="O post de oferta mais recente de cada perfil, nas últimas duas semanas">
      <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ofertas.map(({ perfil, post }) => (
          <li key={perfil.usuario} className="min-w-0">
            <a href={linkDoPost(post.codigo) ?? undefined} target="_blank" rel="noopener noreferrer" className="flex h-full flex-col gap-2 rounded-xl border border-border bg-card p-3 transition-colors hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <p className="truncate text-xs text-muted-foreground"><span className="font-medium text-foreground">@{perfil.usuario}</span> · {dataCurta(post.data)} · {ROTULO_TIPO[post.tipo]}</p>
              <p className="line-clamp-5 whitespace-pre-line text-[12.5px] text-foreground/90">{post.legenda}</p>
              <p className="mt-auto flex flex-wrap gap-x-3 text-xs tabular-nums text-foreground">
                <span className="inline-flex items-center gap-1" title="Curtidas"><Heart className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />{post.curtidas == null ? "ocultas" : int(post.curtidas)}</span>
                <span className="inline-flex items-center gap-1" title="Comentários"><MessageCircle className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />{int(post.comentarios)}</span>
              </p>
            </a>
          </li>))}
      </ol>
    </ChartCard>
  );
}

export function ConcorrenciaInstagram({ dados, praca }: { dados: InstagramConcorrencia | null | undefined; praca: Praca | null }) {
  const [ordem, setOrdem] = useState<OrdemInstagram>("seguidores");
  const agora = dados?.em ? Date.parse(dados.em) : Date.now();
  const perfis = useMemo(() => filtrarPerfis(dados?.perfis ?? [], praca), [dados, praca]);
  const lidos = useMemo(() => ordenarResumos(perfis.filter((p) => !p.erro).map((p) => resumoDoPerfil(p, agora)), ordem), [perfis, agora, ordem]);
  const falhas = perfis.filter((p) => p.erro);
  const ofertas = useMemo(() => ofertasRecentes(lidos, agora), [lidos, agora]);
  const leitura = dados?.em ? ` • lido em ${new Date(dados.em).toLocaleDateString("pt-BR")}` : "";

  const melhor = (f: (r: ResumoDoPerfil) => number | null) => lidos.reduce<ResumoDoPerfil | null>((m, r) => (f(r) != null && (!m || f(r)! > f(m)!) ? r : m), null);
  const maisEngaja = melhor((r) => r.engajamento), maisPosta = melhor((r) => r.postsPorSemana);
  const ofertasTotal = lidos.reduce((s, r) => s + r.ofertas, 0), analisados = lidos.reduce((s, r) => s + r.analisados, 0);
  const parados = lidos.filter((r) => situacaoDoUltimoPost(r.diasDesdeUltimo).alerta).length;
  const verCartoes = () => rolarPara("conc-instagram-perfis");
  const itens: ItemKpi[] = [
    { id: "ig-perfis", rotulo: "Perfis acompanhados", valor: int(lidos.length), icone: <Users className="h-3.5 w-3.5" aria-hidden />, detalhe: parados ? `${parados} sem postar há mais de 7 dias` : "Todos postaram na última semana", aoClicar: verCartoes, dicaClique: "Ver os perfis" },
    { id: "ig-engajamento", rotulo: "Maior engajamento", valor: porcento(maisEngaja?.engajamento ?? null), icone: <Percent className="h-3.5 w-3.5" aria-hidden />, detalhe: maisEngaja ? `@${maisEngaja.perfil.usuario}` : "—", aoClicar: () => { setOrdem("engajamento"); verCartoes(); }, dicaClique: "Ordenar por engajamento" },
    { id: "ig-frequencia", rotulo: "Quem mais posta", valor: umaCasa(maisPosta?.postsPorSemana ?? null), icone: <Repeat className="h-3.5 w-3.5" aria-hidden />, detalhe: maisPosta ? `posts por semana · @${maisPosta.perfil.usuario}` : "—", aoClicar: () => { setOrdem("frequencia"); verCartoes(); }, dicaClique: "Ordenar por posts por semana" },
    { id: "ig-ofertas", rotulo: "Posts de oferta", valor: analisados ? `${Math.round((ofertasTotal / analisados) * 100)}%` : "—", icone: <Megaphone className="h-3.5 w-3.5" aria-hidden />, detalhe: `${ofertasTotal} de ${analisados} posts recentes`, aoClicar: () => rolarPara("conc-instagram-ofertas"), dicaClique: "Ver as ofertas" },
  ];

  return (
    <section id="conc-instagram" aria-label="Concorrentes no Instagram" className="scroll-mt-4 space-y-6">
      {!dados?.em
        ? <ChartCard title="No Instagram" subtitle="Perfis públicos das redes concorrentes"><ChartEmpty>A primeira leitura do Instagram acontece na terça de manhã.</ChartEmpty></ChartCard>
        : !perfis.length
          ? <ChartCard title="No Instagram" subtitle={praca ? ROTULO_PRACA[praca] : "Perfis públicos das redes concorrentes"}><ChartEmpty>Nenhum perfil acompanhado nesta praça.</ChartEmpty></ChartCard>
          : <>
            {lidos.length > 0 && <FaixaKpi itens={itens} rotulo="Números do Instagram das concorrentes" />}

            <div id="conc-instagram-perfis" className="scroll-mt-4 space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-foreground">No Instagram</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{praca ? ROTULO_PRACA[praca] : "Perfis das redes e das unidades nas nossas praças"} • 12 posts mais recentes{leitura}</p>
                </div>
                {lidos.length > 1 && (
                  <div role="group" aria-label="Ordenar os perfis por" className="inline-flex max-w-full overflow-x-auto rounded-full border border-border bg-white p-0.5">
                    {(Object.keys(ROTULO_ORDEM_INSTAGRAM) as OrdemInstagram[]).map((o) => (
                      <button key={o} type="button" aria-pressed={ordem === o} onClick={() => setOrdem(o)} className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", ordem === o ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{ROTULO_ORDEM_INSTAGRAM[o]}</button>))}
                  </div>)}
              </div>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {lidos.map((r) => <CartaoDoPerfil key={r.perfil.usuario} r={r} comFoto={temFoto(dados, r.perfil.usuario)} />)}
                {falhas.map((p) => <CartaoNaoLido key={p.usuario} p={p} comFoto={temFoto(dados, p.usuario)} />)}
              </ul>
              <p className="text-xs text-muted-foreground">Contas pelos 12 posts mais recentes de cada perfil. Engajamento é a mediana de curtidas mais comentários de cada post, dividida pelos seguidores: serve para comparar perfis grandes e pequenos. Ofertas são os posts que citam preço, desconto, matrícula ou campanha (Black Friday e parecidas), lidos pela legenda com regras fixas. Em vermelho, o perfil que ficou mais de 7 dias sem postar.</p>
            </div>

            {ofertas.length > 0 && <div id="conc-instagram-ofertas" className="scroll-mt-4"><OfertasNoInstagram ofertas={ofertas} /></div>}
          </>}
    </section>
  );
}
