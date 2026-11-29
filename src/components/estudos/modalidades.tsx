// Seção "Modalidades procuradas" do estudo de ponto: buscas por mês de cada modalidade na cidade, ao lado da oferta das concorrentes da área.
// Preenche sozinha quando quem faz estudos abre o estudo e a cidade não tem busca dos últimos 90 dias; quem só consulta vê o já buscado.
// Pedido do dono, 28/11/2026.
import { postEstudosComFila } from "@/lib/estudosApi";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dumbbell } from "lucide-react";
import { Nota, Secao } from "@/components/estudos/blocos";
import { MAX_SERVICOS, type ResultadoPois } from "@/components/estudos/pois";
import { resumoServicos } from "@/lib/servicosAcademias";
import { NOTA_MODALIDADES, type RespostaModalidades, avisoDaAdiada, leituraDeModalidades, tabelaDeModalidades } from "@/lib/modalidadesProcuradas";
import { NOTA_HYROX, type RespostaHyrox, leituraHyrox, ofertaHyrox } from "@/lib/hyroxAcademias";

const postEstudos = async <T = RespostaModalidades,>(corpo: object) => postEstudosComFila<T>(corpo);
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Modalidades já guardadas da cidade do ponto (para o PDF): só lê, nunca dispara busca na Apify. */
export async function modalidadesGuardadas(c: [number, number]): Promise<RespostaModalidades | null> {
  try { return await postEstudos({ acao: "modalidades-cidade", c }); } catch { return null; }
}
/** Academias Hyrox já guardadas da região do ponto (para o PDF): só lê, nunca dispara busca na Apify. */
export async function hyroxGuardado(c: [number, number]): Promise<RespostaHyrox | null> {
  try { return await postEstudos<RespostaHyrox>({ acao: "hyrox-academias", c }); } catch { return null; }
}
/** As concorrentes que entram na conta das modalidades (as mais próximas, sem World Gym); null antes de as academias da área carregarem. */
export const concorrentesDaArea = (pois: ResultadoPois | null | undefined) =>
  pois && pois.categoria === "academias" ? pois.lugares.filter((l) => l.rede !== "World Gym").slice(0, MAX_SERVICOS) : null;
/** Oferta de Hyrox nas concorrentes da área (null sem academias da área ou sem a lista do Hyrox). */
export function ofertaHyroxDaArea(pois: ResultadoPois | null | undefined, hyrox: RespostaHyrox | null | undefined) {
  const cs = concorrentesDaArea(pois);
  return cs && hyrox?.em ? ofertaHyrox(cs, hyrox.academias) : null;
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
  // "Buscar agora" (busca adiada pelo limite de 1 cidade por dia): pede de novo sem fechar o estudo
  const [tentativa, setTentativa] = useState(0);
  const [, setRelogio] = useState(0); // só para redesenhar quando der o horário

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
  }, [chave, podeBuscar, tentativa]); // eslint-disable-line react-hooks/exhaustive-deps

  // busca adiada: quando der o horário de liberar, a tela troca o aviso e mostra o botão sem precisar recarregar
  useEffect(() => {
    if (!res?.adiada || !res.tentarEm) return;
    const falta = Date.parse(res.tentarEm) - Date.now();
    if (!(falta > 0)) return;
    const t = setTimeout(() => setRelogio((n) => n + 1), Math.min(falta + 1000, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [res?.adiada, res?.tentarEm]);
  const adiada = res?.adiada ? avisoDaAdiada(res.cidade, res.tentarEm, Date.now()) : null;

  // academias parceiras do Hyrox da região: busca à parte (outro robô, sem o limite de 1 por dia), no mesmo jeito automático
  const [hyrox, setHyrox] = useState<RespostaHyrox | null>(null);
  const vivoH = useRef(0);
  useEffect(() => {
    setHyrox(null);
    const id = ++vivoH.current;
    (async () => {
      try {
        let j = await postEstudos<RespostaHyrox>({ acao: "hyrox-academias", c, ...(podeBuscar ? { iniciar: true } : {}) });
        if (vivoH.current !== id) return;
        setHyrox(j);
        for (let i = 0; j.busca && j.estado === "rodando" && i < 60 && vivoH.current === id; i++) {
          await espera(10_000);
          j = await postEstudos<RespostaHyrox>({ acao: "hyrox-academias", c, busca: j.busca });
          if (vivoH.current === id) setHyrox(j);
        }
      } catch { /* sem a lista do Hyrox, a linha fica "não medido" */ }
    })();
    return () => { vivoH.current++; };
  }, [chave, podeBuscar]); // eslint-disable-line react-hooks/exhaustive-deps

  const oferta = useMemo(() => ofertaDasConcorrentes(pois), [pois]);
  const hx = useMemo(() => ofertaHyroxDaArea(pois, hyrox), [pois, hyrox]);
  const linhas = useMemo(() => (res?.em ? tabelaDeModalidades(res, oferta, hx) : []), [res, oferta, hx]);
  const celulaHyrox = hyrox?.estado === "rodando" ? "buscando no Hyrox…" : hyrox?.semSaldo ? "limite do mês da Apify" : "não medido";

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
                  <td className="py-1.5 text-muted-foreground">{l.oferta ? `${l.oferta.n} de ${l.oferta.de}` : l.id === "hyrox" ? celulaHyrox : "horários e serviços ainda não buscados"}</td>
                </tr>))}</tbody>
            </table>
          </div>
          {hyrox?.em && <div className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-[12px]">
            <p className="font-medium text-foreground">Academias parceiras do Hyrox na região</p>
            <p className="mt-0.5 text-muted-foreground">{leituraHyrox(hyrox, hx)}</p>
            {hyrox.academias.length > 0 && <ul className="mt-1.5 grid gap-x-4 gap-y-0.5 text-muted-foreground sm:grid-cols-2">
              {hyrox.academias.map((h) => <li key={h.nome} className="flex justify-between gap-2"><span className="truncate">{h.nome}{hx?.naArea.includes(h) && <span className="ml-1 text-primary">· concorrente da área</span>}</span><span className="shrink-0 tabular-nums">~{h.km.toLocaleString("pt-BR")} km</span></li>)}
            </ul>}
          </div>}
          <p className="mt-2 text-[11px] text-muted-foreground">{NOTA_MODALIDADES} Lutas incluem quem procura escola de luta; natação depende de piscina. {NOTA_HYROX}</p>
        </>
        : adiada ? <div>
          <p className="text-sm text-muted-foreground">{adiada.texto}</p>
          {podeBuscar && adiada.liberada && <button type="button" onClick={() => { setRes(null); setTentativa((n) => n + 1); }}
            className="mt-2 rounded-md bg-primary px-3 py-1.5 text-[12.5px] font-medium text-primary-foreground hover:bg-primary/90">Buscar agora</button>}
        </div>
        : res?.semSaldo ? <p className="text-sm text-warning">Limite do mês da Apify quase no fim (o Atlas usa até 80%): a busca das modalidades fica para quando o mês renovar{res.renovaEm ? ` (${new Date(res.renovaEm).toLocaleDateString("pt-BR")})` : ""}.</p>
        : res ? <p className="text-sm text-muted-foreground">As modalidades de {res.cidade} ainda não foram buscadas.</p>
        : !erro ? <p className="text-sm text-muted-foreground">Carregando…</p> : null}
      {erro && <p role="alert" className="mt-2 text-[12px] font-medium text-red-700">{erro}</p>}
    </Secao>
  );
}
