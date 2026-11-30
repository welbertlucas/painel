// O que os alunos reclamam das concorrentes (Estudos de ponto). Pedido do dono, 29/11/2026.
// - Avaliações do Google das concorrentes do top 10 (rede primeiro, depois academias de musculação mais próximas; a escolha é feita na tela),
//   lidas pela Apify (robô oficial compass/Google-Maps-Reviews-Scraper, US$ 0,0006 por avaliação). Para a Apify vão só os ids do Google.
// - Pede as PIORES avaliações (as mais recentes quase sempre são nota 5 sem texto; teste de Goiânia, 29/11/2026), sem dado de quem escreveu
//   (`personalData: false`), e usa só as dos últimos 24 meses.
// - Cada reclamação (nota 1 a 3, com texto) é separada por tema pelo Jev (typesafe/jev-1.13 pelo OpenRouter; o dono autorizou mandar os textos
//   das avaliações, que são públicas). Chave OPENROUTER_API_KEY só na Vercel.
// - Guardado 90 dias por academia (estudos/reclamacoes/<id>.json) SÓ COM CONTAGENS: nunca o texto (cita funcionários pelo nome) nem autor.
// - Trava de custo: a mesma dos outros recursos (80% do limite do mês da Apify).
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes, idDaApify } from "./picoAcademias.js";

export class ErroReclamacoes extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO_AVALIACOES = "compass~Google-Maps-Reviews-Scraper";
export const VALIDADE_DIAS = 90, MAX_POR_PEDIDO = 10, AVALIACOES_POR_ACADEMIA = 15, MESES = 24;
/** Preço no plano gratuito, conferido em 29/11/2026: US$ 0,0006 por avaliação (+ US$ 0,00005 por início). */
export const CUSTO_POR_ACADEMIA = AVALIACOES_POR_ACADEMIA * 0.0006;
export const TETO_MINIMO = 0.5;
const BUSCA_PERDIDA_MS = 15 * 60e3;
const ID_OK = /^places\/[A-Za-z0-9_-]{10,200}$/;
const caminho = (id) => `estudos/reclamacoes/${String(id).replace(/^places\//, "")}.json`;
const caminhoBusca = (runId) => `estudos/reclamacoes-buscas/${runId}.json`;
const caminhoVazias = (id) => `estudos/reclamacoes-buscas/vazia-${String(id).replace(/^places\//, "")}.json`;
/** Buscas seguidas sem nenhuma avaliação (com só esta academia na busca) para contar como "sem avaliações no Google". */
export const BUSCAS_VAZIAS = 2;
const guardadoValido = (g, agora) => g && agora - Date.parse(g.em) < VALIDADE_DIAS * 864e5;

/** Temas (perguntas do Jev): uma condição por pergunta. Testado com reclamações reais de Goiânia em 29/11/2026 (horário, segurança e falta de
 * água entraram depois da busca real: eram queixas frequentes fora da lista). */
export const TEMAS = {
  lotacao: "A avaliação reclama de academia cheia, lotada, fila para aparelho ou pouco espaço?",
  aparelhos: "A avaliação reclama de aparelho quebrado, velho, em manutenção ou faltando?",
  limpeza: "A avaliação reclama de sujeira, mau cheiro, banheiro, vestiário, chuveiro ou falta de água (água fria, sanitário ruim)?",
  atendimento: "A avaliação reclama de atendimento, recepção, falta de funcionário ou de professor orientando?",
  calor: "A avaliação reclama de calor, abafamento ou ar-condicionado?",
  cobranca: "A avaliação reclama de preço, cobrança, taxa, multa ou dificuldade para cancelar?",
  estacionamento: "A avaliação reclama de estacionamento?",
  aulas: "A avaliação reclama de falta ou qualidade de aulas coletivas?",
  acesso: "A avaliação reclama de catraca, reconhecimento facial, aplicativo, Wi-Fi ou check-in (Wellhub/Gympass)?",
  horario: "A avaliação reclama do horário de funcionamento, de achar a academia fechada ou de ter deixado de abrir 24 horas?",
  seguranca: "A avaliação reclama de segurança, furto ou roubo?",
};
/** P(sim) do Jev a partir do qual o tema conta; entre 0,35 e 0,65 o Jev está em dúvida e o tema não conta. */
export const LIMIAR_JEV = 0.65;
const JEV_URL = "https://openrouter.ai/api/alpha/decisions", JEV_MODELO = "typesafe/jev-1.13";

export const entradaDoRoboAvaliacoes = (ids) => ({
  placeIds: ids, maxReviews: AVALIACOES_POR_ACADEMIA, reviewsSort: "lowestRanking", language: "pt-BR", reviewsOrigin: "google", personalData: false,
});
export const tetoDaBusca = (n) => Math.max(TETO_MINIMO, Math.round(n * CUSTO_POR_ACADEMIA * 1.5 * 1000) / 1000);

const limparTexto = (t) => String(t ?? "").replace(/<br\s*\/?>/gi, " ").replace(/\s+/g, " ").trim().slice(0, 1500);

