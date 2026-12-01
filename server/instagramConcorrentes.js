// Marketing > Concorrência: o Instagram das redes concorrentes (perfil público: seguidores e os 12 posts mais recentes). Pedido do dono, 30/11/2026.
// Lido pela Apify (robô oficial apify~instagram-profile-scraper, US$ 0,0026 por perfil no plano gratuito, conferido em 30/11/2026).
// - Uma vez por semana (despertador da Vercel, rotina "instagram-concorrentes", terça logo depois dos anúncios).
// - Guarda só o que o perfil mostra a qualquer visitante: nome, seguidores, número de posts e, de cada post recente, a legenda, a data,
//   o tipo e o total de curtidas e comentários. Nada de quem curtiu ou comentou, nem as imagens.
// - Quem vê: o mesmo dos anúncios (dono e Master, tudo; unidades, os perfis nacionais e os da própria praça).
// - Trava de custo: a mesma dos outros recursos (80% do limite do mês da Apify).
import { lerJson, gravarJson } from "./armazem.js";
import { folgaDoMes } from "./picoAcademias.js";
import { ErroConcorrencia } from "./anunciosConcorrentes.js";

export const ROBO_INSTAGRAM = "apify~instagram-profile-scraper";
export const PRECO_POR_PERFIL = 0.0026;

/** Perfis aprovados pelo dono em 30/11/2026 (os institucionais conferidos por ele; os locais achados na busca). A Unique (@academiaunique) não abriu no teste. */
export const PERFIS_PADRAO = [
  { usuario: "smartfit", rede: "Smart Fit", praca: "nacional" },
  { usuario: "bluefitacademia", rede: "Bluefit", praca: "nacional" },
  { usuario: "panobiancoacademia", rede: "Panobianco", praca: "nacional" },
  { usuario: "selfitacademias", rede: "Selfit", praca: "nacional" },
  { usuario: "skyfitacademias", rede: "Skyfit", praca: "nacional" },
  { usuario: "bioritmo", rede: "Bio Ritmo", praca: "nacional" },
  { usuario: "ironberg_ct", rede: "Ironberg", praca: "nacional" },
  { usuario: "academiagavioes", rede: "Gaviões", praca: "nacional" },
  { usuario: "bt_bodytech", rede: "Bodytech", praca: "nacional" },
  { usuario: "academiaevolve", rede: "Evolve", praca: "nacional" },
  { usuario: "academia.corpoesaude", rede: "Corpo e Saúde", praca: "nacional" },
  { usuario: "ironbergbrasilia", rede: "Ironberg", praca: "df" },
  { usuario: "engenhariadocorpovicentepires", rede: "Engenharia do Corpo", praca: "df" },
  { usuario: "engenhariadocorpoceilandiadf", rede: "Engenharia do Corpo", praca: "df" },
  { usuario: "engenhariadocorpogoianiat7", rede: "Engenharia do Corpo", praca: "goiania" },
];
export const custoMaximo = (n) => n * PRECO_POR_PERFIL + 0.02;

const CAMINHO_ULTIMA = "marketing/concorrencia/instagram-ultima.json";
const caminhoSemana = (dia) => `marketing/concorrencia/instagram-semana-${dia}.json`;
const CAMINHO_ANDAMENTO = "marketing/concorrencia/instagram-andamento.json";

const USUARIO = /^[a-z0-9._]{1,30}$/;
const CODIGO = /^[A-Za-z0-9_-]{5,40}$/;
const TIPO = { Image: "foto", Video: "video", Sidecar: "carrossel" };
const numero = (x) => (Number.isFinite(Number(x)) ? Number(x) : null);

/** Um post recente -> só o que é público e serve para a tela. Curtidas escondidas pela conta (a Apify manda -1) ficam como null. */
export function postDoItem(p) {
  const codigo = CODIGO.test(String(p?.shortCode ?? "")) ? String(p.shortCode) : null;
  const data = Date.parse(p?.timestamp ?? "");
  if (!codigo || !Number.isFinite(data)) return null;
  const curtidas = numero(p?.likesCount);
  return {
    codigo, tipo: TIPO[p?.type] ?? "foto", data: new Date(data).toISOString(), fixado: !!p?.isPinned,
    legenda: String(p?.caption ?? "").trim().slice(0, 800),
    curtidas: curtidas != null && curtidas >= 0 ? curtidas : null, comentarios: Math.max(0, numero(p?.commentsCount) ?? 0),
  };
}

/** Um item do robô -> perfil do Atlas. Perfil que não abriu (inexistente, privado) volta só com o aviso. */
export function perfilDoItem(it, cadastro) {
  const base = { usuario: cadastro.usuario, rede: cadastro.rede, praca: cadastro.praca };
  if (!it || it.error || it.private || numero(it.followersCount) == null) return { ...base, erro: it?.private ? "perfil privado" : "não foi possível ler o perfil" };
  return {
    ...base, nome: String(it.fullName ?? "").slice(0, 120) || null, seguidores: numero(it.followersCount), postsTotal: numero(it.postsCount), verificado: !!it.verified,
    posts: (Array.isArray(it.latestPosts) ? it.latestPosts : []).map(postDoItem).filter(Boolean).slice(0, 12),
  };
}

