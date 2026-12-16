// Imóveis comerciais para alugar perto do ponto (Estudos de ponto), pelos anúncios do ZAP Imóveis (que traz os mesmos do Viva Real),
// lidos pela Apify (robô memo23/zapimoveis-scraper). Pedido do dono, 28/11/2026.
// - Para a Apify vão só a cidade e os filtros (aluguel; loja/salão, prédio inteiro e galpão; 800 m² ou mais). Nunca o ponto estudado:
//   a cidade sai da posição pelo Mapbox (o mesmo que já desenha a área de 10 min) e o filtro da área de 10 min é feito na tela.
// - Uma busca por tipo de imóvel: no plano gratuito o robô entrega no máximo 100 anúncios por busca (visto em 28/11/2026: numa busca só,
//   os galpões de Goiânia ocupavam tudo e nenhum prédio inteiro entrava).
// - Cada cidade fica guardada 30 dias no Blob (estudos/aluguel/<uf>-<cidade>.json), só com os dados do anúncio (sem telefone nem corretor).
// - Trava de custo (plano gratuito da Apify, US$ 5/mês): a mesma do horário de pico (picoAcademias.js): antes de buscar confere o gasto do
//   mês e não busca se passaria de 80%. A chave (APIFY_TOKEN) fica só na Vercel.
// - A busca leva de 20 s a 2 minutos: o servidor dispara e a tela pergunta de novo (`busca`) até terminar.
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes } from "./picoAcademias.js";

