// Seção "Imóveis para alugar na área" do estudo de ponto: preenche sozinha (como as academias concorrentes) quando quem faz estudos abre o estudo
// e a cidade não tem busca completa dos últimos 30 dias (sem botão de buscar de novo: decisão do dono, 28/11/2026); quem só consulta vê o que já foi buscado. Pedido do dono, 28/11/2026.
import { useEffect, useMemo, useRef, useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { API_BASE, authFetch } from "@/lib/auth";
import { Nota, Secao } from "@/components/estudos/blocos";
import { dentroDaArea, type Geometria } from "@/lib/estudoPonto";
import { type RespostaAluguel, rankingDeImoveis, resumoDoAluguel } from "@/lib/aluguelImoveis";

const postEstudos = async (corpo: object) => {
  const r = await authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Não consegui buscar agora.");
  return j as RespostaAluguel;
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Imóveis já guardados da cidade do ponto (para o PDF): só lê, nunca dispara busca na Apify. */
export async function aluguelGuardado(c: [number, number]): Promise<RespostaAluguel | null> {
  try { return await postEstudos({ acao: "imoveis-aluguel", c }); } catch { return null; }
}

const LIMITE_NA_TELA = 12;
const reais = (x: number) => `R$ ${Math.round(x).toLocaleString("pt-BR")}`;

export function SecaoAluguel({ c, m2, area, podeBuscar, aluguelDoEstudoM2 }: { c: [number, number]; m2: number; area: Geometria | null; podeBuscar: boolean; aluguelDoEstudoM2: number | null }) {
  const [res, setRes] = useState<RespostaAluguel | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState("");
  const [todos, setTodos] = useState(false);
  const chave = `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
  const vivo = useRef(0);

  const acompanhar = async (j: RespostaAluguel, id: number) => {
    // a busca leva de 20 s a 2 minutos: pergunta de novo a cada 10 s, até 15 min
    for (let i = 0; j.busca && j.estado === "rodando" && i < 90 && vivo.current === id; i++) {
      await espera(10_000);
      j = await postEstudos({ acao: "imoveis-aluguel", c, busca: j.busca });
      if (vivo.current === id) setRes(j);
    }
    if (vivo.current === id && j.estado === "falhou") setErro("A busca de imóveis não terminou. Tente de novo em instantes.");
  };
  const buscar = async () => {
    const id = ++vivo.current;
    setErro(""); setBuscando(true);
    try {
      const j = await postEstudos({ acao: "imoveis-aluguel", c, iniciar: true });
      if (vivo.current !== id) return;
      setRes(j);
      await acompanhar(j, id);
    } catch (e) { if (vivo.current === id) setErro((e as Error).message); } finally { if (vivo.current === id) setBuscando(false); }
  };
  useEffect(() => {
    // abre: quem faz estudos já pede com `iniciar` (o servidor só busca se a cidade não tem busca dos últimos 30 dias); os outros só leem
    setRes(null); setErro(""); setTodos(false);
    if (podeBuscar) { buscar(); return () => { vivo.current++; }; }
    const id = ++vivo.current;
    postEstudos({ acao: "imoveis-aluguel", c }).then((j) => vivo.current === id && setRes(j)).catch((e) => vivo.current === id && setErro((e as Error).message));
    return () => { vivo.current++; };
  }, [chave, podeBuscar]); // eslint-disable-line react-hooks/exhaustive-deps

  const { itens, semLocal } = useMemo(() => (res && area ? rankingDeImoveis(res.imoveis, { c, m2, dentro: (la, ln) => dentroDaArea(la, ln, area) }) : { itens: [], semLocal: 0 }), [res, area, m2, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  const rodando = buscando && (!res || res.estado === "rodando" || !res.em);
  const mostrar = todos ? itens : itens.slice(0, LIMITE_NA_TELA);

  return (
    <Secao icone={KeyRound} titulo="Imóveis para alugar na área" className="lg:col-span-2">
      {!area ? <p className="text-sm text-muted-foreground">A lista aparece quando a área de 10 min de carro do ponto estiver pronta.</p>
        : rodando ? <p className="text-sm text-muted-foreground">Buscando imóveis de 800 m² ou mais para alugar na cidade (leva até 2 minutos)…</p>
        : res && (res.em || res.semCidade) ? <Nota>{resumoDoAluguel(res, itens, semLocal, aluguelDoEstudoM2)}</Nota>
        : res && !podeBuscar ? <p className="text-sm text-muted-foreground">Ainda não houve busca de imóveis para alugar nesta cidade.</p> : null}
      {res?.semSaldo && <p className="mt-2 text-[12px] text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): {res.em ? "a lista pode estar incompleta" : "a busca não foi feita"}. Dá para buscar de novo quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
      {mostrar.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-[12.5px]">
            <thead><tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="py-1.5 pr-2 font-medium">Nº</th><th className="py-1.5 pr-2 font-medium">Onde</th><th className="py-1.5 pr-2 font-medium">Tipo</th>
              <th className="py-1.5 pr-2 text-right font-medium">Área</th><th className="py-1.5 pr-2 text-right font-medium">Aluguel</th><th className="py-1.5 pr-2 text-right font-medium">Por m²</th>
              <th className="py-1.5 pr-2 text-right font-medium">Distância</th><th className="py-1.5 font-medium" />
            </tr></thead>
            <tbody>{mostrar.map((i, k) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="py-1.5 pr-2 tabular-nums text-muted-foreground">{k + 1}</td>
                <td className="py-1.5 pr-2">{[i.rua, i.bairro].filter(Boolean).join(", ") || "—"}{i.tamanhoCerto && <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-medium text-primary">tamanho certo</span>}</td>
                <td className="py-1.5 pr-2 text-muted-foreground">{i.tipo}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{i.area.toLocaleString("pt-BR")} m²</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{reais(i.aluguel)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{reais(i.porM2)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{i.km.toLocaleString("pt-BR")} km</td>
                <td className="py-1.5">{i.url && <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">anúncio</a>}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {itens.length > LIMITE_NA_TELA && <Button size="sm" variant="outline" className="h-7 px-2.5 text-[12px]" onClick={() => setTodos((t) => !t)}>{todos ? "Mostrar menos" : `Ver os ${itens.length}`}</Button>}
        <p className="text-[11px] text-muted-foreground">Ordem: primeiro os de tamanho perto do imóvel estudado (até 30% a mais ou a menos), depois o menor aluguel por m². Preço pedido no anúncio, não o fechado. Fonte: ZAP Imóveis / Viva Real, guardado por 30 dias.</p>
      </div>
    </Secao>
  );
}
