// Lançamentos imobiliários perto do ponto (Estudos de ponto): prédios novos e na planta à venda na cidade, pela seção de lançamentos do
// ZAP Imóveis, lida pela Apify (o mesmo robô dos aluguéis, memo23/zapimoveis-scraper). Pedido do dono, 29/11/2026.
// - Por quê: moradores e renda do estudo vêm do Censo 2022; lançamento mostra onde vai morar mais gente nos próximos anos.
// - Para a Apify vai só a cidade (a mesma regra dos aluguéis: a cidade sai da posição pelo Mapbox); o filtro da área de 10 min é feito na tela.
// - O ZAP não informa quantos apartamentos cada prédio tem, nem a situação da obra na lista: a conta é em lançamentos (teste de 29/11/2026).
// - Cada cidade fica guardada 30 dias (estudos/lancamentos/<uf>-<cidade>.json), só com dados do anúncio (sem telefone nem corretor).
// - Trava de custo: a mesma dos outros recursos (80% do limite do mês da Apify).
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes } from "./picoAcademias.js";
import { cidadeDaPosicao, chaveCidade, slugCidade } from "./aluguelImoveis.js";

export class ErroLancamentos extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO_LANCAMENTOS = "memo23~zapimoveis-scraper";
export const VALIDADE_LANCAMENTOS_DIAS = 30;
/** Limite do robô no plano gratuito: 100 anúncios por busca (Goiânia tinha 45 lançamentos em 29/11/2026). */
export const MAX_LANCAMENTOS = 100;
/** Preço no plano gratuito, conferido em 28/11/2026: US$ 0,0015 por anúncio + US$ 0,0005 por busca. */
export const CUSTO_MAX = MAX_LANCAMENTOS * 0.0015 + 0.0005;
/** A Apify recusa teto de gasto menor que US$ 1,00 neste robô; o gasto real fica no limite de anúncios. */
const TETO_ROBO = 1;
const BUSCA_PERDIDA_MS = 15 * 60e3;
const caminho = (chave) => `estudos/lancamentos/${chave}.json`;
const caminhoBusca = (runId) => `estudos/lancamentos-buscas/${runId}.json`;
const caminhoAndamento = (chave) => `estudos/lancamentos-buscas/cidade-${chave}.json`;
const guardadoValido = (g, agora) => g?.em && agora - Date.parse(g.em) < VALIDADE_LANCAMENTOS_DIAS * 864e5;

/** Endereço da seção de lançamentos do ZAP da cidade (conferido no site em 29/11/2026). */
export const enderecoDosLancamentos = ({ cidade, uf }) => `https://www.zapimoveis.com.br/lancamentos/imoveis/${String(uf).toLowerCase()}+${slugCidade(cidade)}/`;
export const entradaDoRoboLancamentos = (url) => ({ startUrls: [url], maxItems: MAX_LANCAMENTOS, maxItemsPerSearch: MAX_LANCAMENTOS, maxConcurrency: 2, maxRequestRetries: 3 });

/** "https://www.zapimoveis.com.br/lancamentos/now-laguna-id-2835706213/" -> "Now Laguna". */
export function nomeDoLink(url) {
  const m = String(url ?? "").match(/\/lancamentos\/([a-z0-9-]+?)-id-\d+/i);
  if (!m) return null;
  return m[1].split("-").filter(Boolean).map((p) => (p.length <= 2 && !/\d/.test(p) ? p : p[0].toUpperCase() + p.slice(1))).join(" ");
}

/** Um anúncio do robô -> lançamento do Atlas; null quando não é lançamento ou não tem preço. */
export function lancamentoDoAnuncio(it) {
  if (it?.listingType && it.listingType !== "DEVELOPMENT") return null;
  const preco = Number(it?.price) || 0;
  if (preco <= 0) return null;
  const lat = Number(it?.latitude), lng = Number(it?.longitude);
  const url = /^https:\/\/www\.zapimoveis\.com\.br\/lancamentos\//.test(String(it?.url ?? "")) ? String(it.url).split("?")[0] : null;
  return {
    id: String(it?.listingId ?? url ?? `${lat},${lng},${preco}`), nome: nomeDoLink(url) ?? "Lançamento", preco: Math.round(preco),
    area: Number(it?.usableArea) > 0 ? Math.round(Number(it.usableArea)) : null, bairro: it?.neighborhood ? String(it.neighborhood).slice(0, 80) : null,
    c: it?.latitude != null && it?.longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5] : null,
    desde: it?.createdAt ? String(it.createdAt).slice(0, 10) : null, url,
  };
}
const semRepetidos = (xs) => { const vistos = new Set(); return xs.filter((x) => (vistos.has(x.id) ? false : (vistos.add(x.id), true))); };

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroLancamentos("A busca de lançamentos ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  const motivo = j?.error ? ` (detalhe: ${String(j.error.type ?? "").slice(0, 60)} ${String(j.error.message ?? "").slice(0, 200)})`.replace(/\s+\)/, ")") : ` (detalhe: erro ${r.status})`;
  // a conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo: a tela espera e tenta de novo sozinha (429), sem mostrar erro
  if (j?.error?.type === "concurrent-runs-limit-exceeded") throw new ErroLancamentos("O serviço de busca está com outras buscas em andamento; esta começa em seguida.", 429);
  if (!r.ok || !j) throw new ErroLancamentos(`O serviço de busca não respondeu agora. Tente de novo em instantes.${motivo}`, 502);
  return j;
}