export class ErroAluguel extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO_ALUGUEL = "memo23~zapimoveis-scraper";
export const VALIDADE_ALUGUEL_DIAS = 30;
/** Menor imóvel que serve para uma World Gym (decisão do dono, 28/11/2026). */
export const AREA_MINIMA = 800;
/** Preço no plano gratuito, conferido em 28/11/2026: US$ 0,0015 por anúncio + US$ 0,0005 por busca. */
export const CUSTO_POR_ANUNCIO = 0.0015, CUSTO_INICIO = 0.0005;
/** Limite do robô no plano gratuito: 100 anúncios por busca. */
export const MAX_POR_TIPO = 100;
/** Custo máximo de uma busca de um tipo. */
export const CUSTO_MAX_TIPO = MAX_POR_TIPO * CUSTO_POR_ANUNCIO + CUSTO_INICIO;
/** A Apify recusa teto de gasto menor que US$ 1,00 neste robô; o gasto real fica no limite de anúncios. */
const TETO_ROBO = 1;
const BUSCA_PERDIDA_MS = 15 * 60e3;
/** Tipos do ZAP, na ordem de prioridade (se a folga do mês não der para os três, o galpão fica de fora primeiro). */
const TIPOS = [
  { caminho: "loja-salao", tipos: "ponto-comercial_comercial", unitType: "BUSINESS", rotulo: "Loja / salão" },
  { caminho: "predio-inteiro", tipos: "predio_comercial", unitType: "COMMERCIAL_BUILDING", rotulo: "Prédio inteiro" },
  { caminho: "galpao-deposito-armazem", tipos: "galpao_comercial", unitType: "SHED_DEPOSIT_WAREHOUSE", rotulo: "Galpão" },
];
const UFS = new Set("AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" "));

/** "Aparecida de Goiânia" -> "aparecida-de-goiania" (como o ZAP escreve a cidade no endereço da busca). */
export const slugCidade = (nome) => String(nome ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
export const chaveCidade = ({ cidade, uf }) => `${String(uf).toLowerCase()}-${slugCidade(cidade)}`;
const caminho = (chave) => `estudos/aluguel/${chave}.json`;
const caminhoBusca = (runId) => `estudos/aluguel-buscas/${runId}.json`;
const caminhoAndamento = (chave) => `estudos/aluguel-buscas/cidade-${chave}.json`;
/** Busca guardada que ainda vale: até 30 dias e completa (a incompleta, por falha ou limite do mês, é refeita sozinha na próxima abertura). */
const guardadoValido = (g, agora) => g?.em && !g.incompleta && agora - Date.parse(g.em) < VALIDADE_ALUGUEL_DIAS * 864e5;

/** Endereços de busca do ZAP da cidade: um por tipo, aluguel, 800 m² ou mais (conferidos no site em 28/11/2026). */
export const enderecosDaBusca = ({ cidade, uf }) => TIPOS.map((t) => `https://www.zapimoveis.com.br/aluguel/${t.caminho}/${String(uf).toLowerCase()}+${slugCidade(cidade)}/?tipos=${t.tipos}&areaMinima=${AREA_MINIMA}`);
export const entradaDoRoboAluguel = (url) => ({ startUrls: [url], maxItems: MAX_POR_TIPO, maxItemsPerSearch: MAX_POR_TIPO, maxConcurrency: 2, maxRequestRetries: 3 });

/** Cidade e estado de uma posição (Mapbox, reverso, só o município). */
export async function cidadeDaPosicao(c, { chave = process.env.MAPBOX_TOKEN, fetcher = fetch } = {}) {
  if (!chave) throw new ErroAluguel("A busca de cidade ainda não foi configurada no servidor.", 503);
  const url = `https://api.mapbox.com/search/geocode/v6/reverse?longitude=${c[1]}&latitude=${c[0]}&language=pt&limit=1&types=place&access_token=${encodeURIComponent(chave)}`;
  let j;
  try { j = await (await fetcher(url)).json(); } catch { throw new ErroAluguel("O serviço de mapas não respondeu agora.", 502); }
  const p = j?.features?.[0]?.properties;
  const cidade = p?.context?.place?.name ?? p?.name ?? null;
  const uf = String(p?.context?.region?.region_code ?? "").toUpperCase();
  return cidade && UFS.has(uf) ? { cidade, uf } : null;
}

/** Um anúncio do robô -> o que o Atlas guarda (sem anunciante, telefone ou fotos). null quando não serve (área ou preço faltando ou fora do razoável). */
export function imovelDoAnuncio(it) {
  const area = Number(it?.usableArea) || Number(it?.totalArea) || 0, aluguel = Number(it?.price) || 0;
  if (area < AREA_MINIMA || aluguel <= 0) return null;
  // menos de R$ 3 por m² é erro do anunciante (ex.: R$ 550 por 1.247 m²); mais de R$ 300 é preço de venda posto como aluguel
  // (ex.: R$ 3 milhões por 966 m²); mais de 10 mil m² é terreno ou área inteira (ex.: 25 mil m² como "loja"). Vistos em Goiânia, 28/11/2026.
  if (aluguel / area < 3 || aluguel / area > 300 || area > 10_000) return null;
  const lat = Number(it?.latitude), lng = Number(it?.longitude);
  // o robô chama o prédio inteiro de COMMERCIAL_BUILDING ou BUILDING (visto em Goiânia, 28/11/2026)
  const tipo = it?.unitType === "BUILDING" ? "Prédio inteiro" : TIPOS.find((t) => t.unitType === it?.unitType)?.rotulo ?? "Comercial";
  const url = /^https:\/\/www\.zapimoveis\.com\.br\//.test(String(it?.url ?? "")) ? String(it.url) : null;
  return {
    id: String(it?.listingId ?? url ?? `${lat},${lng},${area},${aluguel}`), tipo, area: Math.round(area), aluguel: Math.round(aluguel),
    condominio: Number(it?.monthlyCondoFee) > 0 ? Math.round(Number(it.monthlyCondoFee)) : null,
    bairro: it?.neighborhood ? String(it.neighborhood).slice(0, 80) : null, rua: it?.street ? String(it.street).slice(0, 100) : null,
    c: it?.latitude != null && it?.longitude != null && Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5] : null, url,
  };
}
/** O mesmo imóvel anunciado várias vezes (imobiliárias diferentes, ou a mesma repetindo): fica um só, pelo id e por rua + bairro + área + aluguel. */
export function semRepetidos(imoveis) {
  const vistos = new Set(), fora = [];
  for (const im of imoveis) {
    const k1 = `id:${im.id}`, k2 = `${im.rua ?? ""}|${im.bairro ?? ""}|${im.area}|${im.aluguel}`;
    if (vistos.has(k1) || vistos.has(k2)) continue;
    vistos.add(k1); vistos.add(k2); fora.push(im);
  }
  return fora;
}

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroAluguel("A busca de imóveis ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  const motivo = j?.error ? ` (detalhe: ${String(j.error.type ?? "").slice(0, 60)} ${String(j.error.message ?? "").slice(0, 200)})`.replace(/\s+\)/, ")") : ` (detalhe: erro ${r.status})`;
  // a conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo: a tela espera e tenta de novo sozinha (429), sem mostrar erro
  if (j?.error?.type === "concurrent-runs-limit-exceeded") throw new ErroAluguel("O serviço de busca está com outras buscas em andamento; esta começa em seguida.", 429);
  if (!r.ok || !j) throw new ErroAluguel(`O serviço de busca não respondeu agora. Tente de novo em instantes.${motivo}`, 502);
  return j;
}