// ---------- Foto de perfil das redes (pedido do dono, 30/11/2026) ----------
// Lida pela rotina de 4 em 4 horas do Instagram (scripts/fotos-concorrentes.mjs), pelo Business Discovery da Meta, como a dos influenciadores
// (sem Apify, sem custo). O link da foto do Instagram vence em poucos dias: fica uma cópia pequena (160 px), trocada a cada 7 dias.
export const CAMINHO_FOTOS = "marketing/concorrencia/fotos.json";
/** Id da foto junto das imagens do Instagram (nunca é só número: não se confunde com post ou story). */
export const idDaFotoConcorrente = (usuario) => `concorrente-${usuario}`;
/** Perfis que a pessoa vê: null = todas as praças (dono e Master); senão os nacionais e os dessas praças. */
export const perfisVisiveis = (pracas) => PERFIS_PADRAO.filter((p) => !pracas || p.praca === "nacional" || pracas.includes(p.praca));
/** Perfis com foto guardada que a pessoa pode ver: [{ usuario, rede, praca }]. */
export async function fotosVisiveis(pracas) {
  const g = (await lerJson(CAMINHO_FOTOS).catch(() => null)) ?? {};
  return perfisVisiveis(pracas).filter((p) => g[p.usuario]?.foto).map(({ usuario, rede, praca }) => ({ usuario, rede, praca }));
}

export async function perfisMonitorados() {
  return PERFIS_PADRAO;
}

function chaveApify() {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new ErroConcorrencia("A leitura do Instagram ainda não foi configurada no servidor.", 503);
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
/** Entrada do robô: só os perfis, sem o extra pago ("about"). */
export const entradaDoRoboInstagram = (perfis) => ({ usernames: perfis.map((p) => p.usuario), includeAboutSection: false });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Guarda a leitura: a semana e a "última", com os seguidores da leitura anterior para mostrar a variação. */
async function guardarLeitura(itens, perfis, agora) {
  const porUsuario = new Map((Array.isArray(itens) ? itens : []).map((it) => [String(it?.username ?? it?.inputUrl ?? "").toLowerCase().replace(/^.*instagram\.com\//, "").replace(/\/$/, ""), it]));
  const anterior = await lerJson(CAMINHO_ULTIMA);
  const antes = new Map((anterior?.perfis ?? []).filter((p) => p.seguidores != null).map((p) => [p.usuario, p.seguidores]));
  const em = new Date(agora).toISOString();
  const leitura = {
    em, anteriorEm: anterior?.em ?? null,
    perfis: perfis.map((c) => { const p = perfilDoItem(porUsuario.get(c.usuario), c); return p.erro ? p : { ...p, seguidoresAntes: antes.get(c.usuario) ?? null }; }),
  };
  await gravarJson(caminhoSemana(em.slice(0, 10)), leitura);
  await gravarJson(CAMINHO_ULTIMA, leitura);
  return leitura;
}

/** Leitura da semana (rotina do despertador). Mesmo jeito da leitura dos anúncios: não lê de novo antes de 6 dias (a não ser com `forcar`). */
export async function lerInstagramDaSemana({ fetcher = fetch, agora = Date.now(), forcar = false, esperar = espera } = {}) {
  const ultima = await lerJson(CAMINHO_ULTIMA);
  if (!forcar && ultima?.em && agora - Date.parse(ultima.em) < 6 * 864e5) return { rodou: false, motivo: "já lido esta semana" };
  const token = chaveApify();
  const perfis = await perfisMonitorados();
  const { folga } = await folgaDoMes({ token, fetcher });
  if (folga < custoMaximo(perfis.length)) return { rodou: false, motivo: "limite de buscas do mês" };
  // teto na própria Apify: a Apify recusa teto abaixo de US$ 0,50; o gasto real fica no preço dos perfis enviados
  const run = (await apify(`/acts/${ROBO_INSTAGRAM}/runs?maxTotalChargeUsd=0.5&timeout=300`, { token, fetcher, metodo: "POST", corpo: entradaDoRoboInstagram(perfis) })).data;
  if (!run?.id) throw new ErroConcorrencia("A leitura não começou agora.", 502);
  await gravarJson(CAMINHO_ANDAMENTO, { em: new Date(agora).toISOString(), busca: run.id, perfis });
  for (let i = 0; i < 10; i++) {
    await esperar(5000);
    const r = await concluirLeituraInstagram({ fetcher, agora });
    if (r.estado !== "rodando") return { rodou: true, ...r };
  }
  return { rodou: true, estado: "rodando" };
}

/** Termina uma leitura em andamento, se o robô já acabou. { estado: "nenhuma" | "rodando" | "pronta" | "falhou" }. */
export async function concluirLeituraInstagram({ fetcher = fetch, agora = Date.now() } = {}) {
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
  const itens = await apify(`/datasets/${run.defaultDatasetId}/items?clean=true&fields=username,inputUrl,error,private,fullName,followersCount,postsCount,verified,latestPosts`, { token, fetcher });
  const leitura = await guardarLeitura(itens, andamento.perfis ?? (await perfisMonitorados()), agora);
  const lidos = leitura.perfis.filter((p) => !p.erro).length;
  await gravarJson(CAMINHO_ANDAMENTO, { ...andamento, terminada: true, estado: "pronta", perfis: andamento.perfis, lidos, custoUsd: Number(run.usageTotalUsd ?? 0) || null });
  return { estado: "pronta", perfis: lidos };
}

/** O que a tela recebe. `pracas`: null = todas (dono e Master); senão, os perfis nacionais e os dessas praças. */
export async function instagramParaTela({ pracas = null, fetcher = fetch, agora = Date.now() } = {}) {
  try { await concluirLeituraInstagram({ fetcher, agora }); } catch { /* a leitura pendente fica para a próxima abertura */ }
  const ultima = await lerJson(CAMINHO_ULTIMA);
  const permitidas = pracas ? new Set(pracas) : null;
  const perfis = (ultima?.perfis ?? []).filter((p) => USUARIO.test(p.usuario) && (!permitidas || p.praca === "nacional" || permitidas.has(p.praca)));
  const fotos = await fotosVisiveis(pracas).catch(() => []);
  return { em: ultima?.em ?? null, anteriorEm: ultima?.anteriorEm ?? null, perfis, fotos };
}
