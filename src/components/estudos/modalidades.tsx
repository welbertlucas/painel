// Seção "Modalidades procuradas" do estudo de ponto: buscas por mês de cada modalidade na cidade, ao lado da oferta das concorrentes da área.
// Preenche sozinha quando quem faz estudos abre o estudo e a cidade não tem busca dos últimos 90 dias; quem só consulta vê o já buscado.
// Pedido do dono, 28/11/2026.
import { useEffect, useMemo, useRef, useState } from "react";
import { Dumbbell } from "lucide-react";
import { API_BASE, authFetch } from "@/lib/auth";
import { Nota, Secao } from "@/components/estudos/blocos";
import { MAX_SERVICOS, type ResultadoPois } from "@/components/estudos/pois";
import { resumoServicos } from "@/lib/servicosAcademias";
import { NOTA_MODALIDADES, type RespostaModalidades, leituraDeModalidades, tabelaDeModalidades } from "@/lib/modalidadesProcuradas";

const postEstudos = async (corpo: object) => {
  const r = await authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Não consegui buscar agora.");
  return j as RespostaModalidades;
};
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Modalidades já guardadas da cidade do ponto (para o PDF): só lê, nunca dispara busca na Apify. */
export async function modalidadesGuardadas(c: [number, number]): Promise<RespostaModalidades | null> {
  try { return await postEstudos({ acao: "modalidades-cidade", c }); } catch { return null; }
}
/** Oferta das concorrentes por modalidade (dos horários e serviços já buscados); null quando ainda não foram buscados. */
export function ofertaDasConcorrentes(pois: ResultadoPois | null | undefined) {
  if (!pois || pois.categoria !== "academias" || !pois.servicosCarregados) return null;
  const r = resumoServicos(pois.lugares.filter((l) => l.rede !== "World Gym").slice(0, MAX_SERVICOS).map((l) => l.info));
  return { consultadas: r.consultadas, porServico: Object.fromEntries(r.porServico.map((s) => [s.id, s.n])) };
}

const SETA = { subindo: "↑ subindo", "estável": "estável", caindo: "↓ caindo" } as const;

export function SecaoModalidades({ c, pois, podeBuscar }: { c: [number, number]; pois: ResultadoPois | null; podeBuscar: boolean }) {
  const [res, setRes] = useState<RespostaModalidades | null>(null);
  const [erro, setErro] = useState("");
  const chave = `${c[0].toFixed(4)},${c[1].toFixed(4)}`;
  const vivo = useRef(0);

  useEffect(() => {
    setRes(null); setErro("");
    const id = ++vivo.current;
    (async () => {
      try {
        // quem faz estudos já pede com `iniciar` (o servidor só busca se a cidade não tem busca dos últimos 90 dias e se o dia ainda tem a busca grátis)
        let j = await postEstudos({ acao: "modalidades-cidade", c, ...(podeBuscar ? { iniciar: true } : {}) });
        if (vivo.current !== id) return;
        setRes(j);
        // o robô leva de 10 s a 1 minuto: pergunta de novo a cada 10 s, até 15 min
        for (let i = 0; j.busca && j.estado === "rodando" && i < 90 && vivo.current === id; i++) {
          await espera(10_000);
          j = await postEstudos({ acao: "modalidades-cidade", c, busca: j.busca });
          if (vivo.current === id) setRes(j);
        }
        if (vivo.current === id && j.estado === "falhou") setErro("A busca das modalidades não terminou. Ela será tentada de novo na próxima vez que o estudo for aberto.");
      } catch (e) { if (vivo.current === id) setErro((e as Error).message); }
    })();
    return () => { vivo.current++; };
  }, [chave, podeBuscar]); // eslint-disable-line react-hooks/exhaustive-deps

  const oferta = useMemo(() => ofertaDasConcorrentes(pois), [pois]);
  const linhas = useMemo(() => (res?.em ? tabelaDeModalidades(res, oferta) : []), [res, oferta]);

  return (
    <Secao icone={Dumbbell} titulo="Modalidades procuradas" className="lg:col-span-2">
      {res?.semCidade ? <p className="text-sm text-muted-foreground">Não deu para saber a cidade do ponto, então as modalidades não foram buscadas.</p>
        : res?.naoReconhecida ? <p className="text-sm text-muted-foreground">O Google não reconheceu a cidade {res.cidade} para as buscas por modalidade.</p>
        : res?.estado === "rodando" ? <p className="text-sm text-muted-foreground">Buscando quantas pessoas procuram cada modalidade no Google em {res.cidade} (leva até 1 minuto)…</p>
        : res?.em ? <>
          <Nota>{leituraDeModalidades(res, linhas).map((t, i) => <p key={i} className={i ? "mt-1" : ""}>{t}</p>)}</Nota>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] text-[12.5px]">
              <thead><tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <th className="py-1.5 pr-2 font-medium">Modalidade</th><th className="py-1.5 pr-2 text-right font-medium">Buscas por mês</th>
                <th className="py-1.5 pr-2 text-right font-medium">A cada mil moradores</th><th className="py-1.5 pr-2 font-medium">Tendência</th>
                <th className="py-1.5 font-medium">Concorrentes que oferecem</th>
              </tr></thead>
              <tbody>{linhas.map((l) => (
                <tr key={l.id} className="border-b last:border-0" title={l.aviso}>
                  <td className="py-1.5 pr-2">{l.rotulo}{l.oportunidade && <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[10.5px] font-medium text-primary">oportunidade</span>}{l.emAlta && <span className="ml-1.5 rounded bg-success/10 px-1.5 py-0.5 text-[10.5px] font-medium text-success">em alta</span>}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{l.buscas.toLocaleString("pt-BR")}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{l.porMil == null ? "—" : l.porMil.toLocaleString("pt-BR")}</td>
                  <td className="py-1.5 pr-2 text-muted-foreground">{l.tendencia ? SETA[l.tendencia] : "—"}</td>
                  <td className="py-1.5 text-muted-foreground">{l.oferta ? `${l.oferta.n} de ${l.oferta.de}` : l.id === "hyrox" ? "não medido" : "horários e serviços ainda não buscados"}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{NOTA_MODALIDADES} Lutas incluem quem procura escola de luta; natação depende de piscina.</p>
        </>
        : res?.adiada ? <p className="text-sm text-muted-foreground">A busca das modalidades de {res.cidade} fica para amanhã: o plano gratuito da Apify faz uma cidade nova por dia. Ela será feita sozinha na próxima vez que o estudo for aberto.</p>
        : res?.semSaldo ? <p className="text-sm text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): a busca das modalidades fica para quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>
        : res ? <p className="text-sm text-muted-foreground">As modalidades de {res.cidade} ainda não foram buscadas.</p>
        : !erro ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
    </Secao>
  );
}