const CAMPOS = "listingId,url,unitType,price,monthlyCondoFee,usableArea,totalArea,neighborhood,street,latitude,longitude";
/** Confere as buscas de uma cidade (uma por tipo). Quando todas terminaram, junta e guarda. */
async function conferirBusca(reg, cid, chave, { token, fetcher, agora }) {
  const runs = await Promise.all(reg.runs.map(async (id) => (await apify(`/actor-runs/${id}`, { token, fetcher })).data ?? {}));
  const terminou = (r) => ["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(r.status);
  if (!runs.every(terminou)) return { estado: agora - Date.parse(reg.em) > BUSCA_PERDIDA_MS ? "falhou" : "rodando", runs };
  const ok = runs.filter((r) => r.status === "SUCCEEDED");
  if (!ok.length) return { estado: "falhou", runs };
  const listas = await Promise.all(ok.map((r) => apify(`/datasets/${r.defaultDatasetId}/items?clean=true&fields=${CAMPOS}`, { token, fetcher })));
  const imoveis = semRepetidos(listas.flat().map(imovelDoAnuncio).filter(Boolean));
  const guardado = { em: new Date(agora).toISOString(), ...cid, imoveis, total: imoveis.length, ...(ok.length < runs.length || reg.tiposFora ? { incompleta: true } : {}) };
  await gravarJson(caminho(chave), guardado);
  return { estado: "pronta", runs, guardado };
}

/**
 * Imóveis de 800 m² ou mais para alugar na cidade do ponto.
 * - Sem `iniciar` nem `busca`: só o que já está guardado (não gasta nada; qualquer perfil que vê o estudo).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): busca se a cidade não tem busca completa dos últimos 30 dias, dentro da folga do mês.
 * - `busca: <id>`: confere uma busca disparada antes; quando termina, guarda e devolve.
 * Devolve { cidade, uf, em, imoveis, total, incompleta?, estado?, busca?, semSaldo?, renovaEm?, semCidade? }.
 */
export async function imoveisParaAlugar(pedido, { fetcher = fetch, agora = Date.now(), cidadeDe = (c) => cidadeDaPosicao(c, { fetcher }) } = {}) {
  const c = Array.isArray(pedido?.c) ? pedido.c.map(Number) : [];
  if (c.length !== 2 || !c.every(Number.isFinite) || c[0] < -34 || c[0] > 6 || c[1] < -75 || c[1] > -32) throw new ErroAluguel("Posição inválida.");
  const cid = await cidadeDe(c);
  if (!cid) return { semCidade: true, em: null, imoveis: [], total: 0 };
  const chave = chaveCidade(cid);
  let guardado = await lerJson(caminho(chave));
  let estado = null;
  const resposta = () => ({ ...cid, em: guardado?.em ?? null, imoveis: guardado?.imoveis ?? [], total: guardado?.total ?? 0, ...(guardado?.incompleta ? { incompleta: true } : {}) });

  if (pedido?.busca) {
    const busca = String(pedido.busca);
    if (!/^[A-Za-z0-9]{8,40}$/.test(busca)) throw new ErroAluguel("Busca inválida.");
    const reg = await lerJson(caminhoBusca(busca));
    if (!reg || reg.chave !== chave) throw new ErroAluguel("Busca não encontrada.", 404);
    if (reg.terminada) estado = reg.estado;
    else {
      const r = await conferirBusca(reg, cid, chave, { token: chaveApify(), fetcher, agora });
      estado = r.estado;
      if (r.guardado) guardado = r.guardado;
      if (estado !== "rodando") await gravarJson(caminhoBusca(busca), { ...reg, terminada: true, estado, custoUsd: r.runs.reduce((a, x) => a + (Number(x.usageTotalUsd) || 0), 0) || null });
    }
    if (estado === "rodando") return { ...resposta(), busca, estado };
  }

  if (!pedido?.iniciar || estado || guardadoValido(guardado, agora)) return { ...resposta(), ...(estado ? { estado } : {}) };

  // uma busca por cidade de cada vez: se outra pessoa acabou de disparar a mesma cidade, acompanha a dela
  const andamento = await lerJson(caminhoAndamento(chave));
  if (andamento?.busca && agora - Date.parse(andamento.em) < BUSCA_PERDIDA_MS) {
    const reg = await lerJson(caminhoBusca(andamento.busca));
    if (reg && !reg.terminada) return { ...resposta(), busca: andamento.busca, estado: "rodando" };
  }
  const token = chaveApify();
  const { folga, renovaEm } = await folgaDoMes({ token, fetcher });
  // uma busca por tipo, na ordem de prioridade, enquanto couber na folga do mês (cada uma custa no máximo US$ 0,15)
  const cabem = Math.min(TIPOS.length, Math.floor(folga / CUSTO_MAX_TIPO));
  if (cabem < 1) return { ...resposta(), semSaldo: true, renovaEm };
  const urls = enderecosDaBusca(cid).slice(0, cabem);
  const runs = [];
  for (const url of urls) {
    try {
      const run = (await apify(`/acts/${ROBO_ALUGUEL}/runs?maxTotalChargeUsd=${TETO_ROBO}&timeout=300`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboAluguel(url) })).data;
      if (!run?.id) throw new ErroAluguel("A busca não começou agora.", 502);
      runs.push(run.id);
    } catch (e) {
      if (!runs.length) throw e; // nenhuma começou: a tela mostra o erro
      break; // as que já começaram seguem (e são pagas): a lista sai marcada como incompleta
    }
  }
  const em = new Date(agora).toISOString(), busca = runs[0], fora = TIPOS.length - runs.length;
  await gravarJson(caminhoBusca(busca), { em, chave, runs, terminada: false, ...(fora ? { tiposFora: fora } : {}) });
  await gravarJson(caminhoAndamento(chave), { em, busca });
  return { ...resposta(), busca, estado: "rodando", ...(cabem < TIPOS.length ? { semSaldo: true, renovaEm } : {}) };
}
