// Modalidades procuradas na cidade do ponto (Estudos de ponto): buscas por mês no Google de cada modalidade, pelo Planejador de Palavras-chave
// do Google Ads (robô steadyfetch/keyword-search-volume-scraper). Pedido do dono, 28/11/2026.
// - Para a Apify vão só a cidade e a lista fixa de termos. Nunca o ponto estudado: a cidade sai da posição pelo Mapbox.
// - Moradores da cidade: API pública do IBGE (Censo 2022), para a conta "a cada mil moradores".
// - Cada cidade fica guardada 90 dias no Blob (estudos/modalidades/<uf>-<cidade>.json). O Google atualiza esses números uma vez por mês.
// - Plano gratuito da Apify: o robô faz 1 busca nova por dia na conta toda. Depois da primeira do dia, a cidade fica para o dia seguinte.
// - Trava de custo: a mesma dos outros recursos (picoAcademias.js): não busca se passaria de 80% do limite do mês.
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes } from "./picoAcademias.js";
import { cidadeDaPosicao, chaveCidade } from "./aluguelImoveis.js";

export class ErroModalidades extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO_MODALIDADES = "steadyfetch~keyword-search-volume-scraper";
export const VALIDADE_MODALIDADES_DIAS = 90;
/** Preço no plano gratuito, conferido em 28/11/2026: US$ 0,012 por termo com dado + US$ 0,19 por busca nova. */
export const CUSTO_POR_TERMO = 0.012, CUSTO_BUSCA = 0.19;
/** Os termos buscados (os mesmos do teste de Goiânia); a tela junta por modalidade (src/lib/modalidadesProcuradas.ts). */
export const TERMOS = [
  "academia", "musculação", "academia 24 horas",
  "crossfit", "cross training",
  "muay thai", "jiu jitsu", "boxe", "aula de luta",
  "aula de dança", "zumba", "fitdance", "ritmos",
  "pilates", "aula de pilates", "studio de pilates",
  "yoga", "aula de yoga",
  "spinning", "aula de spinning", "bike indoor",
  "treino funcional", "funcional",
  "natação", "aula de natação", "hidroginástica",
  "aulas coletivas", "ginástica",
  "hyrox", "treino hyrox", "academia hyrox",
];
export const CUSTO_MAX = TERMOS.length * CUSTO_POR_TERMO + CUSTO_BUSCA;
/** A Apify pede teto de gasto; este cobre a lista inteira com folga. */
const TETO_ROBO = 0.7;
const BUSCA_PERDIDA_MS = 15 * 60e3;
const NOME_UF = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás",
  MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco",
  PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina",
  SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};
