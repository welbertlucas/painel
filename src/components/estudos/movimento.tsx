// Seção "Movimento da região" do estudo de ponto: horário de pico de shoppings, supermercados e terminais perto do ponto, ao lado do pico
// das concorrentes. Busca sozinha para quem faz estudos (uma vez por ponto); quem só consulta vê o já buscado. Pedido do dono, 29/11/2026.
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity } from "lucide-react";
import { API_BASE, authFetch } from "@/lib/auth";
import { Nota, Secao } from "@/components/estudos/blocos";
import { picosGuardados, type ResultadoPois } from "@/components/estudos/pois";
import { HORAS_QUADRO, NOME_DIA, ORDEM_DIAS, type PicoAcademia, linhaPico, quadroDaArea, temCurva } from "@/lib/picoAcademias";
import { NOTA_MOVIMENTO, ROTULO_TIPO_MOVIMENTO, type RespostaMovimento, leituraDoMovimento, quadroDoMovimento } from "@/lib/movimentoRegiao";

const postEstudos = async (corpo: object) => {
  const r = await authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Não consegui buscar agora.");
  return j as RespostaMovimento;
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Movimento já guardado da área (para o PDF): só lê, nunca dispara busca. */
export async function movimentoGuardado(pois: ResultadoPois | null | undefined): Promise<RespostaMovimento | null> {
  if (!pois) return null;
  try { return await postEstudos({ acao: "movimento-regiao", c: pois.c, raioKm: pois.raioKm }); } catch { return null; }
}

/**
 * Busca (ou lê) o movimento da região da área das academias: usado pela seção do estudo e pela camada do mapa, com uma busca só.
 * Quem faz estudos já pede com `iniciar` (o servidor só busca o que falta); os outros só leem.
 */
export function useMovimento(pois: ResultadoPois | null, podeBuscar: boolean) {
  const [res, setRes] = useState<RespostaMovimento | null>(null);
  const [erro, setErro] = useState("");
  const vivo = useRef(0);
  const chave = pois?.categoria === "academias" ? `${pois.c[0].toFixed(4)},${pois.c[1].toFixed(4)},${pois.raioKm}` : "";

  useEffect(() => {
    setRes(null); setErro("");
    if (!pois || !chave) return;
    const id = ++vivo.current;
    (async () => {
      try {
        const base = { acao: "movimento-regiao", c: pois.c, raioKm: pois.raioKm };
        let j = await postEstudos({ ...base, ...(podeBuscar ? { iniciar: true } : {}) });
        if (vivo.current !== id) return;
        setRes(j);
        for (let i = 0; j.busca && j.estado === "rodando" && i < 90 && vivo.current === id; i++) {
          await espera(10_000);
          j = await postEstudos({ ...base, busca: j.busca });
          if (vivo.current === id) setRes(j);
        }
        if (vivo.current === id && j.estado === "falhou") setErro("A busca do movimento da região não terminou. Ela será tentada de novo na próxima vez que o estudo for aberto.");
      } catch (e) { if (vivo.current === id) setErro((e as Error).message); }
    })();
    return () => { vivo.current++; };
  }, [chave, podeBuscar]); // eslint-disable-line react-hooks/exhaustive-deps
  return { res, erro };
}

export function SecaoMovimento({ pois, res, erro, podeBuscar }: { pois: ResultadoPois | null; res: RespostaMovimento | null; erro: string; podeBuscar: boolean }) {
  const [conc, setConc] = useState<Record<string, PicoAcademia | null> | null>(null);
  const chave = pois ? `${pois.c[0].toFixed(4)},${pois.c[1].toFixed(4)},${pois.raioKm}` : "";

  // pico das concorrentes (só o já guardado) para a comparação; muda quando a busca delas termina, então pergunta de novo junto com o movimento
  useEffect(() => { let ok = true; if (pois?.categoria === "academias") picosGuardados(pois).then((p) => ok && setConc(p)); return () => { ok = false; }; }, [chave, res?.estado]); // eslint-disable-line react-hooks/exhaustive-deps

  const mediaConc = useMemo(() => { if (!conc) return null; const q = quadroDaArea(Object.values(conc)); return q.n ? q.media : null; }, [conc]);
  if (!pois) return null;
  const q = res ? quadroDoMovimento(res) : null;
  return (
    <Secao icone={Activity} titulo="Movimento da região" className="lg:col-span-2">
      {res?.estado === "rodando" ? <p className="text-sm text-muted-foreground">Buscando o horário de pico de shoppings, supermercados e terminais perto do ponto (1 a 3 minutos)…</p>
        : res?.semSaldo && !q?.n ? <p className="text-sm text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): o movimento da região fica para quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>
        : res && (res.lugares.length > 0 || podeBuscar) ? <Nota>{leituraDoMovimento(res, mediaConc)}</Nota>
        : res?.semSaldo ? <p className="text-sm text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): o movimento da região fica para quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>
        : res ? <p className="text-sm text-muted-foreground">O movimento da região ainda não foi buscado para este ponto.</p>
        : !erro ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
      {q && q.n > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="border-separate border-spacing-[2px] text-[10px] text-muted-foreground" aria-label="Movimento médio da região por dia e hora">
            <thead><tr><th />{HORAS_QUADRO.map((h) => <th key={h} className="w-5 font-normal">{h % 3 === 0 ? `${h}h` : ""}</th>)}</tr></thead>
            <tbody>{ORDEM_DIAS.map((d) => (
              <tr key={d}><th className="pr-1 text-left font-normal">{NOME_DIA[d]}</th>
                {HORAS_QUADRO.map((h) => <td key={h} title={`${NOME_DIA[d]} ${h}h: ${q.media[d][h]}% do pico, em média`} className="h-4 w-5 rounded-sm" style={{ backgroundColor: `hsl(var(--primary) / ${Math.max(0.04, q.media[d][h] / 100)})` }} />)}
              </tr>))}</tbody>
          </table>
        </div>
      )}
      {res && res.lugares.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-[12px]">
          {res.lugares.map((l) => { const p = res.porId[l.id]; return (
            <li key={l.id} className="flex flex-wrap justify-between gap-x-3">
              <span className="text-foreground">{p?.nome ?? ROTULO_TIPO_MOVIMENTO[l.tipo]} <span className="text-muted-foreground">· {ROTULO_TIPO_MOVIMENTO[l.tipo].toLowerCase()}</span></span>
              <span className="text-muted-foreground">{!p ? "ainda não consultado" : temCurva(p) ? linhaPico(p)?.replace(/^lota /, "mais cheio ") : "sem horário de pico no Google"}</span>
            </li>); })}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">{NOTA_MOVIMENTO}</p>
    </Secao>
  );
}
