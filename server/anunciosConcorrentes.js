// Marketing > Concorrência: o que as grandes redes estão anunciando no Facebook e no Instagram (Biblioteca de Anúncios da Meta, pública),
// lido pela Apify (robô jmlp/meta-ad-library-scraper, US$ 0,00015 por anúncio). Pedido do dono, 29/11/2026.
// - Uma vez por semana (despertador da Vercel, rotina "anuncios-concorrentes"): as páginas nacionais das redes e as páginas locais das
//   franquias perto das nossas praças (lista aprovada pelo dono; o dono pode acrescentar e tirar páginas na tela).
// - Guarda só o texto público do anúncio, o título, o nome da página e as datas: nada de quem curtiu ou comentou. 26 semanas de histórico.
// - Quem vê: dono e Master, tudo; unidades, as campanhas nacionais e as promoções e inaugurações da própria praça.
// - Trava de custo: a mesma dos outros recursos (80% do limite do mês da Apify).
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes } from "./picoAcademias.js";

export class ErroConcorrencia extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const ROBO_ANUNCIOS = "jmlp~meta-ad-library-scraper";
export const POR_PAGINA = 15, MAX_ANUNCIOS = 450;
/** Preço no plano gratuito, conferido em 29/11/2026: US$ 0,00015 por anúncio (+ tráfego de proxy, frações de centavo). */
export const CUSTO_MAX = MAX_ANUNCIOS * 0.00015 + 0.02;
export const SEMANAS_GUARDADAS = 26;
export const PRACAS = { nacional: "Nacional", df: "DF e Entorno", goiania: "Goiânia", salvador: "Salvador" };
export const REDES = ["Smart Fit", "Bluefit", "Panobianco", "Selfit", "Skyfit", "Bio Ritmo", "Ironberg", "Gaviões", "Engenharia do Corpo", "Evolve", "Corpo e Saúde", "Bodytech", "Companhia Athletica", "Unique", "SynC"];

/** Lista aprovada pelo dono em 29/11/2026 (montada na Biblioteca de Anúncios). Ironberg pedida pelo dono em 29/11/2026:
 *  "Ironberg CT" é a página da marca; a de Brasília anuncia as unidades do DF (Águas Claras, Sudoeste). */
export const PAGINAS_PADRAO = [
  { nome: "Smart Fit", praca: "nacional" }, { nome: "Bluefit", praca: "nacional" }, { nome: "Panobianco Academia", praca: "nacional" },
  { nome: "Selfit", praca: "nacional" }, { nome: "Skyfit", praca: "nacional" }, { nome: "Bio Ritmo", praca: "nacional" },
  { nome: "Ironberg CT", praca: "nacional" }, { nome: "Ironberg Brasília I - A Maior Academia do Mundo", praca: "df" },
  // redes acrescentadas pelo dono em 29/11/2026 (páginas achadas na Biblioteca de Anúncios; só as das nossas praças e a da marca)
  { nome: "Academia Gaviões 24h (Oficial)", praca: "nacional" }, { nome: "Academia Gaviões 24Hs - Gama", praca: "df" },
  { nome: "Engenharia Do Corpo", praca: "nacional" }, { nome: "Engenharia do Corpo Ceilândia - DF", praca: "df" },
  { nome: "Engenharia do Corpo Vicente Pires", praca: "df" }, { nome: "Engenharia do Corpo Goiânia T7", praca: "goiania" },
  { nome: "Academia Evolve", praca: "df" },
  { nome: "Corpo e Saúde Academias", praca: "df" }, { nome: "Corpo e Saude Qe40", praca: "df" }, { nome: "Academia Corpo e Saúde-AL", praca: "df" },
  { nome: "Bodytech", praca: "nacional" }, { nome: "Companhia Athletica - Brasilia", praca: "df" },
  { nome: "Unique Athletic Resort", praca: "df" }, { nome: "Sync", praca: "df" }, { nome: "SynC Sudoeste", praca: "df" },
  { nome: "Skyfit Academia - DF Avenida Sul", praca: "df" }, { nome: "SkyFit Parque Brasília", praca: "df" },
  { nome: "skyfitcpt.brasilia.vendas", praca: "df" }, { nome: "Panobianco I Sobradinho", praca: "df" }, { nome: "Panobianco Taguatinga Sul", praca: "df" },
  { nome: "Bluefit Setor Bueno T8", praca: "goiania" }, { nome: "Skyfit Academia - Goiânia 2", praca: "goiania" }, { nome: "Skyfit Academia - Unidade Goiânia T-63", praca: "goiania" },
  { nome: "Skyfit Academia - Unidade Ap. Goiânia Garavelo", praca: "goiania" }, { nome: "Panobianco Parque Amazônia - Goiânia", praca: "goiania" },
  { nome: "Panobianco Parque Oeste Goiânia", praca: "goiania" }, { nome: "Panobianco Esmeralda", praca: "goiania" }, { nome: "Panobianco I Veiga Jardim", praca: "goiania" },
];

