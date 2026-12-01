// Seção "Preço das concorrentes" do estudo de ponto: mensalidade de cada unidade das redes concorrentes dentro da área de 10 min,
// lida toda semana dos sites das próprias redes (sem custo; nada sobre o ponto vai para fora). Pedido do dono, 30/11/2026.
import { postEstudosComFila } from "@/lib/estudosApi";
import { useEffect, useMemo, useRef, useState } from "react";
import { Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Nota, Secao } from "@/components/estudos/blocos";
import { dentroDaArea, type Geometria } from "@/lib/estudoPonto";
import { type RespostaPrecos, fontePrecos, leituraPrecos, menorMensal, planosOrdenados, raioDaArea, reais, textoDoPlano, unidadesNaArea } from "@/lib/precosRedes";

/** Preços já lidos em volta do ponto (para o PDF). Nunca dispara leitura: só lê o guardado. */
export async function precosGuardados(c: [number, number], area: Geometria): Promise<RespostaPrecos | null> {
  try { return await postEstudosComFila<RespostaPrecos>({ acao: "precos-redes", c, raioKm: raioDaArea(c, area) }); } catch { return null; }
}

const LIMITE_NA_TELA = 12;

export function SecaoPrecos({ c, area, ticket, rotuloArea }: { c: [number, number]; area: Geometria | null; ticket: number | null; rotuloArea: string }) {
  const [res, setRes] = useState<RespostaPrecos | null>(null);
  const [erro, setErro] = useState("");
  const [todos, setTodos] = useState(false);
  const chave = `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
  const vivo = useRef(0);
  useEffect(() => {
    setRes(null); setErro(""); setTodos(false);
    if (!area) return;
    const id = ++vivo.current;
    precosGuardados(c, area).then((j) => { if (vivo.current === id) { if (j) setRes(j); else setErro("Não consegui ler os preços agora. Tente de novo em instantes."); } });
    return () => { vivo.current++; };
  }, [chave, !!area]); // eslint-disable-line react-hooks/exhaustive-deps

  const itens = useMemo(() => (res && area ? unidadesNaArea(res, (la, ln) => dentroDaArea(la, ln, area)) : []), [res, area]);
  const mostrar = todos ? itens : itens.slice(0, LIMITE_NA_TELA);

  return (
    <Secao icone={Tag} titulo="Preço das concorrentes" className="min-w-0 lg:col-span-2">
      {!area ? <p className="text-sm text-muted-foreground">A lista aparece quando a área de 10 min de carro do ponto estiver pronta.</p>
        : !res && !erro ? <p className="text-sm text-muted-foreground">Lendo os preços das redes em volta do ponto…</p>
        : res ? <Nota>{leituraPrecos(itens, res, ticket, rotuloArea)}</Nota> : null}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
      {mostrar.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-[12.5px]">
            <thead><tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1.5 pr-2 font-medium">Rede</th><th className="py-1.5 pr-2 font-medium">Unidade</th><th className="py-1.5 pr-2 text-right font-medium">Distância</th>
              <th className="py-1.5 pr-2 text-right font-medium">Mais barato</th><th className="py-1.5 pr-2 font-medium">Planos (mensalidade cheia e promoção de entrada)</th><th className="py-1.5 font-medium" />
            </tr></thead>
            <tbody>{mostrar.map((u) => {
              const m = menorMensal(u);
              return (
                <tr key={`${u.rede}|${u.id}`} className="border-b align-top last:border-0">
                  <td className="py-1.5 pr-2 font-medium">{u.rede}</td>
                  <td className="py-1.5 pr-2">{u.nome}{u.prevenda && <span className="ml-1.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-medium text-warning">pré-venda</span>}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums" title={u.aprox ? "Distância aproximada: a rede não publica a posição desta unidade; ela foi achada pelo endereço." : undefined}>{u.aprox ? "~" : ""}{u.km.toLocaleString("pt-BR")} km</td>
                  <td className={`py-1.5 pr-2 text-right font-semibold tabular-nums ${ticket != null && m < ticket - 0.5 ? "text-red-700" : ""}`}>{reais(m)}</td>
                  <td className="py-1.5 pr-2 text-muted-foreground">{planosOrdenados(u).map((p) => `${p.nome}: ${textoDoPlano(p)}`).join(" · ")}</td>
                  <td className="py-1.5">{u.url && <a href={u.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">site</a>}</td>
                </tr>);
            })}</tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {itens.length > LIMITE_NA_TELA && <Button size="sm" variant="outline" className="h-7 px-2.5 text-[12px]" onClick={() => setTodos((t) => !t)}>{todos ? "Mostrar menos" : `Ver as ${itens.length}`}</Button>}
        {res && <p className="text-[11px] text-muted-foreground">{ticket != null ? "Em vermelho: plano de entrada mais barato que o ticket sugerido. " : ""}{itens.some((u) => u.aprox) ? "~ = distância aproximada (posição achada pelo endereço). " : ""}{fontePrecos(res)}</p>}
      </div>
    </Secao>
  );
}
