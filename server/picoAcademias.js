// Horários de pico das academias concorrentes (Estudos de ponto), pelo "Popular times" do Google Maps lido pela Apify
// (robô compass/crawler-google-places, só a página do lugar: sem avaliações, fotos ou contatos). Pedido do dono, 28/11/2026.
// - Para a Apify vão só os ids do Google das academias (a busca de academias da área já tem); nada de nome, endereço ou ponto estudado.
// - Cada lugar fica guardado 90 dias no Blob (estudos/pico/<id>.json) com a curva de lotação e, desde 29/11/2026, o nome e a posição no Google
//   (dados públicos do estabelecimento, para a camada "Movimento da região"): o mesmo lugar não é pago de novo.
// - Trava de custo (plano gratuito da Apify, US$ 5/mês): antes de cada busca consulta o gasto do mês na Apify e não busca se passaria de 80%;
//   cada busca vai com teto de gasto na própria Apify. A chave (APIFY_TOKEN) fica só na Vercel e nunca vai para o navegador.
// - A busca leva de 1 a 3 minutos: o servidor dispara e a tela pergunta de novo (acao "pico-academias" com `busca`) até terminar.
// Os números são relativos ao pico de cada academia (100 = hora mais cheia dela na semana), não contam pessoas.
import { lerJson, gravarJson } from "./armazem.js";

export class ErroPico extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO = "compass~crawler-google-places";
export const VALIDADE_DIAS = 90, MAX_POR_PEDIDO = 20;
/** Preço por academia (página completa) no plano gratuito, conferido em 28/11/2026: US$ 0,004 o lugar + US$ 0,002 a página. */
export const CUSTO_POR_ACADEMIA = 0.006;
/** Parte do limite do mês da Apify que o Atlas pode gastar (o resto fica de folga para outros usos da conta). */
export const PARTE_DO_LIMITE = 0.8;
/** Busca disparada há mais que isto e ainda sem resposta é dada como perdida (a tela pode pedir de novo). */
const BUSCA_PERDIDA_MS = 15 * 60e3;