const caminho = (chave) => `estudos/modalidades/${chave}.json`;
const caminhoBusca = (runId) => `estudos/modalidades-buscas/${runId}.json`;
const caminhoAndamento = (chave) => `estudos/modalidades-buscas/cidade-${chave}.json`;
/** Dia do robô (o limite de 1 busca por dia vira às 00:00 UTC). */
const diaUtc = (agora) => new Date(agora).toISOString().slice(0, 10);
const caminhoDia = (agora) => `estudos/modalidades-buscas/dia-${diaUtc(agora)}.json`;
const proximoDia = (agora) => `${new Date(Date.parse(diaUtc(agora)) + 864e5).toISOString().slice(0, 10)}T00:00:00.000Z`;
const guardadoValido = (g, agora) => g?.em && agora - Date.parse(g.em) < VALIDADE_MODALIDADES_DIAS * 864e5;
const sem = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Moradores do município (Censo 2022, IBGE). null quando o IBGE não responde ou não acha o nome. */
export async function moradoresDaCidade({ cidade, uf }, { fetcher = fetch } = {}) {
  try {
    const lista = await (await fetcher(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios`)).json();
    const m = (Array.isArray(lista) ? lista : []).find((x) => sem(x?.nome) === sem(cidade));
    if (!m?.id) return null;
    const j = await (await fetcher(`https://servicodados.ibge.gov.br/api/v3/agregados/4709/periodos/2022/variaveis/93?localidades=N6%5B${m.id}%5D`)).json();
    const v = Number(j?.[0]?.resultados?.[0]?.series?.[0]?.serie?.["2022"]);
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
}

export const entradaDoRoboModalidades = ({ cidade, uf }) => ({
  keywords: TERMOS, mode: "metrics-only", country: "BR", location: `${cidade}, ${NOME_UF[uf] ?? uf}`, language: "pt", network: "google", maxItems: TERMOS.length + 5, maxRunSeconds: 240,
});

const TENDENCIAS = { rising: "subindo", flat: "estável", falling: "caindo" };
/** As linhas do robô -> { termos: { termo: { buscas, tendencia } } } e o que impediu (limite do dia, cidade não reconhecida). */
export function lerLinhas(itens) {
  const termos = {};
  let limiteDoDia = false, recusada = false, entregues = 0;
  for (const it of Array.isArray(itens) ? itens : []) {
    if (it?._summary || it?.status === "run_summary") continue;
    const termo = sem(it?.keyword);
    if (it?.status === "plan_limit_reached") { limiteDoDia = true; continue; }
    if (it?.status === "not_accepted" && !termo) { recusada = true; continue; }
    const i = TERMOS.findIndex((t) => sem(t) === termo);
    if (i < 0) continue;
    if (it?.status === "delivered") { entregues++; termos[TERMOS[i]] = { buscas: Math.max(0, Math.round(Number(it.avgMonthlySearches) || 0)), tendencia: TENDENCIAS[it.trendDirection] ?? null }; }
    else if (it?.status === "nothing_found") termos[TERMOS[i]] = { buscas: 0, tendencia: null };
  }
  return { termos, limiteDoDia, recusada: recusada && !entregues };
}

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroModalidades("A busca de modalidades ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  const motivo = j?.error ? ` (detalhe: ${String(j.error.type ?? "").slice(0, 60)} ${String(j.error.message ?? "").slice(0, 200)})`.replace(/\s+\)/, ")") : ` (detalhe: erro ${r.status})`;
  // a conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo: a tela espera e tenta de novo sozinha (429), sem mostrar erro
  if (j?.error?.type === "concurrent-runs-limit-exceeded") throw new ErroModalidades("O serviço de busca está com outras buscas em andamento; esta começa em seguida.", 429);
  if (!r.ok || !j) throw new ErroModalidades(`O serviço de busca não respondeu agora. Tente de novo em instantes.${motivo}`, 502);
  return j;
}

/**
 * Buscas por mês de cada termo na cidade do ponto.
 * - Sem `iniciar` nem `busca`: só o que já está guardado (não gasta nada; qualquer perfil que vê o estudo).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): busca se a cidade não tem busca dos últimos 90 dias, se o dia ainda tem a busca
 *   do plano gratuito e se cabe na folga do mês.
 * - `busca: <id>`: confere uma busca disparada antes; quando termina, guarda e devolve.
 * Devolve { cidade, uf, em, moradores, termos, estado?, busca?, adiada?, tentarEm?, semSaldo?, renovaEm?, semCidade?, naoReconhecida? }.
 */
export async function modalidadesDaCidade(pedido, { fetcher = fetch, agora = Date.now(), cidadeDe = (c) => cidadeDaPosicao(c, { fetcher }) } = {}) {
  const c = Array.isArray(pedido?.c) ? pedido.c.map(Number) : [];
  if (c.length !== 2 || !c.every(Number.isFinite) || c[0] < -34 || c[0] > 6 || c[1] < -75 || c[1] > -32) throw new ErroModalidades("Posição inválida.");
  const cid = await cidadeDe(c);
  if (!cid) return { semCidade: true, em: null, termos: {} };
  const chave = chaveCidade(cid);
  let guardado = await lerJson(caminho(chave));
  const resposta = (extra = {}) => ({ ...cid, em: guardado?.em ?? null, moradores: guardado?.moradores ?? null, termos: guardado?.termos ?? {}, ...extra });

  if (pedido?.busca) {
    const busca = String(pedido.busca);
    if (!/^[A-Za-z0-9]{8,40}$/.test(busca)) throw new ErroModalidades("Busca inválida.");
    const reg = await lerJson(caminhoBusca(busca));
    if (!reg || reg.chave !== chave) throw new ErroModalidades("Busca não encontrada.", 404);
    if (reg.terminada) return resposta({ estado: reg.estado, ...(reg.estado === "adiada" ? { adiada: true, tentarEm: proximoDia(agora) } : {}) });
    const token = chaveApify();
    const run = (await apify(`/actor-runs/${busca}`, { token, fetcher })).data ?? {};
    let estado;
    if (run.status === "SUCCEEDED") {
      const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true`, { token, fetcher });
      const lido = lerLinhas(itens);
      if (Object.keys(lido.termos).length) {
        guardado = { em: new Date(agora).toISOString(), ...cid, moradores: await moradoresDaCidade(cid, { fetcher }), termos: lido.termos };
        await gravarJson(caminho(chave), guardado);
        estado = "pronta";
      } else estado = lido.limiteDoDia ? "adiada" : lido.recusada ? "nao-reconhecida" : "falhou";
    } else if (["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) estado = "falhou";
    else estado = agora - Date.parse(reg.em) > BUSCA_PERDIDA_MS ? "falhou" : "rodando";
    if (estado === "rodando") return resposta({ busca, estado });
    await gravarJson(caminhoBusca(busca), { ...reg, terminada: true, estado, custoUsd: Number(run.usageTotalUsd ?? 0) || null });
    return resposta({ estado, ...(estado === "adiada" ? { adiada: true, tentarEm: proximoDia(agora) } : {}), ...(estado === "nao-reconhecida" ? { naoReconhecida: true } : {}) });
  }

  if (!pedido?.iniciar || guardadoValido(guardado, agora)) return resposta();

  // uma busca por cidade de cada vez: se outra pessoa acabou de disparar a mesma cidade, acompanha a dela
  const andamento = await lerJson(caminhoAndamento(chave));
  if (andamento?.busca && agora - Date.parse(andamento.em) < BUSCA_PERDIDA_MS) {
    const reg = await lerJson(caminhoBusca(andamento.busca));
    if (reg && !reg.terminada) return resposta({ busca: andamento.busca, estado: "rodando" });
  }
  // plano gratuito: 1 busca nova por dia na conta; a do dia já foi usada -> esta cidade fica para amanhã (tenta sozinha na próxima abertura)
  if (await lerJson(caminhoDia(agora))) return resposta({ adiada: true, tentarEm: proximoDia(agora) });
  const token = chaveApify();
  const { folga, renovaEm } = await folgaDoMes({ token, fetcher });
  if (folga < CUSTO_MAX) return resposta({ semSaldo: true, renovaEm });
  const run = (await apify(`/acts/${ROBO_MODALIDADES}/runs?maxTotalChargeUsd=${TETO_ROBO}&timeout=300`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboModalidades(cid) })).data;
  if (!run?.id) throw new ErroModalidades("A busca não começou agora.", 502);
  const em = new Date(agora).toISOString();
  await gravarJson(caminhoBusca(run.id), { em, chave, terminada: false });
  await gravarJson(caminhoAndamento(chave), { em, busca: run.id });
  await gravarJson(caminhoDia(agora), { em, chave, busca: run.id });
  return resposta({ busca: run.id, estado: "rodando" });
}