/** Pergunta ao Jev os temas de uma reclamação. Devolve { tema: true/false } ou null quando o Jev não respondeu. */
export async function temasDaReclamacao(texto, { fetcher = fetch, chave = process.env.OPENROUTER_API_KEY } = {}) {
  const questions = Object.fromEntries(Object.entries(TEMAS).map(([k, q]) => [k, { type: "noul", instructions: q, criteria: { true: "sim, a avaliação reclama disso", false: "não reclama disso (ou elogia)" } }]));
  try {
    const r = await fetcher(JEV_URL, { method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: JEV_MODELO, state: texto, questions }) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j?.answers) return null;
    return Object.fromEntries(Object.keys(TEMAS).map((k) => [k, Number(j.answers[k]?.noul) >= LIMIAR_JEV]));
  } catch { return null; }
}

/** Faz `fn` em `itens` com no máximo `n` ao mesmo tempo. */
async function emLotes(itens, n, fn) {
  const fora = new Array(itens.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => { while (i < itens.length) { const k = i++; fora[k] = await fn(itens[k], k); } }));
  return fora;
}

/**
 * Resumo de uma academia a partir das avaliações que a Apify devolveu (só contagens).
 * { nota, total, lidas, reclamacoes, classificadas, temas: { tema: n }, manutencao: { "Mal cuidada": n, ... } }
 */
export async function resumoDaAcademia(itens, { agora = Date.now(), classificar = temasDaReclamacao } = {}) {
  const corte = agora - MESES * 30.44 * 864e5;
  const recentes = itens.filter((it) => Date.parse(it?.publishedAtDate) >= corte);
  const reclamacoes = recentes.filter((it) => Number(it?.stars) >= 1 && Number(it?.stars) <= 3 && limparTexto(it?.text).length >= 15);
  const respostas = await emLotes(reclamacoes, 4, (it) => classificar(limparTexto(it.text)));
  const temas = Object.fromEntries(Object.keys(TEMAS).map((k) => [k, respostas.filter((r) => r?.[k]).length]));
  const manutencao = {};
  for (const it of recentes) { const m = it?.reviewContext?.["Manutenção"]; if (m) { const k = String(m).slice(0, 40); manutencao[k] = (manutencao[k] ?? 0) + 1; } }
  const primeiro = itens.find((it) => it?.totalScore != null || it?.reviewsCount != null);
  return {
    nota: Number.isFinite(Number(primeiro?.totalScore)) ? Number(primeiro.totalScore) : null, total: Number(primeiro?.reviewsCount) || 0,
    lidas: recentes.length, reclamacoes: reclamacoes.length, classificadas: respostas.filter(Boolean).length, temas, manutencao,
  };
}

const paraTela = (g) => (g ? { nota: g.nota, total: g.total, lidas: g.lidas, reclamacoes: g.reclamacoes, classificadas: g.classificadas, temas: g.temas, manutencao: g.manutencao, ...(g.semAvaliacoes ? { semAvaliacoes: true } : {}) } : null);

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroReclamacoes("A busca de avaliações ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  const motivo = j?.error ? ` (detalhe: ${String(j.error.type ?? "").slice(0, 60)} ${String(j.error.message ?? "").slice(0, 200)})`.replace(/\s+\)/, ")") : ` (detalhe: erro ${r.status})`;
  // a conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo: a tela espera e tenta de novo sozinha (429), sem mostrar erro
  if (j?.error?.type === "concurrent-runs-limit-exceeded") throw new ErroReclamacoes("O serviço de busca está com outras buscas em andamento; esta começa em seguida.", 429);
  if (!r.ok || !j) throw new ErroReclamacoes(`O serviço de busca não respondeu agora. Tente de novo em instantes.${motivo}`, 502);
  return j;
}

/**
 * Grava o resumo de cada academia pedida, todas em paralelo (cabe no tempo da função). Não grava quando a Apify não trouxe nada da academia
 * ou quando o Jev não classificou todas as reclamações: guardar isso viraria "nenhuma reclamação" por 90 dias. Fica para a próxima abertura.
 * Academia já guardada (outra conferência da mesma busca chegou antes) não é classificada de novo.
 */
async function guardarResultado(busca, itens, agora, opcoes) {
  const porId = new Map();
  for (const it of Array.isArray(itens) ? itens : []) if (it?.placeId) { const k = String(it.placeId); if (!porId.has(k)) porId.set(k, []); porId.get(k).push(it); }
  const em = new Date(agora).toISOString();
  // a busca trouxe avaliações de outras academias e nenhuma desta: ela não tem avaliação no Google (academia nova). Guarda isso por 90 dias,
  // senão seria pedida de novo a cada abertura (visto em Goiânia, 29/11/2026). Se a busca não trouxe nada de ninguém, foi falha: não guarda.
  // Quando a busca era só desta academia e não trouxe nada, não dá para saber se falhou ou se ela não tem avaliação: na 2ª busca seguida
  // sem nada, conta como "sem avaliações" (antes disso, ela era pedida de novo a cada abertura; visto em Goiânia, 29/11/2026).
  const algumaVeio = porId.size > 0;
  await Promise.all(busca.ids.map(async (id) => {
    const lista = porId.get(idDaApify(id)) ?? [];
    if (guardadoValido(await lerJson(caminho(id)), agora)) return;
    if (!lista.length) {
      const vazias = algumaVeio ? null : ((await lerJson(caminhoVazias(id)))?.vezes ?? 0) + 1;
      if (vazias != null && vazias < BUSCAS_VAZIAS) { await gravarJson(caminhoVazias(id), { vezes: vazias, em }); return; }
      await gravarJson(caminho(id), { em, id, semAvaliacoes: true, nota: null, total: 0, lidas: 0, reclamacoes: 0, classificadas: 0, temas: {}, manutencao: {} });
      return;
    }
    const resumo = await resumoDaAcademia(lista, { agora, ...opcoes });
    if (resumo.classificadas < resumo.reclamacoes) return;
    await gravarJson(caminho(id), { em, id, ...resumo });
  }));
}