const ID_OK = /^places\/[A-Za-z0-9_-]{10,200}$/;
/** A Apify só aceita o id clássico do Google (27 caracteres começando com ChIJ ou GhIJ). */
export const idDaApify = (id) => { const s = String(id ?? "").replace(/^places\//, ""); return /^[CG]hIJ[A-Za-z0-9_-]{23}$/.test(s) ? s : null; };
const caminho = (id) => `estudos/pico/${String(id).replace(/^places\//, "")}.json`;
const caminhoBusca = (runId) => `estudos/pico-buscas/${runId}.json`;
const caminhoVazias = (id) => `estudos/pico-buscas/vazia-${String(id).replace(/^places\//, "")}.json`;
/** Buscas seguidas que terminam sem trazer nada de ninguém até a academia contar como "sem dados" (a mesma regra das reclamações). */
export const BUSCAS_VAZIAS = 2;
const guardadoValido = (g, agora) => g && agora - Date.parse(g.em) < VALIDADE_DIAS * 864e5;

/** Dias como o Google Maps/Apify chamam, na ordem domingo = 0 ... sábado = 6. */
const DIAS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
/**
 * Curva da semana a partir do `popularTimesHistogram` da Apify: 7 listas (domingo a sábado) de 24 números (0 a 100, por hora).
 * Hora sem dado fica 0. Devolve null quando o Google não tem horário de pico para o lugar.
 */
export function curvaDaSemana(hist) {
  if (!hist || typeof hist !== "object") return null;
  const dias = DIAS.map((d) => {
    const h = Array(24).fill(0);
    for (const p of Array.isArray(hist[d]) ? hist[d] : []) {
      const hora = Number(p?.hour), v = Number(p?.occupancyPercent);
      if (Number.isInteger(hora) && hora >= 0 && hora < 24 && Number.isFinite(v)) h[hora] = Math.max(0, Math.min(100, Math.round(v)));
    }
    return h;
  });
  return dias.some((h) => h.some((v) => v > 0)) ? dias : null;
}

/** O que a tela recebe de cada academia: a curva, "sem dados" (o Google não tem) ou null (ainda não buscada / falhou). */
const paraTela = (g) => (g ? { ...(g.semDados ? { semDados: true } : { dias: g.dias }), ...(g.nome ? { nome: g.nome } : {}), ...(g.c ? { c: g.c } : {}) } : null);

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroPico("A busca de horários de pico ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  // o motivo que a Apify dá (tipo e mensagem do erro) vai junto: não traz a chave
  const motivo = j?.error ? ` (detalhe: ${String(j.error.type ?? "").slice(0, 60)} ${String(j.error.message ?? "").slice(0, 200)})`.replace(/\s+\)/, ")") : ` (detalhe: erro ${r.status})`;
  // a conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo: a tela espera e tenta de novo sozinha (429), sem mostrar erro
  if (j?.error?.type === "concurrent-runs-limit-exceeded") throw new ErroPico("O serviço de busca está com outras buscas em andamento; esta começa em seguida.", 429);
  if (!r.ok || !j) throw new ErroPico(`O serviço de busca não respondeu agora. Tente de novo em instantes.${motivo}`, 502);
  return j;
}

/** Quanto ainda dá para gastar no mês sem passar de 80% do limite da conta da Apify (em US$). */
export async function folgaDoMes({ token, fetcher = fetch }) {
  const d = (await apify("/users/me/limits", { token, fetcher })).data;
  const limite = Number(d?.limits?.maxMonthlyUsageUsd), usado = Number(d?.current?.monthlyUsageUsd);
  if (!Number.isFinite(limite) || !Number.isFinite(usado) || limite <= 0) throw new ErroPico("Não deu para conferir o saldo de buscas agora.", 502);
  return { folga: Math.max(0, limite * PARTE_DO_LIMITE - usado), renovaEm: d?.monthlyUsageCycle?.endAt ?? null };
}

/** Entrada do robô: só os ids, só a página do lugar, em português; nenhum extra pago. */
export const entradaDoRobo = (ids) => ({
  placeIds: ids, scrapePlaceDetailPage: true, language: "pt-BR", maxCrawledPlacesPerSearch: ids.length,
  maxReviews: 0, maxImages: 0, maxQuestions: 0, includeWebResults: false, scrapeContacts: false, scrapeDirectories: false,
  scrapeTableReservationProvider: false, scrapeOrderOnline: false, enableCompetitorAnalysis: false, maximumLeadsEnrichmentRecords: 0,
});
/**
 * Teto de gasto da busca na própria Apify: o preço das academias com 50% de folga, e no mínimo US$ 0,50 (a Apify recusa teto menor; visto em
 * 28/11/2026). O gasto real fica no preço das academias pedidas: o robô só abre os ids enviados (`placeIds` e `maxCrawledPlacesPerSearch`).
 */
export const TETO_MINIMO = 0.5;
export const tetoDaBusca = (n) => Math.max(TETO_MINIMO, Math.round(n * CUSTO_POR_ACADEMIA * 1.5 * 1000) / 1000);

/**
 * Grava o resultado de uma busca terminada: cada academia pedida fica com a curva ou com "sem dados".
 * Academia que não voltou da Apify (lugar fechado ou que o Google não acha mais): antes ficava sem guardar e era pedida de novo a cada abertura
 * do estudo, gastando saldo toda vez (corrigido em 30/11/2026, como já era nas reclamações). Agora:
 * - a busca trouxe outras academias e não esta: guarda "sem dados" por 90 dias;
 * - a busca não trouxe nada de ninguém (pode ter sido falha): só na 2ª busca seguida assim ela conta como "sem dados".
 */
async function guardarResultado(busca, itens, agora) {
  const porIdApify = new Map();
  for (const it of Array.isArray(itens) ? itens : []) if (it?.placeId) porIdApify.set(String(it.placeId), it);
  const em = new Date(agora).toISOString();
  const algumaVeio = porIdApify.size > 0;
  await Promise.all(busca.ids.map(async (id) => {
    const it = porIdApify.get(idDaApify(id));
    if (!it) {
      const vazias = algumaVeio ? null : ((await lerJson(caminhoVazias(id)))?.vezes ?? 0) + 1;
      if (vazias != null && vazias < BUSCAS_VAZIAS) { await gravarJson(caminhoVazias(id), { vezes: vazias, em }); return; }
      await gravarJson(caminho(id), { em, id, semDados: true, naoVoltou: true });
      return;
    }
    const dias = curvaDaSemana(it.popularTimesHistogram);
    // o nome vai junto (o movimento da região mostra quais lugares entraram; nas academias a tela já tem o nome)
    const nome = it.title ? String(it.title).slice(0, 120) : null;
    // posição (a camada "Movimento da região" põe o lugar no mapa)
    const lat = Number(it.location?.lat), lng = Number(it.location?.lng);
    const c = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5] : null;
    await gravarJson(caminho(id), { em, id, ...(dias ? { dias } : { semDados: true }), ...(nome ? { nome } : {}), ...(c ? { c } : {}) });
  }));
}

