// Movimento da região por hora (Estudos de ponto): horário de pico dos lugares de maior movimento perto do ponto (shoppings, supermercados,
// terminais e estações). Pedido do dono, 29/11/2026; complemento de "Quando as concorrentes lotam".
// - Quais lugares: busca de texto do Google com a chave do Atlas, pedindo SÓ o id de cada lugar (Text Search Essentials "IDs Only": sem
//   custo e sem limite no preço conferido em 29/11/2026). O Google já recebe a posição do ponto nas outras buscas do estudo.
// - O pico: o mesmo robô e a mesma guarda do pico das concorrentes (picoAcademias.js: 90 dias por lugar, trava de 80% do mês). Para a Apify
//   vão só os ids dos lugares, nunca o ponto.
// - A lista de lugares de cada ponto fica guardada 90 dias (estudos/movimento/...).
import { lerJson, gravarJson } from "./armazem.js";
import { picoDasAcademias } from "./picoAcademias.js";

export class ErroMovimento extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

export const VALIDADE_DIAS = 90;
/** Os tipos de lugar e quantos de cada (os mais relevantes no Google, dentro do raio da área). */
export const TIPOS_MOVIMENTO = [
  { id: "shopping", rotulo: "Shopping", texto: "shopping center", tipo: "shopping_mall", quantos: 2 },
  { id: "supermercado", rotulo: "Supermercado", texto: "supermercado", tipo: "supermarket", quantos: 2 },
  { id: "transporte", rotulo: "Terminal / estação", texto: "terminal de ônibus", tipo: "transit_station", quantos: 2 },
];
const caminho = (c, raioKm) => `estudos/movimento/${c[0].toFixed(4)}_${c[1].toFixed(4)}-${Math.round(raioKm * 10)}.json`;

/** Retângulo que cobre o círculo (a busca de texto do Google só restringe por retângulo). */
export function retangulo(c, raioKm) {
  const dLat = raioKm / 110.6, dLng = raioKm / (111.32 * Math.cos(c[0] * Math.PI / 180));
  return { low: { latitude: c[0] - dLat, longitude: c[1] - dLng }, high: { latitude: c[0] + dLat, longitude: c[1] + dLng } };
}

/** Ids dos lugares de movimento perto do ponto: [{ id: "places/...", tipo }]. Sem repetidos. */
export async function lugaresDeMovimento(c, raioKm, { chave = process.env.GOOGLE_PLACES_KEY, fetcher = fetch } = {}) {
  if (!chave) throw new ErroMovimento("A busca de lugares ainda não foi configurada no servidor.", 503);
  const listas = await Promise.all(TIPOS_MOVIMENTO.map(async (t) => {
    try {
      const r = await fetcher("https://places.googleapis.com/v1/places:searchText", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Goog-Api-Key": chave, "X-Goog-FieldMask": "places.id" },
        body: JSON.stringify({ textQuery: t.texto, includedType: t.tipo, strictTypeFiltering: true, languageCode: "pt-BR", regionCode: "BR", pageSize: t.quantos, locationRestriction: { rectangle: retangulo(c, raioKm) } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error) return [];
      return (j.places ?? []).slice(0, t.quantos).map((p) => ({ id: `places/${p.id}`, tipo: t.id }));
    } catch { return []; }
  }));
  const vistos = new Set();
  return listas.flat().filter((l) => /^places\/[A-Za-z0-9_-]{10,200}$/.test(l.id) && (vistos.has(l.id) ? false : (vistos.add(l.id), true)));
}

/**
 * Movimento da região.
 * - Sem `iniciar` nem `busca`: só o guardado (nem o Google nem a Apify são chamados).
 * - `iniciar: true` (só quem faz estudos, conferido na rota): acha os lugares (se ainda não guardados) e busca o pico dos que faltam.
 * - `busca: <id>`: confere a busca de pico disparada antes.
 * Devolve { lugares: [{ id, tipo }], porId, faltam, busca?, estado?, semSaldo?, renovaEm? }.
 */
export async function movimentoDaRegiao(pedido, { fetcher = fetch, agora = Date.now(), chave = process.env.GOOGLE_PLACES_KEY, pico = picoDasAcademias } = {}) {
  const c = Array.isArray(pedido?.c) ? pedido.c.map(Number) : [];
  if (c.length !== 2 || !c.every(Number.isFinite) || c[0] < -34 || c[0] > 6 || c[1] < -75 || c[1] > -32) throw new ErroMovimento("Posição inválida.");
  const raioKm = Math.min(5, Math.max(0.3, Math.round(Number(pedido?.raioKm) * 10) / 10 || 2));
  let guardado = await lerJson(caminho(c, raioKm));
  if (!(guardado?.em && agora - Date.parse(guardado.em) < VALIDADE_DIAS * 864e5)) guardado = null;
  if (!guardado) {
    if (!pedido?.iniciar) return { lugares: [], porId: {}, faltam: 0 };
    guardado = { em: new Date(agora).toISOString(), lugares: await lugaresDeMovimento(c, raioKm, { chave, fetcher }) };
    // nenhum lugar (Google fora do ar ou região sem nada): não guarda, tenta de novo na próxima abertura
    if (guardado.lugares.length) await gravarJson(caminho(c, raioKm), guardado);
  }
  const lugares = guardado.lugares ?? [];
  if (!lugares.length) return { lugares, porId: {}, faltam: 0 };
  const ids = lugares.map((l) => l.id);
  const r = await pico({ ids, ...(pedido?.iniciar ? { iniciar: true } : {}), ...(pedido?.busca ? { busca: pedido.busca } : {}) }, { fetcher, agora, permitidos: async () => new Set(ids) });
  return { lugares, ...r };
}