const CAMINHO_PAGINAS = "marketing/concorrencia/paginas.json";
const CAMINHO_ULTIMA = "marketing/concorrencia/ultima.json";
const caminhoSemana = (dia) => `marketing/concorrencia/semana-${dia}.json`;
const CAMINHO_ANDAMENTO = "marketing/concorrencia/andamento.json";

const sem = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Nome de página para comparar: só letras e números (o nome na Meta pode vir com espaço especial, caractere invisível ou letra estilizada). */
const nomeChave = (t) => sem(String(t ?? "").normalize("NFKC")).replace(/[^a-z0-9]/g, "");
/** A praça de uma unidade da rede pelo nome (Salvador Pro-BA -> salvador; Goiânia Pro-GO -> goiania; as outras, DF e Entorno). */
export const pracaDaUnidade = (nome) => (/salvador|-ba\b/i.test(nome) ? "salvador" : /goi[aâ]nia/i.test(nome) ? "goiania" : "df");
export const redeDaPagina = (nome) => REDES.find((r) => sem(nome).replace(/\s/g, "").includes(sem(r).replace(/\s/g, ""))) ?? null;

/** Palavras de inauguração ("está chegando", "vai inaugurar", "nova unidade", "já está aberta"...). */
// "chegou na/em" ficou de fora: "A Black Sky chegou na SkyFit Egas" é promoção, não inauguração (anúncio real de 29/11/2026)
const INAUGURACAO = /est[aá] chegando|estamos chegando|vai inaugurar|inaugura[cç][aã]o|foi inaugurad|nova unidade|j[aá] est[aá] aberta/i;
/** Inauguração no texto. NFKC desfaz as letras "estilizadas" (𝗜𝗡𝗔𝗨𝗚𝗨𝗥𝗔𝗗𝗔) que as páginas usam como negrito no Instagram. */
export const ehInauguracao = (t) => INAUGURACAO.test(String(t ?? "").normalize("NFKC"));
/** Preços citados no texto ("R$ 9,90", "R$189,90"). */
export const precosDoTexto = (t) => [...new Set((String(t ?? "").match(/R\$\s?\d{1,3}(?:\.\d{3})*(?:,\d{2})?/g) ?? []).map((p) => p.replace(/R\$\s?/, "R$ ")))].slice(0, 6);
/** Praça pelo texto, para anúncios das páginas nacionais (ex.: inauguração "em Planaltina"). */
const PALAVRAS_PRACA = {
  df: /bras[ií]lia|\bdf\b|distrito federal|taguatinga|ceil[aâ]ndia|samambaia|[aá]guas claras|sobradinho|planaltina|gama\b|santa maria|s[aã]o sebasti[aã]o|riacho fundo|itapo[aã]|arniqueira|valpara[ií]so|novo gama|[aá]guas lindas|jardim ing[aá]|luzi[aâ]nia|recanto das emas/i,
  goiania: /goi[aâ]nia|aparecida de goi[aâ]nia|senador canedo|trindade/i,
  salvador: /salvador|lauro de freitas|cama[cç]ari/i,
};
export const pracaDoTexto = (t) => (Object.entries(PALAVRAS_PRACA).find(([, re]) => re.test(String(t ?? "")))?.[0] ?? null);