const CAMPOS = "listingId,url,listingType,price,usableArea,neighborhood,latitude,longitude,createdAt";

/**
 * Lançamentos à venda na cidade do ponto.
 * - Sem `iniciar` nem `busca`: só o guardado (não gasta nada).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): busca se a cidade não tem busca dos últimos 30 dias, dentro da folga do mês.
 * - `busca: <id>`: confere uma busca disparada antes; quando termina, guarda e devolve.
 * Devolve { cidade, uf, em, lancamentos, total, estado?, busca?, semSaldo?, renovaEm?, semCidade? }.
 */
export async function lancamentosDaCidade(pedido, { fetcher = fetch, agora = Date.now(), cidadeDe = (c) => cidadeDaPosicao(c, { fetcher }) } = {}) {
  const c = Array.isArray(pedido?.c) ? pedido.c.map(Number) : [];
  if (c.length !== 2 || !c.every(Number.isFinite) || c[0] < -34 || c[0] > 6 || c[1] < -75 || c[1] > -32) throw new ErroLancamentos("Posição inválida.");
  const cid = await cidadeDe(c);
  if (!cid) return { semCidade: true, em: null, lancamentos: [], total: 0 };
  const chave = chaveCidade(cid);
  let guardado = await lerJson(caminho(chave));
  const resposta = (extra = {}) => ({ ...cid, em: guardado?.em ?? null, lancamentos: guardado?.lancamentos ?? [], total: guardado?.total ?? 0, ...extra });

  if (pedido?.busca) {
    const busca = String(pedido.busca);
    if (!/^[A-Za-z0-9]{8,40}$/.test(busca)) throw new ErroLancamentos("Busca inválida.");
    const reg = await lerJson(caminhoBusca(busca));
    if (!reg || reg.chave !== chave) throw new ErroLancamentos("Busca não encontrada.", 404);
    if (reg.terminada) return resposta({ estado: reg.estado });
    const token = chaveApify();
    const run = (await apify(`/actor-runs/${busca}`, { token, fetcher })).data ?? {};
    let estado;
    if (run.status === "SUCCEEDED") {
      const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=${CAMPOS}`, { token, fetcher });
      const lancamentos = semRepetidos((Array.isArray(itens) ? itens : []).map(lancamentoDoAnuncio).filter(Boolean));
      guardado = { em: new Date(agora).toISOString(), ...cid, lancamentos, total: lancamentos.length };
      await gravarJson(caminho(chave), guardado);
      estado = "pronta";
    } else if (["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) estado = "falhou";
    else estado = agora - Date.parse(reg.em) > BUSCA_PERDIDA_MS ? "falhou" : "rodando";
    if (estado === "rodando") return resposta({ busca, estado });
    await gravarJson(caminhoBusca(busca), { ...reg, terminada: true, estado, custoUsd: Number(run.usageTotalUsd ?? 0) || null });
    return resposta({ estado });
  }

  if (!pedido?.iniciar || guardadoValido(guardado, agora)) return resposta();

  // uma busca por cidade de cada vez: se outra pessoa acabou de disparar a mesma cidade, acompanha a dela
  const andamento = await lerJson(caminhoAndamento(chave));
  if (andamento?.busca && agora - Date.parse(andamento.em) < BUSCA_PERDIDA_MS) {
    const reg = await lerJson(caminhoBusca(andamento.busca));
    if (reg && !reg.terminada) return resposta({ busca: andamento.busca, estado: "rodando" });
  }
  const token = chaveApify();
  const { folga, renovaEm } = await folgaDoMes({ token, fetcher });
  if (folga < CUSTO_MAX) return resposta({ semSaldo: true, renovaEm });
  const run = (await apify(`/acts/${ROBO_LANCAMENTOS}/runs?maxTotalChargeUsd=${TETO_ROBO}&timeout=300`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboLancamentos(enderecoDosLancamentos(cid)) })).data;
  if (!run?.id) throw new ErroLancamentos("A busca não começou agora.", 502);
  const em = new Date(agora).toISOString();
  await gravarJson(caminhoBusca(run.id), { em, chave, terminada: false });
  await gravarJson(caminhoAndamento(chave), { em, busca: run.id });
  return resposta({ busca: run.id, estado: "rodando" });
}
