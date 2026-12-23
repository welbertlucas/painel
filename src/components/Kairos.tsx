// Kairós, o assistente do Atlas: botão no canto da tela que abre uma conversa. Responde com os textos da Central de ajuda
// (src/lib/kairos.ts, no navegador, sem custo). Com a chave da IA ligada no servidor (server/kairosIA.js), ele também responde perguntas
// sobre os números do painel. O que ele não souber vai para o dono ler (POST /api/ajuda).
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, RotateCcw, SendHorizontal, X } from "lucide-react";
import foto from "@/assets/kairos.webp";
import { artigosPara } from "@/data/ajuda";
import { nomeDaTela } from "@/components/nav";
import { API_BASE, authFetch, ehDono, podeEditarObras, podeVerDocumentos, podeVerEscalas, podeVerJuridico, podeVerQualidade, podeVerRoyalties } from "@/lib/auth";
import { prepararTrechos, responder, SAUDACAO, SUGESTOES, type RespostaKairos } from "@/lib/kairos";
import { cn } from "@/lib/utils";

const VISTO = "atlas-kairos-visto";
const SUGESTAO_NUMEROS = "Como foi o faturamento deste mês?";

type RespostaIA = { texto?: string; meses?: { mes: string; emAndamento: boolean }[]; ajuda?: boolean; consultou?: boolean; limite?: boolean; semChave?: boolean; falhou?: boolean };

/** Rodapé da resposta com número: de onde veio e de que mês. */
export function fonteDaResposta(meses: RespostaIA["meses"] = []) {
  if (!meses.length) return "";
  const nomes = meses.map((m) => `${m.mes.slice(5)}/${m.mes.slice(0, 4)}${m.emAndamento ? " (parcial)" : ""}`);
  return `Números do Atlas (EVO e WeHelp) · ${nomes.length > 3 ? `${nomes[0]} a ${nomes[nomes.length - 1]}` : nomes.join(", ")}`;
}

/** `pergunta`: a pergunta que a resposta atende (para anotar quando não ajudou); `avaliada`: a pessoa já disse se ajudou. `aviso`: fala simples do Kairós. */
type Mensagem = { de: "pessoa"; texto: string } | { de: "kairos"; resposta: RespostaKairos | null; pergunta?: string; avaliada?: boolean } | { de: "aviso"; texto: string }
  | { de: "numeros"; texto: string; fonte: string; pergunta: string };
const INICIO: Mensagem[] = [{ de: "kairos", resposta: null }];
const anotar = (pergunta: string, motivo?: "nao-ajudou") =>
  void authFetch(`${API_BASE}/ajuda`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ semResposta: pergunta, ...(motivo ? { motivo } : {}) }) }).catch(() => undefined);

/** A foto do Kairós (o deus do momento certo como estátua de mármore branco sorrindo, com o relógio vermelho do Atlas; imagem enviada pelo dono), num círculo com a borda vermelha do Atlas. */
function Marca({ className }: { className?: string }) {
  return <img src={foto} alt="" aria-hidden className={cn("shrink-0 rounded-full object-cover ring-2 ring-primary", className)} />;
}

/** Uma resposta do Kairós: o trecho da ajuda, o botão da tela e outros artigos. */
function Resposta({ r, abrir }: { r: RespostaKairos | null; abrir: (destino: string) => void }) {
  if (!r) return <p>{SAUDACAO[0]}<br />{SAUDACAO[1]}</p>;
  if (r.vazia) return <p>Me conte o que você procura, por exemplo: “onde vejo a inadimplência?”.</p>;
  if (!r.principal) {
    return (
      <div className="space-y-2">
        <p>Ainda não sei responder isso. Anotei a sua pergunta para a equipe do Atlas completar a ajuda.</p>
        {r.outros.length > 0 && <Outros lista={r.outros} abrir={abrir} titulo="Talvez ajude:" />}
        <button type="button" onClick={() => abrir("ajuda")} className="text-[13px] font-medium text-primary-ink underline underline-offset-2">Abrir a Central de ajuda</button>
      </div>
    );
  }
  const { artigo, texto, tela } = r.principal;
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-line">{texto}</p>
      <div className="flex flex-wrap gap-1.5">
        {tela && (
          <button type="button" onClick={() => abrir(tela)} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[12px] font-medium text-primary-foreground hover:bg-primary/90">
            Abrir {nomeDaTela(tela)} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        )}
        <button type="button" onClick={() => abrir(`ajuda/${artigo.id}`)} className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-3 py-1 text-[12px] font-medium hover:bg-muted">
          <BookOpen className="h-3.5 w-3.5" aria-hidden /> {artigo.titulo}
        </button>
      </div>
      {r.outros.length > 0 && <Outros lista={r.outros} abrir={abrir} titulo="Veja também:" />}
    </div>
  );
}

