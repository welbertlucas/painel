// Kairós, o assistente do Atlas: botão no canto da tela que abre uma conversa. Responde com os textos da Central de ajuda
// (src/lib/kairos.ts, tudo no navegador, sem custo). O que ele não souber vai para o dono ler (POST /api/ajuda).
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, SendHorizontal, X } from "lucide-react";
import foto from "@/assets/kairos.webp";
import { artigosPara } from "@/data/ajuda";
import { nomeDaTela } from "@/components/nav";
import { API_BASE, authFetch, ehDono, podeEditarObras, podeVerDocumentos, podeVerEscalas, podeVerJuridico, podeVerQualidade, podeVerRoyalties } from "@/lib/auth";
import { prepararTrechos, responder, SAUDACAO, SUGESTOES, type RespostaKairos } from "@/lib/kairos";
import { cn } from "@/lib/utils";

const VISTO = "atlas-kairos-visto";

type Mensagem = { de: "pessoa"; texto: string } | { de: "kairos"; resposta: RespostaKairos | null };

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
    <svg viewBox="0 0 32 32" aria-hidden className="h-8 w-8">
      <path d="M9 6.5h14a4.5 4.5 0 0 1 4.5 4.5v9.5a4.5 4.5 0 0 1-4.5 4.5h-1.2l.9 3.8-5-3.8H9a4.5 4.5 0 0 1-4.5-4.5V11A4.5 4.5 0 0 1 9 6.5Z" fill="white" />
      <path d="M11.8 16.2q4.2 3.6 8.4 0" stroke="hsl(var(--primary))" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Kairos({ onAbrirTela }: { onAbrirTela: (destino: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [visto, setVisto] = useState(() => { try { return localStorage.getItem(VISTO) === "1"; } catch { return true; } });
  const [mensagens, setMensagens] = useState<Mensagem[]>([{ de: "kairos", resposta: null }]);
  const [texto, setTexto] = useState("");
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

  const abrirConversa = () => {
    setAberto((a) => !a);
    if (!visto) { setVisto(true); try { localStorage.setItem(VISTO, "1"); } catch { /* sem armazenamento: o ponto volta na próxima visita */ } }
  };
  const perguntar = (pergunta: string) => {
    const p = pergunta.trim();
    if (!p) return;
    const r = responder(trechos, p);
    setMensagens((ms) => [...ms, { de: "pessoa", texto: p }, { de: "kairos", resposta: r }]);
    setTexto("");
    if (!r.principal && !r.vazia) {
      void authFetch(`${API_BASE}/ajuda`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ semResposta: p }) }).catch(() => undefined);
    }
  };
  const abrir = (destino: string) => { onAbrirTela(destino); setAberto(false); };
  const soSaudacao = mensagens.length === 1;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-3 print:hidden sm:bottom-6 sm:right-6">
      {aberto && (
        <section role="dialog" aria-label="Kairós, assistente do Atlas"
          className="flex h-[min(560px,calc(100vh-7rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-2xl">
          <header className="flex items-center gap-3 border-b border-border bg-primary px-4 py-3 text-primary-foreground">
            <img src={foto} alt="" aria-hidden className="h-10 w-10 rounded-full object-cover ring-2 ring-white" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-display text-[15px] font-semibold">Kairós</p>
              <p className="text-[11px] opacity-90">Assistente do Atlas</p>
            </div>
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar o Kairós" className="rounded-full p-1.5 hover:bg-white/15"><X className="h-4 w-4" /></button>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto bg-muted/30 px-3 py-3 text-[13px] leading-relaxed" aria-live="polite">
            {mensagens.map((m, i) => m.de === "pessoa" ? (
              <div key={i} ref={i === mensagens.length - 2 ? ultima : undefined} className="flex scroll-mt-3 justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3 py-2 text-primary-foreground">{m.texto}</p></div>
            ) : (
              <div key={i} className="flex items-start gap-2">
                <Marca className="mt-0.5 h-7 w-7 text-[13px]" />
                <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-border bg-white px-3 py-2 text-foreground shadow-sm"><Resposta r={m.resposta} abrir={abrir} /></div>
              </div>
            ))}
            {soSaudacao && (
              <div className="flex flex-col items-start gap-1.5 pl-9">
                {SUGESTOES.map((s) => (
                  <button key={s} type="button" onClick={() => perguntar(s)} className="rounded-full border border-primary/30 bg-white px-3 py-1 text-left text-[12px] text-primary-ink hover:bg-primary/5">{s}</button>
                ))}
              </div>
            )}
          </div>
          <form className="flex items-center gap-2 border-t border-border bg-white p-2" onSubmit={(e) => { e.preventDefault(); perguntar(texto); }}>
            <input ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} placeholder="Escreva sua dúvida" aria-label="Sua dúvida para o Kairós"
              className="min-w-0 flex-1 rounded-full border border-border bg-muted/40 px-3.5 py-2 text-[13px] outline-none focus:border-primary/50 focus:bg-white" />
            <button type="submit" disabled={!texto.trim()} aria-label="Enviar" className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"><SendHorizontal className="h-4 w-4" /></button>
          </form>
        </section>
      )}
      <button type="button" onClick={abrirConversa} aria-expanded={aberto} aria-label={aberto ? "Fechar o Kairós" : "Abrir o Kairós, assistente do Atlas"} title="Kairós, assistente do Atlas"
        className="relative grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 hover:bg-primary/90 active:scale-95">
        {/* o botão é de conversa (pedido do dono, 02/12/2026): a foto do Kairós fica só dentro da janela */}
        {aberto ? <X className="h-6 w-6" /> : <BalaoSorrindo />}
        {!visto && !aberto && <span aria-hidden className="absolute right-0.5 top-0.5 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white" />}
      </button>
    </div>
  );
}
