// Aviso de academia nova perto das unidades da rede (tela de Alertas). Pedido do dono, 29/11/2026.
// - Uma vez por mês (despertador da Vercel, rotina "academias-novas"), para cada unidade com posição conhecida, pede ao Google a lista das
//   academias num raio de 2 km (Places Aggregate, só categoria PRINCIPAL academia: fora quadras e parques) e compara com o mês anterior.
// - Academia que não estava na lista anterior vira aviso; só dela o Atlas busca nome e posição (Place Details). A 1ª vez de cada unidade só
//   monta a lista de referência, sem aviso (senão tudo pareceria novo).
// - Custo: dentro da cota grátis do Google (5 mil listas e 10 mil detalhes por mês, conferido em 29/11/2026); não usa a Apify.
// - Guardado no Blob: a lista de cada unidade (alertas/academias-perto/<id>.json) e os avisos dos últimos 12 meses (alertas/academias-novas.json).
import { lerJson, gravarJson } from "./armazem.js";
import { redeDe } from "./pois.js";

export class ErroAcademiasNovas extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const RAIO_KM = 2;
/** Intervalo mínimo entre duas rodadas (o despertador é mensal; isto evita rodar de novo se for chamado duas vezes). */
export const INTERVALO_DIAS = 25;
const MESES_GUARDADOS = 12;
const caminhoLista = (id) => `alertas/academias-perto/${id}.json`;
const CAMINHO_AVISOS = "alertas/academias-novas.json";

const km = (a, b) => Math.hypot((a[0] - b[0]) * 110.6, (a[1] - b[1]) * 111.32 * Math.cos(((a[0] + b[0]) / 2) * Math.PI / 180));

/** Ids do Google das academias (categoria principal) no círculo. Mais de 100: divide em 7 círculos menores, como na busca do estudo. */
export async function idsNoCirculo(c, raioM, { chave, fetcher = fetch, nivel = 0 }) {
  const r = await fetcher("https://areainsights.googleapis.com/v1:computeInsights", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": chave },
    body: JSON.stringify({ insights: ["INSIGHT_PLACES"], filter: { locationFilter: { circle: { latLng: { latitude: c[0], longitude: c[1] }, radius: Math.round(raioM) } }, typeFilter: { includedPrimaryTypes: ["gym", "fitness_center"] }, operatingStatus: ["OPERATING_STATUS_OPERATIONAL"] } }),
  });
  const j = await r.json().catch(() => ({}));
  if (j.error && /maximum number of allowed places/i.test(j.error.message ?? "") && nivel < 2) {
    const d = raioM * 0.55, out = [];
    for (const [dx, dy] of [[0, 0], ...Array.from({ length: 6 }, (_, k) => [Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3)])])
      out.push(...await idsNoCirculo([c[0] + dy * d / 110600, c[1] + dx * d / (111320 * Math.cos(c[0] * Math.PI / 180))], raioM * 0.55, { chave, fetcher, nivel: nivel + 1 }));
    return [...new Set(out)];
  }
  if (j.error || !r.ok) throw new ErroAcademiasNovas("O Google não respondeu à lista de academias agora.", 502);
  return [...new Set((j.placeInsights ?? []).map((p) => p.place).filter(Boolean))];
}

async function detalhe(id, c, { chave, fetcher }) {
  try {
    const r = await fetcher(`https://places.googleapis.com/v1/${id}`, { headers: { "X-Goog-Api-Key": chave, "X-Goog-FieldMask": "displayName,location,formattedAddress", "Accept-Language": "pt-BR" } });
    const j = await r.json();
    if (!j.location) return null;
    const pc = [j.location.latitude, j.location.longitude];
    const nome = j.displayName?.text ?? "Sem nome";
    return { id, nome, endereco: j.formattedAddress ?? "", km: Math.round(km(c, pc) * 10) / 10, rede: redeDe(nome) };
  } catch { return null; }
}

/**
 * Uma rodada: compara a lista de cada unidade com a anterior e grava os avisos novos.
 * `unidades`: [{ id, nome, c: [lat, lng] }]. Devolve { rodou, unidades, base, novas } (base = unidades que só montaram a lista de referência).
 * Não roda de novo antes de INTERVALO_DIAS desde a última rodada, a não ser com `forcar`.
 */
export async function vigiarAcademias(unidades, { chave = process.env.GOOGLE_PLACES_KEY, fetcher = fetch, agora = Date.now(), forcar = false } = {}) {
  if (!chave) throw new ErroAcademiasNovas("A busca de academias ainda não foi configurada no servidor.", 503);
  const avisos = (await lerJson(CAMINHO_AVISOS)) ?? { ultimaRodada: null, avisos: [] };
  if (!forcar && avisos.ultimaRodada && agora - Date.parse(avisos.ultimaRodada) < INTERVALO_DIAS * 864e5) return { rodou: false, ultimaRodada: avisos.ultimaRodada };
  const em = new Date(agora).toISOString(), mes = em.slice(0, 7);
  let base = 0;
  const novas = [];
  for (const u of unidades) {
    if (!Array.isArray(u.c)) continue;
    let ids;
    try { ids = await idsNoCirculo(u.c, RAIO_KM * 1000, { chave, fetcher }); } catch { continue; } // falha numa unidade não para as outras
    const antes = await lerJson(caminhoLista(u.id));
    await gravarJson(caminhoLista(u.id), { em, unidade: u.nome, ids });
    if (!antes?.ids) { base++; continue; }
    const conhecidas = new Set(antes.ids);
    for (const id of ids.filter((x) => !conhecidas.has(x))) {
      const d = await detalhe(id, u.c, { chave, fetcher });
      // World Gym nova perto não é concorrente; fora do raio (o Google às vezes devolve o lugar na borda) também não entra
      if (d && d.rede !== "World Gym" && d.km <= RAIO_KM + 0.1) novas.push({ mes, unidade: u.nome, ...d });
    }
  }
  const corte = new Date(agora - MESES_GUARDADOS * 30.44 * 864e5).toISOString().slice(0, 7);
  const lista = [...novas, ...(avisos.avisos ?? []).filter((a) => a.mes >= corte && !novas.some((n) => n.unidade === a.unidade && n.id === a.id))];
  await gravarJson(CAMINHO_AVISOS, { ultimaRodada: em, avisos: lista });
  return { rodou: true, unidades: unidades.length, base, novas: novas.length };
}

/**
 * Avisos para a tela de Alertas: quem tem acesso por unidade vê só as próprias. Devolve { ultimaRodada, avisos } (mais recentes primeiro).
 */
export async function avisosDeAcademiasNovas({ unidadesPermitidas = null } = {}) {
  const g = (await lerJson(CAMINHO_AVISOS)) ?? { ultimaRodada: null, avisos: [] };
  const permitidas = unidadesPermitidas ? new Set(unidadesPermitidas) : null;
  const avisos = (g.avisos ?? []).filter((a) => !permitidas || permitidas.has(a.unidade))
    .sort((a, b) => (b.mes > a.mes ? 1 : b.mes < a.mes ? -1 : a.unidade.localeCompare(b.unidade) || a.km - b.km))
    .map(({ mes, unidade, nome, endereco, km: dist, rede }) => ({ mes, unidade, nome, endereco, km: dist, rede }));
  return { ultimaRodada: g.ultimaRodada ?? null, avisos };
}