/**
 * Horários de pico das academias pedidas (até 20, ids conferidos e só os da busca de academias da mesma área, por `permitidos`).
 * - Sem `iniciar` nem `busca`: só o que já está guardado (não gasta nada; qualquer perfil que vê o estudo).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): dispara a busca das que faltam, se couber na folga do mês.
 * - `busca: <id>`: confere uma busca disparada antes; quando termina, guarda e devolve.
 * Devolve { porId, faltam, busca?, estado?, semSaldo?, renovaEm? }.
 */
export async function picoDasAcademias(pedido, { fetcher = fetch, agora = Date.now(), permitidos = null } = {}) {
  const ids = Array.isArray(pedido?.ids) ? [...new Set(pedido.ids.map(String))] : [];
  if (!ids.length || ids.length > MAX_POR_PEDIDO || !ids.every((x) => ID_OK.test(x))) throw new ErroPico(`Mande de 1 a ${MAX_POR_PEDIDO} academias.`);
  if (permitidos) { const ok = await permitidos(); if (!ids.every((x) => ok.has(x))) throw new ErroPico("Academia fora da busca desta área."); }

  let estado = null, busca = null;
  if (pedido?.busca) {
    busca = String(pedido.busca);
    if (!/^[A-Za-z0-9]{8,40}$/.test(busca)) throw new ErroPico("Busca inválida.");
    const reg = await lerJson(caminhoBusca(busca));
    if (!reg) throw new ErroPico("Busca não encontrada.", 404);
    if (reg.terminada) estado = reg.estado;
    else {
      const token = chaveApify();
      const run = (await apify(`/actor-runs/${busca}`, { token, fetcher })).data ?? {};
      if (run.status === "SUCCEEDED") {
        const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=placeId,title,location,popularTimesHistogram`, { token, fetcher });
        await guardarResultado(reg, itens, agora);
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

  // dispara a busca das que faltam, se couber na folga do mês (80% do limite da conta da Apify)
  const token = chaveApify();
  const { folga, renovaEm } = await folgaDoMes({ token, fetcher });
  const cabem = Math.min(faltam.length, Math.floor(folga / CUSTO_POR_ACADEMIA));
  if (cabem < 1) return { ...resposta, semSaldo: true, renovaEm };
  const lote = faltam.slice(0, cabem);
  const run = (await apify(`/acts/${ROBO}/runs?maxTotalChargeUsd=${tetoDaBusca(lote.length)}&timeout=600`, { token, fetcher, metodo: "POST", corpo: entradaDoRobo(lote.map(idDaApify)) })).data;
  if (!run?.id) throw new ErroPico("A busca não começou agora.", 502);
  await gravarJson(caminhoBusca(run.id), { em: new Date(agora).toISOString(), ids: lote, terminada: false });
  return { ...resposta, busca: run.id, estado: "rodando", ...(cabem < faltam.length ? { semSaldo: true, renovaEm } : {}) };
}
