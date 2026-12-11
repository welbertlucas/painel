import { useEffect, useRef, useState } from "react";
import { Users } from "lucide-react";
import { ehDono, getUsuario } from "@/lib/auth";
import { lerOnline, type PessoaOnline } from "@/lib/usuarios";
import { cn } from "@/lib/utils";

/** De quanto em quanto tempo a lista é atualizada enquanto a aba está à vista. */
export const ATUALIZAR_ONLINE_MS = 2 * 60 * 1000;

const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
/** O que aparece embaixo do nome: as unidades de quem tem acesso a unidades; Master ou Dono para os outros. */
export const ondeEsta = (p: Pick<PessoaOnline, "papel" | "unidades">) =>
  p.papel === "dono" ? "Dono" : p.papel === "master" ? "Master" : p.unidades.length === 1 ? p.unidades[0] : `${p.unidades.length} unidades`;
const quando = (haMin: number) => (haMin < 1 ? "agora" : `há ${haMin} min`);

function Avatar({ nome, className }: { nome: string; className?: string }) {
  return (
    <span aria-hidden className={cn("relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-foreground ring-2 ring-white", className)}>
      {iniciais(nome)}
      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-white" />
    </span>
  );
}

/** Lista de quem está online, separada do botão para os testes. `eu`: o nome de quem está vendo (marcado como "Você"). */
export function ListaOnline({ pessoas, janelaMin, eu }: { pessoas: PessoaOnline[]; janelaMin: number; eu?: string | null }) {
  return (
    <div>
      <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Online agora · {pessoas.length}</p>
      {pessoas.length === 0 ? (
        <p className="px-2 py-2 text-sm text-muted-foreground">Ninguém abriu o Atlas nos últimos {janelaMin} minutos.</p>
      ) : (
        <ul className="max-h-80 overflow-y-auto">
          {pessoas.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5">
              <Avatar nome={p.nome} className="h-8 w-8 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <span className="truncate">{p.nome}</span>
                  {eu && p.nome === eu && p.papel === "dono" && <span className="shrink-0 rounded border border-border px-1.5 text-[11px] font-normal text-muted-foreground">Você</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">{ondeEsta(p)} · {quando(p.haMin)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 border-t border-border px-2 pt-2 text-[11px] text-muted-foreground">
        Quem abriu ou trocou de tela nos últimos {janelaMin} minutos, pelo registro de atividades (pode atrasar alguns minutos). Só você vê esta lista.
      </p>
    </div>
  );
}

/** Colegas online, no topo do painel: só para o dono (a mesma regra do registro de atividades). */
export function ColegasOnline({ className }: { className?: string }) {
  const dono = ehDono();
  const [dados, setDados] = useState<{ online: PessoaOnline[]; janelaMin: number } | null>(null);
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dono) return;
    let vivo = true;
    const buscar = () => { if (document.visibilityState === "visible") void lerOnline().then((r) => { if (vivo && r.ok) setDados(r.dados); }); };
    buscar();
    const relogio = setInterval(buscar, ATUALIZAR_ONLINE_MS);
    document.addEventListener("visibilitychange", buscar);
    return () => { vivo = false; clearInterval(relogio); document.removeEventListener("visibilitychange", buscar); };
  }, [dono]);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);

  if (!dono || !dados) return null;
  const eu = getUsuario()?.nome ?? null;
  const outros = dados.online.filter((p) => !(p.papel === "dono" && p.nome === eu));
  const titulo = outros.length === 0 ? "Nenhum colega online" : `${outros.length} ${outros.length === 1 ? "colega online" : "colegas online"}`;
  return (
    <div ref={caixa} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setAberto(!aberto)}
        aria-expanded={aberto}
        aria-haspopup="dialog"
        aria-label={titulo}
        title={titulo}
        className="flex h-9 items-center rounded-full px-1 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {outros.length === 0 ? (
          <Users className="mx-1.5 h-4 w-4 text-muted-foreground" aria-hidden />
        ) : (
          <span className="flex -space-x-2">
            {outros.slice(0, 3).map((p) => <Avatar key={p.id} nome={p.nome} />)}
            {outros.length > 3 && <span className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-muted-foreground ring-2 ring-white">+{outros.length - 3}</span>}
          </span>
        )}
      </button>
      {aberto && (
        <div role="dialog" aria-label="Online agora" className="absolute right-0 top-11 z-50 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-white p-2 shadow-lg">
          <ListaOnline pessoas={dados.online} janelaMin={dados.janelaMin} eu={eu} />
        </div>
      )}
    </div>
  );
}
