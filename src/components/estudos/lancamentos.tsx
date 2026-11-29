// Seção "Lançamentos perto do ponto" do estudo de ponto: preenche sozinha (como os aluguéis) quando quem faz estudos abre o estudo e a cidade
// não tem busca dos últimos 30 dias; quem só consulta vê o que já foi buscado. Pedido do dono, 29/11/2026.
import { useEffect, useMemo, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { API_BASE, authFetch } from "@/lib/auth";
import { Nota, Secao } from "@/components/estudos/blocos";
import { dentroDaArea, type Geometria } from "@/lib/estudoPonto";
import { NOTA_LANCAMENTOS, type RespostaLancamentos, lancamentosNaArea, precoCurto, resumoDosLancamentos } from "@/lib/lancamentosImoveis";

const postEstudos = async (corpo: object) => {
  const r = await authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Não consegui buscar agora.");
  return j as RespostaLancamentos;
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Lançamentos já guardados da cidade do ponto (para o PDF): só lê, nunca dispara busca na Apify. */
export async function lancamentosGuardados(c: [number, number]): Promise<RespostaLancamentos | null> {
  try { return await postEstudos({ acao: "lancamentos-cidade", c }); } catch { return null; }
}

const LIMITE_NA_TELA = 12;

export function SecaoLancamentos({ c, area, podeBuscar }: { c: [number, number]; area: Geometria | null; podeBuscar: boolean }) {
  const [res, setRes] = useState<RespostaLancamentos | null>(null);
  const [erro, setErro] = useState("");
  const [todos, setTodos] = useState(false);
  const chave = `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
  const vivo = useRef(0);

  useEffect(() => {
    setRes(null); setErro(""); setTodos(false);
    const id = ++vivo.current;
    (async () => {
      try {
        let j = await postEstudos({ acao: "lancamentos-cidade", c, ...(podeBuscar ? { iniciar: true } : {}) });
        if (vivo.current !== id) return;
        setRes(j);
        // a busca leva de 15 s a 2 minutos: pergunta de novo a cada 10 s, até 15 min
        for (let i = 0; j.busca && j.estado === "rodando" && i < 90 && vivo.current === id; i++) {
          await espera(10_000);
          j = await postEstudos({ acao: "lancamentos-cidade", c, busca: j.busca });
          if (vivo.current === id) setRes(j);
        }
        if (vivo.current === id && j.estado === "falhou") setErro("A busca dos lançamentos não terminou. Ela será tentada de novo na próxima vez que o estudo for aberto.");
      } catch (e) { if (vivo.current === id) setErro((e as Error).message); }
    })();
    return () => { vivo.current++; };
  }, [chave, podeBuscar]); // eslint-disable-line react-hooks/exhaustive-deps

  const { itens } = useMemo(() => (res && area ? lancamentosNaArea(res.lancamentos, { c, dentro: (la, ln) => dentroDaArea(la, ln, area) }) : { itens: [] }), [res, area, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const mostrar = todos ? itens : itens.slice(0, LIMITE_NA_TELA);

  return (
    <Secao icone={Building2} titulo="Lançamentos perto do ponto" className="lg:col-span-2">
      {!area ? <p className="text-sm text-muted-foreground">A lista aparece quando a área de 10 min de carro do ponto estiver pronta.</p>
        : res?.estado === "rodando" ? <p className="text-sm text-muted-foreground">Buscando os lançamentos imobiliários da cidade (leva até 2 minutos)…</p>
        : res && (res.em || res.semCidade) ? <Nota>{resumoDosLancamentos(res, itens)}</Nota>
        : res?.semSaldo ? <p className="text-sm text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): os lançamentos ficam para quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>
        : res ? <p className="text-sm text-muted-foreground">Ainda não houve busca de lançamentos nesta cidade.</p>
        : !erro ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
      {mostrar.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[12.5px]">
            <thead><tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1.5 pr-2 font-medium">Lançamento</th><th className="py-1.5 pr-2 font-medium">Bairro</th>
              <th className="py-1.5 pr-2 text-right font-medium">A partir de</th><th className="py-1.5 pr-2 text-right font-medium">Menor planta</th>
              <th className="py-1.5 pr-2 text-right font-medium">Distância</th><th className="py-1.5 font-medium" />
            </tr></thead>
            <tbody>{mostrar.map((l) => (
              <tr key={l.id} className="border-b last:border-0">
                <td className="py-1.5 pr-2">{l.nome}{l.recente && <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-medium text-primary">novo no ZAP</span>}</td>
                <td className="py-1.5 pr-2 text-muted-foreground">{l.bairro ?? "—"}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{precoCurto(l.preco)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{l.area ? `${l.area} m²` : "—"}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{l.km.toLocaleString("pt-BR")} km</td>
                <td className="py-1.5">{l.url && <a href={l.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">anúncio</a>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {itens.length > LIMITE_NA_TELA && <Button size="sm" variant="outline" className="h-7 px-2.5 text-[12px]" onClick={() => setTodos((t) => !t)}>{todos ? "Mostrar menos" : `Ver os ${itens.length}`}</Button>}
        <p className="text-[11px] text-muted-foreground">{NOTA_LANCAMENTOS}</p>
      </div>
    </Secao>
  );
}