/**
 * Reclamações das academias pedidas (até 10, ids conferidos e só os da busca de academias da mesma área, por `permitidos`).
 * - Sem `iniciar` nem `busca`: só o guardado (não gasta nada).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): busca as que faltam, se couber na folga do mês.
 * - `busca: <id>`: confere uma busca disparada antes; quando termina, o Jev separa os temas e o resumo é guardado.
 * Devolve { porId, faltam, busca?, estado?, semSaldo?, renovaEm?, semChave? }.
 */
export async function reclamacoesDasAcademias(pedido, { fetcher = fetch, agora = Date.now(), permitidos = null, classificar } = {}) {
  const ids = Array.isArray(pedido?.ids) ? [...new Set(pedido.ids.map(String))] : [];
  if (!ids.length || ids.length > MAX_POR_PEDIDO || !ids.every((x) => ID_OK.test(x))) throw new ErroReclamacoes(`Mande de 1 a ${MAX_POR_PEDIDO} academias.`);
  if (permitidos) { const ok = await permitidos(); if (!ids.every((x) => ok.has(x))) throw new ErroReclamacoes("Academia fora da busca desta área."); }
  const opcoes = { classificar: classificar ?? ((t) => temasDaReclamacao(t, { fetcher })) };

  let estado = null, busca = null;
  if (pedido?.busca) {
    busca = String(pedido.busca);
    if (!/^[A-Za-z0-9]{8,40}$/.test(busca)) throw new ErroReclamacoes("Busca inválida.");
    const reg = await lerJson(caminhoBusca(busca));
    if (!reg) throw new ErroReclamacoes("Busca não encontrada.", 404);
    if (reg.terminada) estado = reg.estado;
    else {
      const token = chaveApify();
      const run = (await apify(`/actor-runs/${busca}`, { token, fetcher })).data ?? {};
      if (run.status === "SUCCEEDED") {
        const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=placeId,stars,text,publishedAtDate,totalScore,reviewsCount,reviewContext`, { token, fetcher });
        await guardarResultado(reg, itens, agora, opcoes);
        estado = "pronta";
      } else if (["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) estado = "falhou";
      else estado = agora - Date.parse(reg.em) > BUSCA_PERDIDA_MS ? "falhou" : "rodando";
      if (estado !== "rodando") await gravarJson(caminhoBusca(busca), { ...reg, terminada: true, estado, custoUsd: Number(run.usageTotalUsd ?? 0) || null });
    }
  }

  const guardados = Object.fromEntries(await Promise.all(ids.map(async (id) => { const g = await lerJson(caminho(id)); return [id, guardadoValido(g, agora) ? g : null]; })));
  const faltam = ids.filter((id) => !guardados[id] && idDaApify(id));
  const resposta = { porId: Object.fromEntries(ids.map((id) => [id, paraTela(guardados[id])])), faltam: faltam.length };
  if (estado === "rodando") return { ...resposta, busca, estado };
  if (estado) resposta.estado = estado;
  if (!pedido?.iniciar || !faltam.length) return resposta;

  // sem a chave do Jev não adianta pagar as avaliações: não busca (a tela mostra "ainda não configurada", sem erro)
  if (!process.env.OPENROUTER_API_KEY) return { ...resposta, semChave: true };
  const token = chaveApify();
  const { folga, renovaEm } = await folgaDoMes({ token, fetcher });
  const cabem = Math.min(faltam.length, Math.floor(folga / CUSTO_POR_ACADEMIA));
  if (cabem < 1) return { ...resposta, semSaldo: true, renovaEm };
  const lote = faltam.slice(0, cabem);
  const run = (await apify(`/acts/${ROBO_AVALIACOES}/runs?maxTotalChargeUsd=${tetoDaBusca(lote.length)}&timeout=600`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboAvaliacoes(lote.map(idDaApify)) })).data;
  if (!run?.id) throw new ErroReclamacoes("A busca não começou agora.", 502);
  await gravarJson(caminhoBusca(run.id), { em: new Date(agora).toISOString(), ids: lote, terminada: false });
  return { ...resposta, busca: run.id, estado: "rodando", ...(cabem < faltam.length ? { semSaldo: true, renovaEm } : {}) };
}
