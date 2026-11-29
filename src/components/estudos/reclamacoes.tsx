// Seção "O que os alunos reclamam" do estudo de ponto: temas das reclamações nas avaliações do Google das concorrentes do top 10.
// Busca sozinha para quem faz estudos (uma vez por área aberta); quem só consulta vê o já buscado. Pedido do dono, 29/11/2026.
import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquareWarning } from "lucide-react";
import { API_BASE, authFetch } from "@/lib/auth";
import { Nota, Secao } from "@/components/estudos/blocos";
import type { ResultadoPois } from "@/components/estudos/pois";
import { NOTA_RECLAMACOES, type RespostaReclamacoes, alvoDasReclamacoes, leituraDasReclamacoes, queixasDaAcademia, temasDaArea } from "@/lib/reclamacoesAcademias";

const postEstudos = async (corpo: object) => {
  const r = await authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Não consegui buscar agora.");
  return j as RespostaReclamacoes;
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pedidoDe = (pois: ResultadoPois) => ({ acao: "reclamacoes-academias", c: pois.c, raioKm: pois.raioKm, ids: alvoDasReclamacoes(pois.lugares).map((l) => l.id!) });

/** Reclamações já guardadas do top 10 da área (para o PDF): só lê, nunca dispara busca na Apify. */
export async function reclamacoesGuardadas(pois: ResultadoPois | null | undefined) {
  if (!pois || pois.categoria !== "academias") return null;
  const alvo = alvoDasReclamacoes(pois.lugares);
  if (!alvo.length) return null;
  try { const r = await postEstudos(pedidoDe(pois)); return { alvo, porId: r.porId }; } catch { return null; }
}

export function SecaoReclamacoes({ pois, podeBuscar }: { pois: ResultadoPois | null; podeBuscar: boolean }) {
  const alvo = useMemo(() => (pois?.categoria === "academias" ? alvoDasReclamacoes(pois.lugares) : []), [pois]);
  const chave = alvo.map((l) => l.id).join(",");
  const [res, setRes] = useState<RespostaReclamacoes | null>(null);
  const [erro, setErro] = useState("");
  const vivo = useRef(0);

  useEffect(() => {
    setRes(null); setErro("");
    if (!pois || !alvo.length) return;
    const id = ++vivo.current;
    (async () => {
      try {
        let j = await postEstudos({ ...pedidoDe(pois), ...(podeBuscar ? { iniciar: true } : {}) });
        if (vivo.current !== id) return;
        setRes(j);
        // a Apify leva de 1 a 3 minutos e o Jev mais alguns segundos: pergunta de novo a cada 10 s, até 15 min
        for (let i = 0; j.busca && j.estado === "rodando" && i < 90 && vivo.current === id; i++) {
          await espera(10_000);
          j = await postEstudos({ ...pedidoDe(pois), busca: j.busca });
          if (vivo.current === id) setRes(j);
        }
        if (vivo.current === id && j.estado === "falhou") setErro("A busca das avaliações não terminou. Ela será tentada de novo na próxima vez que o estudo for aberto.");
      } catch (e) { if (vivo.current === id) setErro((e as Error).message); }
    })();
    return () => { vivo.current++; };
  }, [chave, podeBuscar]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pois || pois.categoria !== "academias" || !alvo.length) return null;
  const area = temasDaArea(alvo.map((l) => res?.porId?.[l.id!]));
  const maior = area.temas[0]?.n ?? 0;
  return (
    <Secao icone={MessageSquareWarning} titulo="O que os alunos reclamam das concorrentes" className="lg:col-span-2">
      {res?.estado === "rodando" ? <p className="text-sm text-muted-foreground">Lendo as avaliações do Google das {alvo.length} concorrentes e separando as reclamações por tema (leva de 1 a 3 minutos)…</p>
        : area.academias ? <>
          <Nota><p>{leituraDasReclamacoes(area)}</p></Nota>
          {area.temas.length > 0 && <div className="mt-3 space-y-1.5">
            {area.temas.map((t) => (
              <div key={t.id} className="flex items-center gap-2 text-[12.5px]">
                <span className="w-44 shrink-0 text-foreground">{t.rotulo}</span>
                <span className="h-2.5 rounded-sm bg-primary/70" style={{ width: `${Math.max(4, (t.n / maior) * 100) * 0.6}%` }} />
                <span className="tabular-nums text-muted-foreground">{t.n} ({t.parte}%)</span>
              </div>))}
          </div>}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-[12.5px]">
              <thead><tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="py-1.5 pr-2 font-medium">Academia</th><th className="py-1.5 pr-2 text-right font-medium">Nota</th>
                <th className="py-1.5 pr-2 text-right font-medium">Avaliações</th><th className="py-1.5 pr-2 text-right font-medium">Reclamações</th>
                <th className="py-1.5 font-medium">Principais queixas</th>
              </tr></thead>
              <tbody>{alvo.map((l) => {
                const r = res?.porId?.[l.id!];
                return (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="py-1.5 pr-2">{l.nome}{l.rede && <span className="ml-1.5 text-[10.5px] text-muted-foreground">rede</span>}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{r?.nota != null ? r.nota.toLocaleString("pt-BR") : "—"}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{r ? r.total.toLocaleString("pt-BR") : "—"}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{r ? r.classificadas : "—"}</td>
                    <td className="py-1.5 text-muted-foreground">{!r ? "ainda não buscada" : queixasDaAcademia(r)}</td>
                  </tr>);
              })}</tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{NOTA_RECLAMACOES}</p>
        </>
        : res?.semChave ? <p className="text-sm text-muted-foreground">A leitura das avaliações das concorrentes ainda não foi ligada no servidor.</p>
        : res?.semSaldo ? <p className="text-sm text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): as avaliações ficam para quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>
        : res ? <p className="text-sm text-muted-foreground">As avaliações das concorrentes desta área ainda não foram buscadas.</p>
        : !erro ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
    </Secao>
  );
}