/** Um item do robô -> anúncio do Atlas (só dados públicos do anúncio). */
export function anuncioDoItem(it, paginas) {
  const pagina = String(it?.page_name ?? it?.snapshot?.page_name ?? "").slice(0, 120);
  const texto = String(it?.snapshot?.body?.text ?? it?.["snapshot.body.text"] ?? "").replace(/\s+\n/g, "\n").trim().slice(0, 1200);
  const titulo = String(it?.snapshot?.title ?? it?.["snapshot.title"] ?? "").trim().slice(0, 160) || null;
  if (!pagina || (!texto && !titulo)) return null;
  const cad = paginas.find((p) => nomeChave(p.nome) === nomeChave(pagina) || nomeChave(p.nome) === nomeChave(it?.input));
  const doTexto = pracaDoTexto(`${titulo ?? ""} ${texto}`);
  const praca = cad && cad.praca !== "nacional" ? cad.praca : doTexto ?? "nacional";
  const inicio = Number(it?.start_date);
  // números do anúncio e da página na Biblioteca de Anúncios (públicos): a tela monta o link para o original
  const soDigitos = (x) => (/^\d{5,25}$/.test(String(x ?? "")) ? String(x) : null);
  return {
    id: soDigitos(it?.ad_archive_id), paginaId: soDigitos(it?.page_id),
    pagina, rede: redeDaPagina(pagina) ?? redeDaPagina(cad?.nome ?? ""), praca, nacional: !cad || cad.praca === "nacional",
    titulo, texto, desde: Number.isFinite(inicio) && inicio > 0 ? new Date(inicio * 1000).toISOString().slice(0, 10) : null,
    precos: precosDoTexto(`${titulo ?? ""} ${texto}`), inauguracao: ehInauguracao(`${titulo ?? ""} ${texto}`),
  };
}
/** Chave para juntar versões do mesmo anúncio (mesma página e mesmo texto). */
export const chaveDoAnuncio = (a) => `${sem(a.pagina)}|${sem(a.titulo)}|${sem(a.texto).replace(/[^a-z0-9]+/g, " ").trim().slice(0, 300)}`;
/** Junta as versões repetidas (fica a mais antiga e quantas versões havia). */
export function juntarRepetidos(anuncios) {
  const porChave = new Map();
  for (const a of anuncios) {
    const k = chaveDoAnuncio(a);
    const ja = porChave.get(k);
    if (!ja) porChave.set(k, { ...a, versoes: 1 });
    else { ja.versoes++; if (a.desde && (!ja.desde || a.desde < ja.desde)) ja.desde = a.desde; }
  }
  return [...porChave.values()];
}