function Outros({ lista, abrir, titulo }: { lista: RespostaKairos["outros"]; abrir: (destino: string) => void; titulo: string }) {
  return (
    <div className="text-[12px] text-muted-foreground">
      {titulo}{" "}
      {lista.map((a, i) => (
        <span key={a.id}>{i > 0 && " · "}<button type="button" onClick={() => abrir(`ajuda/${a.id}`)} className="font-medium text-foreground underline underline-offset-2 hover:text-primary-ink">{a.titulo}</button></span>
      ))}
    </div>
  );
}

/** Ícone do botão: balão de conversa branco com um sorriso no vermelho do Atlas (no molde dos chats de atendimento). */
function BalaoSorrindo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className="h-6 w-6">
      <path d="M9 6.5h14a4.5 4.5 0 0 1 4.5 4.5v9.5a4.5 4.5 0 0 1-4.5 4.5h-1.2l.9 3.8-5-3.8H9a4.5 4.5 0 0 1-4.5-4.5V11A4.5 4.5 0 0 1 9 6.5Z" fill="white" />
      <path d="M11.8 16.2q4.2 3.6 8.4 0" stroke="hsl(var(--primary))" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Kairos({ onAbrirTela }: { onAbrirTela: (destino: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [visto, setVisto] = useState(() => { try { return localStorage.getItem(VISTO) === "1"; } catch { return true; } });
  const [mensagens, setMensagens] = useState<Mensagem[]>(INICIO);
  /** A pessoa disse que a resposta resolveu: a conversa acabou e, ao abrir a janela de novo, começa do zero. */
  const [encerrada, setEncerrada] = useState(false);
  const [texto, setTexto] = useState("");
  /** A IA está ligada no servidor? Sem ela, tudo segue como antes (só a Central de ajuda). */
  const [comIA, setComIA] = useState(false);
  const [consultando, setConsultando] = useState(false);
  /** Muda quando a conversa recomeça: resposta que chegar de uma conversa antiga é ignorada. */
  const conversa = useRef(0);
  const jaPerguntouIA = useRef(false);
  useEffect(() => {
    if (!aberto || jaPerguntouIA.current) return;
    jaPerguntouIA.current = true;
    void authFetch(`${API_BASE}/ajuda?kairosIA=1`).then((r) => r.json()).then((d) => setComIA(d?.ativo === true)).catch(() => undefined);
  }, [aberto]);
  const campo = useRef<HTMLInputElement>(null);
  /** A última pergunta: depois de responder, a conversa rola até ela, para a resposta ser lida do começo. */
  const ultima = useRef<HTMLDivElement>(null);
  // só os artigos que a pessoa pode ver (a mesma regra da Central de ajuda)
  const trechos = useMemo(() => {
    const dono = ehDono();
    return prepararTrechos(artigosPara(dono, undefined, podeVerRoyalties(), podeVerJuridico(), podeVerQualidade(), podeVerEscalas(), podeVerDocumentos(), podeEditarObras()));
  }, []);

  useEffect(() => { ultima.current?.scrollIntoView({ block: "start" }); }, [mensagens, aberto]);
  useEffect(() => {
    if (!aberto) return;
    campo.current?.focus();
    const fechar = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberto]);

  const novaConversa = () => { conversa.current++; setConsultando(false); setMensagens(INICIO); setEncerrada(false); setTexto(""); campo.current?.focus(); };
  const abrirConversa = () => {
    if (!aberto && encerrada) { setMensagens(INICIO); setEncerrada(false); }
    setAberto((a) => !a);
    if (!visto) { setVisto(true); try { localStorage.setItem(VISTO, "1"); } catch { /* sem armazenamento: o ponto volta na próxima visita */ } }
  };
  /** A resposta da Central de ajuda (no navegador); o que ela não souber é anotado. */
  const daAjuda = (p: string, aviso?: string) => {
    const r = responder(trechos, p);
    setMensagens((ms) => [...ms, ...(aviso ? [{ de: "aviso" as const, texto: aviso }] : []), { de: "kairos", resposta: r, pergunta: p }]);
    if (!r.principal && !r.vazia) anotar(p);
  };
  const perguntar = async (pergunta: string) => {
    const p = pergunta.trim();
    if (!p || consultando) return;
    const historico = mensagens.filter((m) => m.de === "numeros").map((m) => ({ pergunta: m.pergunta, resposta: m.texto }));
    setMensagens((ms) => [...ms, { de: "pessoa", texto: p }]);
    setTexto("");
    setEncerrada(false);
    if (!comIA || responder(trechos, p).vazia) return daAjuda(p);
    const esta = conversa.current;
    setConsultando(true);
    let r: RespostaIA = { falhou: true };
    try {
      const res = await authFetch(`${API_BASE}/ajuda`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perguntaIA: p, historico }) });
      if (res.ok) r = await res.json();
    } catch { /* sem rede: responde com a ajuda */ }
    if (esta !== conversa.current) return;
    setConsultando(false);
    // resposta sem consultar número nenhum: se a Central de ajuda sabe responder, vale a ajuda (a IA não inventa caminho de tela)
    if (r.texto && (r.consultou || !responder(trechos, p).principal)) return setMensagens((ms) => [...ms, { de: "numeros", texto: r.texto!, fonte: fonteDaResposta(r.meses), pergunta: p }]);
    daAjuda(p, r.limite ? "Você chegou ao limite de perguntas sobre números por hoje. Veja o que a ajuda diz:" : r.falhou ? "Não consegui buscar esse número com segurança agora. Confira na tela; a ajuda diz:" : undefined);
  };
  /** "Isso respondeu sua dúvida?": sim encerra o atendimento; não anota a pergunta para a ajuda ser melhorada. */
  const avaliar = (i: number, ajudou: boolean) => {
    const m = mensagens[i];
    if (m.de !== "kairos" || m.avaliada) return;
    setMensagens((ms) => [
      ...ms.map((x, j) => (j === i && x.de === "kairos" ? { ...x, avaliada: true } : x)),
      { de: "pessoa", texto: ajudou ? "Sim, era isso" : "Não ajudou" },
      { de: "aviso", texto: ajudou ? "Que bom! Se precisar, é só me chamar." : "Vou anotar para a equipe completar a ajuda. Quer tentar perguntar de outro jeito?" },
    ]);
    if (ajudou) setEncerrada(true);
    else if (m.pergunta) anotar(m.pergunta, "nao-ajudou");
  };
  const abrir = (destino: string) => { onAbrirTela(destino); setAberto(false); };
  const soSaudacao = mensagens.length === 1;

  return (
    <div className={cn("fixed bottom-2 right-2 flex flex-col items-end gap-2 print:hidden sm:bottom-3 sm:right-3", aberto ? "z-50" : "z-30")}>
      {aberto && (
        <section role="dialog" aria-label="Kairós, assistente do Atlas"
          className="flex h-[min(560px,calc(100vh-7rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-2xl">
          <header className="flex items-center gap-3 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
            <img src={foto} alt="" aria-hidden className="h-10 w-10 rounded-full object-cover ring-2 ring-white" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-display text-[15px] font-semibold">Kairós</p>
              <p className="text-[11px] opacity-90">Assistente do Atlas</p>
            </div>
            {mensagens.length > 1 && <button type="button" onClick={novaConversa} aria-label="Nova conversa" title="Nova conversa" className="rounded-full p-1.5 hover:bg-white/15"><RotateCcw className="h-4 w-4" /></button>}
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar o Kairós" title="Fechar" className="rounded-full p-1.5 hover:bg-white/15"><X className="h-4 w-4" /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-muted/30 px-3 py-3 text-[13px] leading-relaxed" aria-live="polite">
            {mensagens.map((m, i) => m.de === "pessoa" ? (
              <div key={i} ref={i === mensagens.map((x) => x.de).lastIndexOf("pessoa") ? ultima : undefined} className="flex scroll-mt-3 justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-primary-foreground">{m.texto}</p></div>
            ) : (
              <div key={i} className="flex items-start gap-2">
                <Marca className="mt-0.5 h-7 w-7 text-[13px]" />
                <div className="max-w-[85%] space-y-2">
                  <div className="rounded-2xl rounded-tl-md border border-border bg-white px-3 py-2 text-foreground shadow-sm">{m.de === "aviso" ? <p>{m.texto}</p> : m.de === "numeros" ? (
                    <div className="space-y-1.5"><p className="whitespace-pre-line">{m.texto}</p>{m.fonte && <p className="text-[11px] text-muted-foreground">{m.fonte}</p>}</div>
                  ) : <Resposta r={m.resposta} abrir={abrir} />}</div>
                  {m.de === "kairos" && m.resposta?.principal && !m.avaliada && i === mensagens.length - 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span>Isso respondeu sua dúvida?</span>
                      <button type="button" onClick={() => avaliar(i, true)} className="rounded-full border border-primary/30 bg-white px-2.5 py-0.5 font-medium text-primary-ink hover:bg-primary/5">Sim, era isso</button>
                      <button type="button" onClick={() => avaliar(i, false)} className="rounded-full border border-border bg-white px-2.5 py-0.5 font-medium text-foreground hover:bg-muted">Não</button>
                    </div>
                  )}
                  {m.de === "aviso" && encerrada && i === mensagens.length - 1 && (
                    <button type="button" onClick={novaConversa} className="inline-flex items-center gap-1 rounded-full border border-border bg-white px-2.5 py-0.5 text-[12px] font-medium hover:bg-muted"><RotateCcw className="h-3 w-3" aria-hidden /> Nova conversa</button>
                  )}
                </div>
              </div>
            ))}
            {consultando && <p className="pl-9 text-[12px] text-muted-foreground" role="status">Consultando…</p>}
            {soSaudacao && (
              <div className="flex flex-col items-start gap-1.5 pl-9">
                {comIA && <p className="text-[11px] text-muted-foreground">Também respondo perguntas sobre os números, com IA da Anthropic. Não escreva nomes nem dados de alunos.</p>}
                {(comIA ? [SUGESTAO_NUMEROS, ...SUGESTOES] : SUGESTOES).map((s) => (
                  <button key={s} type="button" onClick={() => perguntar(s)} className="rounded-full border border-primary/30 bg-white px-3 py-1 text-left text-[12px] text-primary-ink hover:bg-primary/5">{s}</button>
                ))}
              </div>
            )}
          </div>
          <form className="flex items-center gap-2 border-t border-border bg-white p-2" onSubmit={(e) => { e.preventDefault(); perguntar(texto); }}>
            <input ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} placeholder="Escreva sua dúvida" aria-label="Sua dúvida para o Kairós"
              className="min-w-0 flex-1 rounded-full border border-border bg-muted/40 px-3.5 py-2 text-[13px] outline-none focus:border-primary/50 focus:bg-white" />
            <button type="submit" disabled={!texto.trim() || consultando} aria-label="Enviar" className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"><SendHorizontal className="h-4 w-4" /></button>
          </form>
        </section>
      )}
      <button type="button" onClick={abrirConversa} aria-expanded={aberto} aria-label={aberto ? "Fechar o Kairós" : "Abrir o Kairós, assistente do Atlas"} title="Kairós, assistente do Atlas"
        className="relative grid h-10 w-10 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-colors hover:bg-primary/90">
        {/* o botão é de conversa (pedido do dono, 02/12/2026): a foto do Kairós fica só dentro da janela */}
        {aberto ? <X className="h-5 w-5" /> : <BalaoSorrindo />}
        {!visto && !aberto && <span aria-hidden className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white" />}
      </button>
    </div>
  );
}
