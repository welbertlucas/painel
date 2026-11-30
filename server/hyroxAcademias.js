// Academias parceiras do Hyrox perto do ponto (Estudos de ponto, linha "Hyrox" das Modalidades procuradas). Pedido do dono, 29/11/2026.
// - Fonte: o buscador público oficial do Hyrox (hyrox-training-finder.hyrox.com), que lista os "Training Clubs" num raio de 25 km (15 mi).
//   A página monta a lista no navegador; quem a abre é o robô oficial e gratuito da Apify (apify/website-content-crawler, cobra só tempo de
//   servidor, cerca de US$ 0,01 por região).
// - Para a Apify vai só a posição ARREDONDADA para 0,05° (uns 5 km), nunca o ponto estudado. Não se usa o centro da cidade porque em cidades
//   muito grandes a lista do centro não é a da região do ponto.
// - Cada região fica guardada 90 dias no Blob (estudos/hyrox/<lat>_<lng>.json). Trava de custo: a mesma dos outros recursos (80% do mês).
// - O cruzamento com as concorrentes da área é feito na tela (src/lib/hyroxAcademias.ts), com os nomes que o Atlas já tem.
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes } from "./picoAcademias.js";

export class ErroHyrox extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO_HYROX = "apify~website-content-crawler";
export const VALIDADE_HYROX_DIAS = 90;
/** Teste de 29/11/2026: 36 s com 2 GB, 0,02 unidade de computação (menos de US$ 0,01). Folga de sobra. */
export const CUSTO_MAX_HYROX = 0.05;
const BUSCA_PERDIDA_MS = 10 * 60e3;
const PASSO = 0.05;
const MI_KM = 1.609344;

/** Posição arredondada para 0,05° (a que vai para a Apify e dá o nome do arquivo). */
export const regiaoDoPonto = (c) => c.map((x) => Math.round(Math.round(x / PASSO) * PASSO * 100) / 100);
const chaveRegiao = (r) => r.map((x) => x.toFixed(2)).join("_");
const caminho = (chave) => `estudos/hyrox/${chave}.json`;
const caminhoBusca = (runId) => `estudos/hyrox-buscas/${runId}.json`;
const caminhoAndamento = (chave) => `estudos/hyrox-buscas/regiao-${chave}.json`;
const guardadoValido = (g, agora) => g?.em && Array.isArray(g.academias) && agora - Date.parse(g.em) < VALIDADE_HYROX_DIAS * 864e5;

export const enderecoHyrox = ([lat, lng]) => `https://hyrox-training-finder.hyrox.com/gyms?lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}&label=Regiao`;
export const entradaDoRoboHyrox = (r) => ({
  startUrls: [{ url: enderecoHyrox(r) }], crawlerType: "playwright:firefox", maxCrawlPages: 1, maxCrawlDepth: 0, maxResults: 1,
  // a lista chega depois do resto da página (na 1ª busca real o robô leu antes dela aparecer): espera os itens; sem academia nenhuma, segue
  dynamicContentWaitSecs: 15, softWaitForSelector: "main li h3", saveMarkdown: false, saveHtml: false, saveFiles: false, saveScreenshots: false, removeCookieWarnings: true,
  useSitemaps: false, respectRobotsTxtFile: false, proxyConfiguration: { useApifyProxy: true },
});

/**
 * Lê o texto da página: "13 gyms within 15 mi" e, em seguida, pares de linhas "NOME" / "CEP, Cidade4.5 mi" (a página repete a lista; fica uma vez).
 * A distância vem colada no fim da cidade ("SHVP TRECHO 38.2 mi" é "SHVP TRECHO 3" a 8,2 mi): se o número passa do raio, sobra o final que cabe.
 * Devolve { raioKm, total, academias: [{ nome, cep, cidade, km }] } ou null quando a página não trouxe a lista.
 */
export function lerPaginaHyrox(texto) {
  const brutas = String(texto ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  // a página às vezes põe a distância numa linha só dela ("1,1 km"): junta com a linha do CEP
  const linhas = [];
  for (const l of brutas) {
    if (/^\d+(?:[.,]\d+)?\s*(mi|km)$/i.test(l) && linhas.length && !/(radius|within)/i.test(linhas[linhas.length - 1])) linhas[linhas.length - 1] += ` ${l}`;
    else linhas.push(l);
  }
  const i = linhas.findIndex((l) => /^(\d+)\s+gyms?\s+within\s+(\d+(?:[.,]\d+)?)\s*(mi|km)$/i.test(l));
  if (i < 0) return /no gyms|0 gyms/i.test(texto ?? "") ? { raioKm: 25, total: 0, academias: [] } : null;
  const [, total, raio, unidade] = linhas[i].match(/^(\d+)\s+gyms?\s+within\s+(\d+(?:[.,]\d+)?)\s*(mi|km)$/i);
  const fator = unidade.toLowerCase() === "mi" ? MI_KM : 1;
  const raioNum = Number(raio.replace(",", "."));
  const academias = [];
  const vistos = new Set();
  for (let j = i + 1; j + 1 < linhas.length && academias.length < Number(total); j++) {
    const m = linhas[j + 1].match(/^(.*?)(\d+(?:[.,]\d+)?)\s*(mi|km)$/i);
    if (!m || /gyms?\s+within/i.test(linhas[j])) continue;
    let num = m[2];
    while (Number(num.replace(",", ".")) > raioNum && num.length > 1) num = num.slice(1);
    const resto = (m[1] + m[2].slice(0, m[2].length - num.length)).trim();
    const cep = (resto.match(/^(\d{5}-?\d{3})/) ?? [])[1] ?? null;
    const cidade = resto.replace(/^\d{5}-?\d{3}\s*,?\s*/, "").trim() || null;
    const nome = linhas[j].replace(/\s+/g, " ").trim();
    const chave = nome.toLowerCase();
    j++;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    academias.push({ nome, cep, cidade, km: Math.round(Number(num.replace(",", ".")) * fator * 10) / 10 });
  }
  return { raioKm: Math.round(raioNum * fator), total: Number(total), academias: academias.sort((a, b) => a.km - b.km) };
}

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroHyrox("A busca do Hyrox ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  const motivo = j?.error ? ` (detalhe: ${String(j.error.type ?? "").slice(0, 60)} ${String(j.error.message ?? "").slice(0, 200)})`.replace(/\s+\)/, ")") : ` (detalhe: erro ${r.status})`;
  // a conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo: a tela espera e tenta de novo sozinha (429), sem mostrar erro
  if (j?.error?.type === "concurrent-runs-limit-exceeded") throw new ErroHyrox("O serviço de busca está com outras buscas em andamento; esta começa em seguida.", 429);
  if (!r.ok || !j) throw new ErroHyrox(`O serviço de busca não respondeu agora. Tente de novo em instantes.${motivo}`, 502);
  return j;
}