export async function paginasMonitoradas() {
  const g = await lerJson(CAMINHO_PAGINAS);
  return Array.isArray(g?.paginas) && g.paginas.length ? g.paginas : PAGINAS_PADRAO;
}
/** O dono troca a lista (acrescenta ou tira páginas). */
export async function salvarPaginas(paginas) {
  if (!Array.isArray(paginas) || paginas.length > 80) throw new ErroConcorrencia("Lista de páginas inválida.");
  const limpas = [];
  for (const p of paginas) {
    const nome = String(p?.nome ?? "").trim().slice(0, 120), praca = String(p?.praca ?? "");
    if (!nome || !PRACAS[praca]) throw new ErroConcorrencia("Cada página precisa de nome e praça.");
    if (!limpas.some((x) => sem(x.nome) === sem(nome))) limpas.push({ nome, praca });
  }
  await gravarJson(CAMINHO_PAGINAS, { atualizadoEm: new Date().toISOString(), paginas: limpas });
  return limpas;
}

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroConcorrencia("A leitura dos anúncios ainda não foi configurada no servidor.", 503);
  return t;
}
async function apify(caminhoApi, { token, fetcher, metodo = "GET", corpo } = {}) {
  const r = await fetcher(`https://api.apify.com/v2${caminhoApi}`, {
    method: metodo, headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new ErroConcorrencia(`O serviço de busca não respondeu agora (erro ${r.status}).`, 502);
  return j;
}
export const entradaDoRoboAnuncios = (paginas) => ({
  pageIDs: paginas.map((p) => p.nome), country: "BR", activeStatus: "active", sortBy: "most_recent",
  maxAds: MAX_ANUNCIOS, maxAdsPerTarget: POR_PAGINA, keywordFallback: false,
});
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** Campos pedidos ao resultado do robô. ad_archive_id e page_id são os números do anúncio e da página na Biblioteca de Anúncios: sem eles a tela
 *  não monta o link "Ver o anúncio original" (ficaram de fora até 30/11/2026). */
export const CAMPOS_DO_ROBO = "page_name,input,start_date,snapshot,ad_archive_id,page_id";

/** Põe o número do anúncio e da página nos anúncios guardados sem eles, juntando pelo mesmo texto (as versões repetidas viram um anúncio só). */
export function completarCodigos(anuncios, itens, paginas) {
  const porChave = new Map();
  for (const it of Array.isArray(itens) ? itens : []) {
    const a = anuncioDoItem(it, paginas);
    if (a?.id && !porChave.has(chaveDoAnuncio(a))) porChave.set(chaveDoAnuncio(a), a);
  }
  let completados = 0;
  const lista = (anuncios ?? []).map((a) => {
    if (a.id) return a;
    const achado = porChave.get(chaveDoAnuncio(a));
    if (!achado) return a;
    completados++;
    return { ...a, id: achado.id, paginaId: a.paginaId ?? achado.paginaId };
  });
  return { anuncios: lista, completados };
}
/**
 * Uma vez só: a leitura guardada antes da correção não tem os números dos anúncios. O resultado do robô fica 7 dias na Apify e lê-lo não custa
 * nada, então a primeira abertura da tela busca de novo só esses dois campos e completa a última leitura (e a da semana).
 */
async function recuperarCodigos({ fetcher, agora }) {
  const andamento = await lerJson(CAMINHO_ANDAMENTO);
  if (!andamento?.busca || andamento.estado !== "pronta" || andamento.codigos || agora - Date.parse(andamento.em) > 6 * 864e5) return;
  const ultima = await lerJson(CAMINHO_ULTIMA);
  if (!ultima?.anuncios?.some((a) => !a.id)) { await gravarJson(CAMINHO_ANDAMENTO, { ...andamento, codigos: true }); return; }
  const token = chaveApify();
  const run = (await apify(`/actor-runs/${andamento.busca}`, { token, fetcher })).data ?? {};
  if (!run.defaultDatasetId) return;
  const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=${CAMPOS_DO_ROBO}`, { token, fetcher });
  const { anuncios, completados } = completarCodigos(ultima.anuncios, itens, andamento.paginas ?? (await paginasMonitoradas()));
  const nova = { ...ultima, anuncios };
  await gravarJson(CAMINHO_ULTIMA, nova);
  if (ultima.em) await gravarJson(caminhoSemana(ultima.em.slice(0, 10)), nova);
  await gravarJson(CAMINHO_ANDAMENTO, { ...andamento, codigos: true, codigosCompletados: completados });
}

/** Guarda o resultado de uma leitura terminada: a semana e a "última", marcando o que é novo em relação à semana anterior. */
async function guardarLeitura(itens, paginas, agora) {
  const anuncios = juntarRepetidos((Array.isArray(itens) ? itens : []).map((it) => anuncioDoItem(it, paginas)).filter(Boolean));
  const anterior = await lerJson(CAMINHO_ULTIMA);
  const conhecidas = new Set((anterior?.anuncios ?? []).map(chaveDoAnuncio));
  const em = new Date(agora).toISOString();
  const semana = { em, anuncios: anuncios.map((a) => ({ ...a, novo: !!anterior && !conhecidas.has(chaveDoAnuncio(a)) })) };
  await gravarJson(caminhoSemana(em.slice(0, 10)), semana);
  await gravarJson(CAMINHO_ULTIMA, semana);
  return semana;
}

/**
 * Leitura da semana (rotina do despertador): dispara o robô e espera até ~50 s; se não terminar, a próxima abertura da tela termina.
 * Não roda de novo se já houve leitura nos últimos 6 dias (a não ser com `forcar`).
 */
export async function lerAnunciosDaSemana({ fetcher = fetch, agora = Date.now(), forcar = false, esperar = espera } = {}) {
  const ultima = await lerJson(CAMINHO_ULTIMA);
  if (!forcar && ultima?.em && agora - Date.parse(ultima.em) < 6 * 864e5) return { rodou: false, motivo: "já lida esta semana" };
  const token = chaveApify();
  const { folga } = await folgaDoMes({ token, fetcher });
  if (folga < CUSTO_MAX) return { rodou: false, motivo: "limite de buscas do mês" };
  const paginas = await paginasMonitoradas();
  const run = (await apify(`/acts/${ROBO_ANUNCIOS}/runs?maxTotalChargeUsd=1&timeout=300`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboAnuncios(paginas) })).data;
  if (!run?.id) throw new ErroConcorrencia("A leitura não começou agora.", 502);
  await gravarJson(CAMINHO_ANDAMENTO, { em: new Date(agora).toISOString(), busca: run.id, paginas });
  for (let i = 0; i < 10; i++) {
    await esperar(5000);
    const r = await concluirLeitura({ fetcher, agora });
    if (r.estado !== "rodando") return { rodou: true, ...r };
  }
  return { rodou: true, estado: "rodando" };
}

/** Termina uma leitura em andamento, se o robô já acabou. { estado: "nenhuma" | "rodando" | "pronta" | "falhou" }. */
export async function concluirLeitura({ fetcher = fetch, agora = Date.now() } = {}) {
  const andamento = await lerJson(CAMINHO_ANDAMENTO);
  if (!andamento?.busca || andamento.terminada) return { estado: "nenhuma" };
  const token = chaveApify();
  const run = (await apify(`/actor-runs/${andamento.busca}`, { token, fetcher })).data ?? {};
  if (!["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"].includes(run.status)) {
    if (agora - Date.parse(andamento.em) < 20 * 60e3) return { estado: "rodando" };
    await gravarJson(CAMINHO_ANDAMENTO, { ...andamento, terminada: true, estado: "falhou" });
    return { estado: "falhou" };
  }
  if (run.status !== "SUCCEEDED") { await gravarJson(CAMINHO_ANDAMENTO, { ...andamento, terminada: true, estado: "falhou" }); return { estado: "falhou" }; }
  const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=${CAMPOS_DO_ROBO}`, { token, fetcher });
  const semana = await guardarLeitura(itens, andamento.paginas ?? (await paginasMonitoradas()), agora);
  await gravarJson(CAMINHO_ANDAMENTO, { ...andamento, terminada: true, estado: "pronta", codigos: true, anuncios: semana.anuncios.length, custoUsd: Number(run.usageTotalUsd ?? 0) || null });
  return { estado: "pronta", anuncios: semana.anuncios.length };
}

/**
 * O que a tela recebe. `pracas`: null = todas (dono e Master); senão, só as campanhas nacionais e os anúncios dessas praças.
 * Devolve { em, anuncios, paginas?, podeEditar }.
 */
export async function anunciosParaTela({ pracas = null, podeEditar = false, fetcher = fetch, agora = Date.now() } = {}) {
  try { await concluirLeitura({ fetcher, agora }); } catch { /* a leitura pendente fica para a próxima abertura */ }
  try { await recuperarCodigos({ fetcher, agora }); } catch { /* sem os números, a tela só fica sem o link; tenta de novo na próxima abertura */ }
  const ultima = await lerJson(CAMINHO_ULTIMA);
  const permitidas = pracas ? new Set(pracas) : null;
  const paginas = await paginasMonitoradas();
  const locais = new Set(paginas.filter((p) => p.praca !== "nacional").map((p) => nomeChave(p.nome)));
  const anuncios = (ultima?.anuncios ?? [])
    // página local que saiu da lista: some da tela já (sem esperar a próxima leitura)
    .filter((a) => a.nacional || locais.has(nomeChave(a.pagina)))
    // a regra de inauguração vale também para o que já foi lido
    .map((a) => ({ ...a, inauguracao: ehInauguracao(`${a.titulo ?? ""} ${a.texto}`) }))
    .filter((a) => !permitidas || a.praca === "nacional" || permitidas.has(a.praca));
  return { em: ultima?.em ?? null, anuncios, podeEditar, ...(podeEditar ? { paginas } : {}) };
}