/**
 * Academias Hyrox perto do ponto.
 * - Sem `iniciar` nem `busca`: só o guardado (não gasta nada).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): busca se a região não tem busca dos últimos 90 dias e se cabe na folga do mês.
 * - `busca: <id>`: confere uma busca disparada antes; quando termina, guarda e devolve.
 * Devolve { em, raioKm, academias, estado?, busca?, semSaldo?, renovaEm? }.
 */
export async function hyroxPerto(pedido, { fetcher = fetch, agora = Date.now() } = {}) {
  const c = Array.isArray(pedido?.c) ? pedido.c.map(Number) : [];
  if (c.length !== 2 || !c.every(Number.isFinite) || c[0] < -34 || c[0] > 6 || c[1] < -75 || c[1] > -32) throw new ErroHyrox("Posição inválida.");
  const regiao = regiaoDoPonto(c);
  const chave = chaveRegiao(regiao);
  let guardado = await lerJson(caminho(chave));
  const resposta = (extra = {}) => ({ em: guardado?.em ?? null, raioKm: guardado?.raioKm ?? null, academias: guardado?.academias ?? [], ...extra });

  if (pedido?.busca) {
    const busca = String(pedido.busca);
    if (!/^[A-Za-z0-9]{8,40}$/.test(busca)) throw new ErroHyrox("Busca inválida.");
    const reg = await lerJson(caminhoBusca(busca));
    if (!reg || reg.chave !== chave) throw new ErroHyrox("Busca não encontrada.", 404);
    if (reg.terminada) return resposta({ estado: reg.estado });
    const token = chaveApify();
    const run = (await apify(`/actor-runs/${busca}`, { token, fetcher })).data ?? {};
    let estado;
    if (run.status === "SUCCEEDED") {
      const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=text`, { token, fetcher });
      const lido = lerPaginaHyrox((Array.isArray(itens) ? itens : []).map((x) => x?.text ?? "").join("\n"));
      if (lido) {
        guardado = { em: new Date(agora).toISOString(), raioKm: lido.raioKm, academias: lido.academias };
        await gravarJson(caminho(chave), guardado);
        estado = "pronta";
      } else estado = "falhou";
    } else if (["FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) estado = "falhou";
    else estado = agora - Date.parse(reg.em) > BUSCA_PERDIDA_MS ? "falhou" : "rodando";
    if (estado === "rodando") return resposta({ busca, estado });
    await gravarJson(caminhoBusca(busca), { ...reg, terminada: true, estado, custoUsd: Number(run.usageTotalUsd ?? 0) || null });
    return resposta({ estado });
  }

  if (!pedido?.iniciar || guardadoValido(guardado, agora)) return resposta();

  // uma busca por região de cada vez: se outra pessoa acabou de disparar a mesma região, acompanha a dela
  const andamento = await lerJson(caminhoAndamento(chave));
  if (andamento?.busca && agora - Date.parse(andamento.em) < BUSCA_PERDIDA_MS) {
    const reg = await lerJson(caminhoBusca(andamento.busca));
    if (reg && !reg.terminada) return resposta({ busca: andamento.busca, estado: "rodando" });
  }
  const token = chaveApify();
  const { folga, renovaEm } = await folgaDoMes({ token, fetcher });
  if (folga < CUSTO_MAX_HYROX) return resposta({ semSaldo: true, renovaEm });
  const run = (await apify(`/acts/${ROBO_HYROX}/runs?timeout=180`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboHyrox(regiao) })).data;
  if (!run?.id) throw new ErroHyrox("A busca não começou agora.", 502);
  const em = new Date(agora).toISOString();
  await gravarJson(caminhoBusca(run.id), { em, chave, terminada: false });
  await gravarJson(caminhoAndamento(chave), { em, busca: run.id });
  return resposta({ busca: run.id, estado: "rodando" });
}
