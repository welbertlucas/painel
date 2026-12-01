// Estudos de ponto > Preço das concorrentes: mensalidade de cada unidade das redes low cost e tradicionais, lida dos sites públicos
// das próprias redes (pedido do dono, 30/11/2026). Sem Apify e sem custo.
// - Uma vez por semana, pela rotina precos-redes.yml do GitHub (são ~1.300 páginas: pesado demais para uma função da Vercel).
// - Nunca manda posição nenhuma para os sites das redes: baixa a lista inteira de cada rede e o Atlas separa aqui as unidades perto do ponto
//   (o ponto estudado é estratégia comercial).
// - Guarda por rede em estudos/precos-redes/<rede>.json. Leitura que vier com bem menos unidades que a anterior não substitui a anterior
//   (o site da rede pode ter mudado); fica registrada em estudos/precos-redes/situacao.json.
// - Cada plano: `mensal` = mensalidade cheia (depois das promoções); `promo` = o que a rede cobra hoje no começo, quando é menor, com o texto da condição.
import { lerJson, gravarJson } from "./armazem.js";

export const REDES_PRECO = [
  { id: "smartfit", rede: "Smart Fit", site: "smartfit.com.br" },
  { id: "bluefit", rede: "Bluefit", site: "bluefit.com.br" },
  { id: "selfit", rede: "Selfit", site: "selfitacademias.com.br" },
  { id: "skyfit", rede: "Skyfit", site: "skyfitacademia.com" },
  { id: "panobianco", rede: "Panobianco", site: "panobiancoacademia.com.br" },
  { id: "pratique", rede: "Pratique", site: "pratiquefitness.com.br" },
  { id: "evolve", rede: "Evolve", site: "academiaevolve.com.br" },
  { id: "corpoesaude", rede: "Corpo e Saúde", site: "academiacorpoesaude.com.br" },
  { id: "engenhariadocorpo", rede: "Engenharia do Corpo", site: "engenhariadocorpo.com.br" },
];
const caminhoRede = (id) => `estudos/precos-redes/${id}.json`;
const CAMINHO_SITUACAO = "estudos/precos-redes/situacao.json";

// ---------- utilidades (puras) ----------
const num = (x) => { if (x == null || x === "") return null; const n = Number(x); return Number.isFinite(n) ? n : null; };
/** "1.299,90" | "129,90" | "129.9" | 129.9 -> 129.9 */
export function reaisDeTexto(x) {
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  const s = String(x ?? "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  const v = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(v) ? v : null;
}
const r2 = (v) => Math.round(v * 100) / 100;
const posicao = (lat, lng) => {
  const a = num(lat), b = num(lng);
  return a != null && b != null && Math.abs(a) <= 90 && Math.abs(b) <= 180 && !(a === 0 && b === 0) ? [Math.round(a * 1e6) / 1e6, Math.round(b * 1e6) / 1e6] : null;
};
export function kmEntre(a, b) {
  const rad = Math.PI / 180, dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
const titulo = (s) => String(s ?? "").toLowerCase().replace(/(^|[\s/(-])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase()).trim();
/** Plano que não é mensalidade de uma pessoa: diária, avulso, day use, "em dobro"/duo/casal, aula experimental. */
export const PLANO_FORA = /di[aá]ria|day ?use|day ?pass|avuls|dobro|\bduo\b|casal|experimental|\bteste\b/i;
/** Plano no formato do Atlas, ou null quando não serve (fora da faixa de mensalidade de academia). */
export function plano(nome, mensal, promo = null, promoTexto = null, fidelidade = null) {
  const m = num(mensal);
  if (!nome || PLANO_FORA.test(nome) || m == null || m < 30 || m > 1500) return null;
  const p = num(promo);
  return { nome: String(nome).trim().slice(0, 60), mensal: r2(m), promo: p != null && p >= 0 && p < m - 0.009 ? r2(p) : null, promoTexto: p != null && p < m - 0.009 && promoTexto ? String(promoTexto).slice(0, 80) : null, fidelidade: num(fidelidade) };
}
/** Unidade no formato do Atlas, ou null sem posição ou sem plano. */
export function unidade(id, nome, cidade, uf, c, planos, extra = {}) {
  const ps = planos.filter(Boolean);
  if (!c || !ps.length) return null;
  return { id: String(id), nome: String(nome ?? "").trim().slice(0, 80), cidade: cidade ? titulo(cidade) : null, uf: uf ? String(uf).toUpperCase().slice(0, 2) : null, c, planos: ps, ...(extra.prevenda ? { prevenda: true } : {}), ...(extra.url ? { url: extra.url } : {}), ...(extra.aprox ? { aprox: true } : {}) };
}

// ---------- conversão de cada rede (puras: recebem o JSON/HTML da rede) ----------
const NOME_SMART = { fit: "Fit", smart: "Smart", black: "Black" };
/** Smart Fit: um item de /academias.json. `value` é o preço de hoje; `original_price_no_format`, o cheio; `installments` = meses da promoção. */
export function smartfitDoItem(x) {
  if (!x || x.is_digital) return null;
  const pos = x.address?.position;
  const [cidade, uf] = String(x.address?.third_line ?? "").split(" - ");
  const planos = Object.entries(x.prices ?? {}).map(([k, v]) => plano(NOME_SMART[k] ?? titulo(k), v?.original_price_no_format ?? v?.value, v?.value, v?.installments > 0 ? `por ${v.installments} meses` : "promoção", null));
  return unidade(x.permalink ?? x.id, x.name, cidade, uf, posicao(pos?.latitude, pos?.longitude), planos, { prevenda: x.opened === false, url: x.permalink ? `https://www.smartfit.com.br/academias/${x.permalink}` : null });
}
/** Bluefit: unidade da API (/unidade?slug=). "de 149.90 por" = cheio; totalValue = o de hoje (1º mês). */
export function bluefitDaUnidade(u, c) {
  if (!u) return null;
  const planos = (u.planos ?? []).map((p) => {
    const de = reaisDeTexto(/de\s*([\d.,]+)/i.exec(String(p.promotionalValueCompleteDescription ?? ""))?.[1]);
    const hoje = num(p.totalValue);
    return de ? plano(titulo(p.name), de, hoje, String(p.textMonthDescription ?? "").trim() || "promoção") : plano(titulo(p.name), hoje);
  });
  const lat = u.endereco?.lat_long?.data;
  return unidade(u.slug ?? u.id, String(u.nome ?? "").replace(/\s*-\s*(pr[ée]-?venda|inaugurada|em breve)\s*$/i, ""), u.endereco?.cidade?.nome, u.endereco?.cidade?.estado?.nome,
    c ?? posicao(lat?.lat, lat?.lng), planos, { prevenda: /pr[ée]-?venda/i.test(String(u.nome ?? "")), url: u.slug ? `https://www.bluefit.com.br/academia/${u.slug}` : null });
}
const NOME_SELFIT = { plus: "Plus", light: "Light", mega_plus: "Mega Plus", infinity: "Infinity", legacy: "Legacy" };
/** Selfit: valor mês a mês (month_01..12). Cheio = o último mês com valor; promoção = os primeiros meses mais baratos. */
export function selfitDoItem(u) {
  if (!u || u.active === false) return null;
  const planos = (u.plans ?? []).filter((p) => p.active !== false).map((p) => {
    const meses = Array.from({ length: 12 }, (_, i) => num(p[`month_${String(i + 1).padStart(2, "0")}_value`])).filter((v) => v != null && v > 0);
    if (!meses.length) return null;
    const cheio = meses[meses.length - 1], primeiros = meses.findIndex((v) => v >= cheio - 0.009);
    return plano(NOME_SELFIT[p.name] ?? titulo(String(p.name).replace(/_/g, " ")), cheio, meses[0], primeiros > 0 ? (primeiros === 1 ? "no 1º mês" : `nos ${primeiros} primeiros meses`) : null);
  });
  return unidade(u.id, titulo(u.name), u.city, u.uf, posicao(u.latitude, u.longitude), planos, { prevenda: !!(u.pre_sale || u.pre_opening), url: u.url || null });
}
/** Skyfit: planos por filial; o anual vem com o valor do ano (vira por mês). */
export function skyfitDaUnidade(u, planosDaFilial) {
  if (!u) return null;
  const planos = (planosDaFilial ?? []).filter((p) => !p.isAvulsa).map((p) => {
    const meses = Math.max(1, num(p.months) ?? 1), anual = p.membershipType !== "Monthly recurrence" && meses > 1;
    const promo = num(p.valuePromotionalPeriod);
    return plano(p.siteDisplayName || titulo(p.name), anual ? p.value / meses : p.value, promo && promo > 0 ? promo : null, "período promocional", anual ? meses : null);
  });
  return unidade(u.branchId ?? u.id, titulo(String(u.tradeName ?? u.name ?? "").replace(/^\d+\s+/, "").replace(/^skyfit academia\s*-\s*/i, "")), u.city, u.state, posicao(u.latitude, u.longitude), planos,
    { url: u.id ? `https://www.skyfitacademia.com/matricula?unidade=${encodeURIComponent(u.id)}` : null });
}
/** Panobianco: lista de unidades + /dados/{evo_id}. promo_valor (0 = grátis) vale por promo_meses. */
export function panobiancoDaUnidade(u, dados) {
  if (!u || !dados) return null;
  const planos = (dados.planos ?? []).map((p) => plano(p.nome, p.valor, p.promo_valor, p.promo_meses > 0 ? (p.promo_valor === 0 ? `${p.promo_meses} ${p.promo_meses === 1 ? "mês grátis" : "meses grátis"}` : `por ${p.promo_meses} ${p.promo_meses === 1 ? "mês" : "meses"}`) : null));
  return unidade(u.evo_id ?? u.id, titulo(u.internal_name || u.name), u.city, u.state, posicao(u.lat, u.lng), planos, { prevenda: !!u.is_presale, url: u.slug ? `https://www.panobiancoacademia.com.br/academias/${encodeURIComponent(u.slug)}` : null });
}
/** Pratique: um preço só por unidade (o "a partir de" do site), com a faixa da unidade. */
export function pratiqueDoItem(u) {
  if (!u || !/\bbrasil\b/i.test(`${u.busca ?? ""} ${u.end ?? ""}`)) return null;
  const m = /,\s*([^,]+?)\s*-\s*([A-Z]{2}),\s*Brasil/i.exec(String(u.end ?? ""));
  const de = reaisDeTexto(u.preco_de), por = reaisDeTexto(u.preco);
  return unidade(u.slug ?? u.id, titulo(u.nome), m?.[1], m?.[2], posicao(u.lat, u.lng), [plano(u.categoria ? `A partir de (${titulo(u.categoria)})` : "A partir de", de && por && de > por ? de : por, de && por && de > por ? por : null, "promoção")],
    { prevenda: !!(Number(u.pre_venda) || Number(u.em_breve)), url: u.url || null });
}
/** Texto visível de um HTML (sem scripts e estilos), com uma linha por pedaço. */
export function textoDoHtml(h) {
  const t = String(h ?? "").replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
  return t.split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
}
/** Evolve: planos escritos na página da unidade ("Plano / FIT / R$ 159,90 / ... depois R$ 159,90/mês"). */
export function evolvePlanosDoHtml(h) {
  const t = textoDoHtml(h).replace(/R\$\s*\n?\s*(\d{1,3}(?:\.\d{3})*)\s*\n?\s*,\s*\n?\s*(\d{2})/g, "R$ $1,$2").replace(/Ades[aã]o:?\s*R\$\s*[\d.,]+/gi, "");
  const blocos = t.split(/\nPlano\n/).slice(1);
  return blocos.map((b) => {
    const nome = b.split("\n")[0];
    const precos = [...b.matchAll(/R\$\s*([\d.]+,\d{2})/g)].map((m) => reaisDeTexto(m[1])).filter((v) => v != null);
    const depois = reaisDeTexto(/depois\s+R\$\s*([\d.]+,\d{2})/i.exec(b)?.[1]);
    if (!precos.length) return null;
    const cheio = depois ?? precos[0], hoje = Math.min(...precos);
    const cond = /(No 1º mês|nos? \d+ primeiros meses)/i.exec(b)?.[1];
    return plano(titulo(nome), cheio, hoje, cond ? cond.toLowerCase() : "promoção", /(\d+)\s*meses de fidelidade/i.exec(b) ? Number(/(\d+)\s*meses de fidelidade/i.exec(b)[1]) : null);
  });
}
/** Evolve: cartões da página /unidades (link ./unidades/<slug> com a posição em dois atributos de nome qualquer). */
export function evolveUnidadesDoHtml(h) {
  const out = new Map();
  for (const m of String(h ?? "").matchAll(/<a\b([^>]*?)href="\.?\/?unidades\/([a-z0-9-]+)"([^>]*)>/gi)) {
    const attrs = `${m[1]} ${m[3]}`;
    const nums = [...attrs.matchAll(/="(-?\d{1,3}\.\d{4,})"/g)].map((x) => Number(x[1]));
    const c = nums.length >= 2 ? posicao(nums[0], nums[1]) : null;
    if (c && !out.has(m[2])) out.set(m[2], c);
  }
  return [...out].map(([slug, c]) => ({ slug, c }));
}
/** Pacto (Corpo e Saúde, Engenharia do Corpo): códigos de unidade, chave e planos que o site da unidade oferece (links do checkout). */
export function pactoDoHtml(h) {
  const links = [...String(h ?? "").replace(/&amp;/g, "&").matchAll(/checkout\?un=(\d+)&k=([0-9a-f]{16,64})&pl=(\d+)/g)];
  if (!links.length) return null;
  return { un: links[0][1], k: links[0][2], planos: [...new Set(links.map((l) => Number(l[3])))] };
}
/** Planos escritos nos cartões da página da unidade (nome, "de R$ 120", "Por: R$ 54 No 1º mês", fidelidade), por código do checkout. Servem para o
 *  plano que o site mostra mas o Pacto não devolve na lista (plano de campanha). */
export function planosDosCartoes(h) {
  const html = String(h ?? "").replace(/&amp;/g, "&");
  const out = new Map();
  let ant = 0;
  for (const m of html.matchAll(/checkout\?un=\d+&k=[0-9a-f]+&pl=(\d+)/g)) {
    const seg = html.slice(ant, m.index);
    ant = m.index + m[0].length;
    const nome = [...seg.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)].map((x) => x[2].replace(/<[^>]+>/g, "").trim()).filter(Boolean).pop();
    const cod = Number(m[1]);
    if (!nome || out.has(cod)) continue;
    const txt = seg.replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const de = reaisDeTexto(/\bde\s*R\$\s*([\d.,]+)/i.exec(txt)?.[1]), por = /Por:\s*R\$\s*([\d.,]+)\s*(No 1º mês)?/i.exec(txt);
    const valor = reaisDeTexto(por?.[1]);
    if (valor == null) continue;
    const primeiroMes = !!por[2];
    out.set(cod, plano(nome, primeiroMes && de ? de : valor, primeiroMes && de ? valor : null, primeiroMes ? "no 1º mês" : null, num(/Fidelidade de (\d+) meses/i.exec(txt)?.[1])));
  }
  return out;
}
/** "AGUAS CLARAS | MAIS SAUDE GOLD." -> "Mais Saude Gold"; "MENSAL RECORRENTE UNIDADE 130" -> "Mensal Recorrente Unidade" (preço ou ano no fim do nome sai); "START - RECORRENTE - ENG26" -> "Start". */
export const nomePacto = (s) => titulo(String(s ?? "").split("|").pop().replace(/\s-\s.*$/, "").replace(/[.\s]+$/, "").replace(/\s+\d{2,4}$/, ""));
const UF_DO_ESTADO = { ACRE: "AC", ALAGOAS: "AL", AMAPA: "AP", AMAZONAS: "AM", BAHIA: "BA", CEARA: "CE", "DISTRITO FEDERAL": "DF", "ESPIRITO SANTO": "ES", GOIAS: "GO", MARANHAO: "MA",
  "MATO GROSSO": "MT", "MATO GROSSO DO SUL": "MS", "MINAS GERAIS": "MG", PARA: "PA", PARAIBA: "PB", PARANA: "PR", PERNAMBUCO: "PE", PIAUI: "PI", "RIO DE JANEIRO": "RJ", "RIO GRANDE DO NORTE": "RN",
  "RIO GRANDE DO SUL": "RS", RONDONIA: "RO", RORAIMA: "RR", "SANTA CATARINA": "SC", "SAO PAULO": "SP", SERGIPE: "SE", TOCANTINS: "TO" };
/** Sigla do estado: "SP" fica; "DISTRITO FEDERAL" vira "DF". */
export const ufDe = (s) => { const t = String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim(); return /^[A-Z]{2}$/.test(t) ? t : UF_DO_ESTADO[t] ?? null; };
/** Nome da unidade no Pacto: "CORPO E SAUDE | AGUAS CLARAS 1 Q. 301" -> "Aguas Claras 1 Q. 301"; "EC - SANTOS, SP" -> "Santos". */
export const nomeUnidadePacto = (s) => titulo(String(s ?? "").split("|").pop().replace(/^\s*(EC|ENGENHARIA DO CORPO|CORPO E SA[UÚ]DE)\s*-\s*/i, "").replace(/\s*[,-]\s*[A-Z]{2}\s*$/i, "").trim());
/** Nome da unidade como o site da rede escreve (o cadastro do Pacto às vezes repete o nome de outra unidade): "Centro &#8211; GO" -> "Centro";
 *  "Vacaria, RS" -> "Vacaria". */
export function nomeDoSite(t) {
  const s = String(t ?? "").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&").replace(/<[^>]*>/g, "")
    .replace(/\s*(?:[–-]|,)\s*[A-Z]{2}\s*$/, "").replace(/\s+/g, " ").trim();
  return s && s === s.toUpperCase() ? titulo(s) : s;
}
/** Pacto: unidade + planos; só os planos que o site mostra (a API traz também convênios). Sem latitude e longitude no Pacto, vale `cDoEndereco`
 *  (achada pelo endereço; fica marcada como aproximada). */
export function pactoDaUnidade(un, planos, codigosDoSite, slug, url, cDoEndereco = null, nomeNoSite = null, cartoes = null) {
  if (!un) return null;
  const ok = new Set(codigosDoSite ?? []);
  const doPacto = (planos ?? []).filter((p) => ok.has(Number(p.codigo)));
  const achados = new Set(doPacto.map((p) => Number(p.codigo)));
  // plano que o site mostra e o Pacto não devolve: vale o que o cartão do site diz
  const doSite = [...ok].filter((c) => !achados.has(c)).map((c) => cartoes?.get(c) ?? null);
  const ps = [...doPacto.map((p) => plano(nomePacto(p.nome), p.mensalidade, p.primeiraParcela, "no 1º mês", p.fidelidade)), ...doSite];
  const uf = ufDe(un.estado) ?? ufDe(/,\s*([A-Z]{2})\s*$/i.exec(String(un.nome ?? ""))?.[1]);
  const c = posicao(un.latitude, un.longitude);
  return unidade(slug ?? un.codigo, nomeDoSite(nomeNoSite) || nomeUnidadePacto(un.nome), un.cidade, uf, c ?? cDoEndereco, ps, { url, aprox: !c && !!cDoEndereco });
}

// ---------- posição pelo endereço (unidade que a rede publica sem latitude e longitude) ----------
const semAcento = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/** CEP do mapa da página da unidade (o link do Google Maps embutido). Só desse mapa: a página lista os endereços das outras unidades também. */
export function cepDoMapa(h) {
  const q = /maps\.google\.[a-z.]+\/maps\?q=([^&"'<>]+)/i.exec(String(h ?? ""))?.[1];
  if (!q) return null;
  let t; try { t = decodeURIComponent(q.replace(/\+/g, " ")); } catch { t = q; }
  const m = /\b(\d{2})\.?(\d{3})-?(\d{3})\b/.exec(t);
  return m ? `${m[1]}${m[2]}-${m[3]}` : null;
}
/** Buscas no Nominatim, da mais precisa para a menos: o CEP, a rua que o CEP indica, a rua que a rede informa e, por último, o bairro.
 *  Cada uma diz o que o resultado precisa ter para valer (`aceita`). */
export function buscasDoEndereco({ rua, cidade, uf, cep, viaCep }) {
  const cid = viaCep?.localidade || cidade, est = ufDe(viaCep?.uf || uf);
  const base = { ...(cid ? { city: cid } : {}), ...(est ? { state: est } : {}) };
  const alvo = { cidade: cid, uf: est, cep, bairro: viaCep?.bairro ? viaCep.bairro.replace(/\s*\(.*\)\s*$/, "") : null };
  const out = [];
  if (cep) out.push({ params: { postalcode: cep }, tipo: "cep", alvo });
  if (viaCep?.logradouro && cid) out.push({ params: { street: viaCep.logradouro, ...base }, tipo: "rua", alvo });
  if (rua && cid && semAcento(rua) !== semAcento(viaCep?.logradouro)) out.push({ params: { street: String(rua).replace(/,?\s*s\/n\b.*$/i, "").trim(), ...base }, tipo: "rua", alvo });
  if (alvo.bairro && cid) out.push({ params: { q: `${alvo.bairro}, ${cid}${est ? ` - ${est}` : ""}` }, tipo: "bairro", alvo });
  return out;
}
/** O resultado do Nominatim vale para a busca? CEP: o mesmo CEP no mesmo estado. Rua: na cidade pedida (evita rua de mesmo nome noutra cidade;
 *  no DF a "cidade" do Nominatim é a região administrativa, então Brasília não casa com rua de outra região). Bairro: um bairro com esse nome exato
 *  (não um lugar qualquer que tenha a palavra no nome), na cidade ou, no DF, no Distrito Federal. */
export function aceita(r, { tipo, alvo }) {
  const a = r?.address ?? {};
  const mesmo = (x, y) => !!x && !!y && semAcento(x) === semAcento(y);
  const noEstado = !alvo.uf || ufDe(a.state) === alvo.uf;
  const naCid = Object.values(a).some((v) => mesmo(v, alvo.cidade));
  if (tipo === "cep") return mesmo(String(a.postcode ?? "").replace(/\D/g, ""), String(alvo.cep ?? "").replace(/\D/g, "")) && noEstado;
  if (tipo === "rua") return naCid && noEstado;
  if (tipo === "bairro") return [a.suburb, a.neighbourhood, a.quarter, a.city_district].some((v) => mesmo(v, alvo.bairro)) && noEstado && (naCid || alvo.uf === "DF");
  return false;
}
const UA_GEO = "worldgym-dashboard/1.0 (precos de concorrentes, uso interno)";
let filaGeo = Promise.resolve();
/** Posição de um endereço pelo Nominatim (OpenStreetMap; gratuito, sem chave), um pedido por segundo como ele pede. Endereço público da academia da rede. */
export function posicaoPeloEndereco(end, { fetcher = fetch } = {}) {
  const tarefa = filaGeo.then(async () => {
    const cep = String(end.cep ?? "").replace(/\D/g, "");
    let viaCep = null;
    if (cep.length === 8) { try { viaCep = await baixar(`https://viacep.com.br/ws/${cep}/json/`, { fetcher, tentativas: 2 }); } catch { /* sem o ViaCEP, segue com o resto */ } }
    if (viaCep?.erro) viaCep = null;
    for (const busca of buscasDoEndereco({ ...end, cep: cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : null, viaCep })) {
      await espera(1100);
      let r = null;
      try { r = await baixar(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&countrycodes=br&addressdetails=1&${new URLSearchParams(busca.params)}`, { fetcher, tentativas: 2, headers: { "User-Agent": UA_GEO } }); } catch { continue; }
      const x = (Array.isArray(r) ? r : []).find((y) => posicao(y.lat, y.lon) && aceita(y, busca));
      if (x) return posicao(x.lat, x.lon);
    }
    return null;
  });
  filaGeo = tarefa.catch(() => null);
  return tarefa;
}

// ---------- leitura (rede) ----------
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function baixar(url, { json = true, fetcher = fetch, tentativas = 4, headers = {} } = {}) {
  for (let i = 0; ; i++) {
    let pausa = 2000 * (i + 1);
    try {
      const r = await fetcher(url, { headers: { "User-Agent": UA, Accept: json ? "application/json" : "text/html", ...headers }, signal: AbortSignal.timeout(30_000) });
      if (r.ok) return json ? await r.json() : await r.text();
      if (r.status === 404) return null;
      if (r.status === 429) pausa = 10_000 * (i + 1); // pediu calma: espera mais
      throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (i + 1 >= tentativas) throw new Error(`${new URL(url).host}: ${e.message}`);
      await espera(pausa);
    }
  }
}
/** Faz `fn` em cada item, `n` de cada vez (educado com o site da rede). Erros de um item viram null. */
async function emLotes(itens, n, fn) {
  const out = new Array(itens.length);
  let i = 0, falhas = 0;
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, async () => {
    while (i < itens.length) { const k = i++; try { out[k] = await fn(itens[k], k); } catch { out[k] = null; falhas++; } await espera(250); }
  }));
  // muitas falhas = o site barrou ou mudou: melhor não gravar pela metade (a leitura anterior fica valendo)
  if (falhas > itens.length * 0.2) throw new Error(`${falhas} de ${itens.length} páginas não responderam`);
  return out;
}

export const LEITORES = {
  async smartfit(o) {
    // a lista repete unidades entre páginas: cada unidade entra uma vez; para quando passa do total que a própria rede informa
    const out = new Map();
    let total = Infinity;
    for (let pagina = 1; pagina <= 300 && out.size < total; pagina++) {
      const d = await baixar(`https://www.smartfit.com.br/academias.json?page=${pagina}`, { ...o, headers: { "X-Requested-With": "XMLHttpRequest" } });
      total = Number(d?.locations_count) || total;
      for (const x of d?.locations ?? []) if (x?.permalink && !out.has(x.permalink)) out.set(x.permalink, smartfitDoItem(x));
      if (!d?.next_page || !(d.locations ?? []).length) break;
      await espera(200);
    }
    // a própria rede diz quantas tem: lista bem menor que isso = o site mudou ou barrou no meio
    if (Number.isFinite(total) && out.size < total * 0.8) throw new Error(`só ${out.size} de ${total} unidades na lista`);
    return [...out.values()];
  },
  async bluefit(o) {
    const B = "https://x5ps-wz9s-zww5.b2.xano.io";
    const estados = (await baixar(`${B}/api:lxad-sJ3/unidades/estados`, o)) ?? [];
    const cidades = (await emLotes(estados, 3, (e) => baixar(`${B}/api:lxad-sJ3/unidades/cidades?estado_id=${Number(e.id)}`, o))).flat().filter(Boolean);
    const lista = (await emLotes(cidades, 3, (c) => baixar(`${B}/api:DYXo6VdR/unidades/checkout?cidade_id=${Number(c.id)}`, o))).flat().filter((u) => u?.slug);
    const unicas = [...new Map(lista.map((u) => [u.slug, u])).values()];
    return emLotes(unicas, 3, async (u) => {
      const d = await baixar(`${B}/api:dW0iy1K_/unidade?slug=${encodeURIComponent(u.slug)}`, o);
      const ll = u.endereco?.lat_long?.data;
      return bluefitDaUnidade(d?.unidade, posicao(ll?.lat, ll?.lng));
    });
  },
  async selfit(o) {
    const d = await baixar("https://www.selfitacademias.com.br/unidades/listar?take=1000&page=1&search=&city_id=0&latitude=&longitude=", { ...o, headers: { "X-Requested-With": "XMLHttpRequest" } });
    return (d?.data ?? []).map(selfitDoItem);
  },
  async skyfit(o) {
    const [us, ps] = await Promise.all([baixar("https://api.skyfitacademia.com/api/v1/site/units", o), baixar("https://api.skyfitacademia.com/api/v1/site/plans", o)]);
    const lista = (x) => (Array.isArray(x) ? x : x?.data ?? []);
    const porFilial = new Map();
    for (const p of lista(ps)) (porFilial.get(String(p.idBranch)) ?? porFilial.set(String(p.idBranch), []).get(String(p.idBranch))).push(p);
    return lista(us).map((u) => skyfitDaUnidade(u, porFilial.get(String(u.branchId))));
  },
  async panobianco(o) {
    const us = (await baixar("https://havowcqyoaeotzzqgcfp.supabase.co/functions/v1/units-json?limit=9999", o)) ?? [];
    const comPosicao = (Array.isArray(us) ? us : us.data ?? []).filter((u) => posicao(u.lat, u.lng) && Number.isInteger(Number(u.evo_id)));
    return emLotes(comPosicao, 2, async (u) => panobiancoDaUnidade(u, await baixar(`https://checkout.panobiancoacademia.com.br/api/app/public/site/dados/${Number(u.evo_id)}`, o)));
  },
  async pratique(o) {
    const d = await baixar("https://pratiquefitness.com.br/wp-json/pratique/v1/unidades", o);
    return (Array.isArray(d) ? d : d?.data ?? []).map(pratiqueDoItem);
  },
  async evolve(o) {
    const lista = evolveUnidadesDoHtml(await baixar("https://www.academiaevolve.com.br/unidades", { ...o, json: false }));
    return emLotes(lista, 3, async ({ slug, c }) => {
      const h = await baixar(`https://www.academiaevolve.com.br/unidades/${slug}`, { ...o, json: false });
      const nome = /<title>([^<|]+)/i.exec(h ?? "")?.[1];
      const titulo1 = /\n(EVOLVE\s*-\s*[^\n]+)\n/i.exec(textoDoHtml(h))?.[1];
      return unidade(slug, titulo(String(titulo1 ?? nome ?? slug).replace(/^EVOLVE\s*-\s*/i, "")), null, null, c, evolvePlanosDoHtml(h), { url: `https://www.academiaevolve.com.br/unidades/${slug}` });
    });
  },
  corpoesaude: (o) => lerPacto("https://academiacorpoesaude.com.br/wp-json/wp/v2/_unidades?per_page=100", o),
  engenhariadocorpo: (o) => lerPacto("https://engenhariadocorpo.com.br/wp-json/wp/v2/unidade?per_page=100", o),
};
async function lerPacto(urlLista, o) {
  const lista = ((await baixar(urlLista, o)) ?? []).filter((x) => x?.link && x?.slug && !/em breve/i.test(x?.title?.rendered ?? ""));
  return emLotes(lista, 3, async (x) => {
    const html = await baixar(x.link, { ...o, json: false });
    const p = pactoDoHtml(html);
    if (!p) return null;
    const api = `https://app.pactosolucoes.com.br/api/prest/v2/vendas/${p.k}`;
    const [un, pl] = await Promise.all([baixar(`${api}/unidade/${p.un}`, o), baixar(`${api}/planos/${p.un}`, o)]);
    const u = un?.return;
    // algumas unidades vêm do Pacto sem latitude e longitude: acha pelo endereço (o CEP do mapa do site vale mais que o do Pacto, que às vezes está trocado)
    const cDoEndereco = u && !posicao(u.latitude, u.longitude) ? await posicaoPeloEndereco({ rua: u.endereco, cidade: u.cidade, uf: ufDe(u.estado), cep: cepDoMapa(html) ?? u.cep }, o) : null;
    return pactoDaUnidade(u, pl?.return, p.planos, x.slug, x.link, cDoEndereco, x.title?.rendered, planosDosCartoes(html));
  });
}

/** Lê uma rede e guarda. Leitura com menos da metade das unidades da anterior não substitui a anterior. */
export async function lerRede(id, { fetcher = fetch, agora = Date.now() } = {}) {
  const r = REDES_PRECO.find((x) => x.id === id);
  if (!r) throw new Error(`rede desconhecida: ${id}`);
  const anterior = await lerJson(caminhoRede(id));
  const em = new Date(agora).toISOString();
  let unidades = [], erro = null;
  try { unidades = (await LEITORES[id]({ fetcher })).filter(Boolean); } catch (e) { erro = String(e?.message ?? e).slice(0, 200); }
  const minimo = Math.ceil((anterior?.unidades?.length ?? 0) / 2);
  const ok = !erro && unidades.length > 0 && unidades.length >= minimo;
  if (ok) await gravarJson(caminhoRede(id), { id, rede: r.rede, site: r.site, em, unidades });
  return { id, ok, n: unidades.length, anterior: anterior?.unidades?.length ?? 0, em, ...(erro ? { erro } : !ok ? { erro: `só ${unidades.length} unidades (antes ${anterior?.unidades?.length ?? 0}): leitura anterior mantida` } : {}) };
}
export async function lerTodasAsRedes(opcoes = {}) {
  const situacao = (await lerJson(CAMINHO_SITUACAO)) ?? {};
  const resultados = [];
  for (const r of REDES_PRECO) {
    const x = await lerRede(r.id, opcoes);
    resultados.push(x);
    situacao[r.id] = { ...(situacao[r.id] ?? {}), tentativaEm: x.em, ok: x.ok, n: x.n, ...(x.ok ? { em: x.em, erro: null } : { erro: x.erro }) };
  }
  await gravarJson(CAMINHO_SITUACAO, situacao);
  return resultados;
}

// ---------- o que a tela recebe ----------
let memo = { em: 0, redes: null };
async function redesGuardadas(agora) {
  if (memo.redes && agora - memo.em < 10 * 60e3) return memo.redes;
  const redes = await Promise.all(REDES_PRECO.map(async (r) => (await lerJson(caminhoRede(r.id)).catch(() => null)) ?? { id: r.id, rede: r.rede, site: r.site, em: null, unidades: [] }));
  memo = { em: agora, redes };
  return redes;
}
/** Unidades das redes a até `raioKm` (até 40) de `c`, das mais perto para as mais longe, e a data da leitura de cada rede. */
export async function precosPerto({ c, raioKm = 15 } = {}, { agora = Date.now() } = {}) {
  const p = Array.isArray(c) ? c.map(Number) : [];
  if (p.length !== 2 || !p.every(Number.isFinite)) return { redes: [], unidades: [] };
  const raio = Math.min(40, Math.max(1, Number(raioKm) || 15));
  const redes = await redesGuardadas(agora);
  const unidades = [];
  for (const r of redes) for (const u of r.unidades ?? []) {
    const km = kmEntre(p, u.c);
    if (km <= raio) unidades.push({ ...u, rede: r.rede, km: Math.round(km * 10) / 10 });
  }
  unidades.sort((a, b) => a.km - b.km);
  return { redes: redes.map((r) => ({ id: r.id, rede: r.rede, site: r.site, em: r.em ?? null, total: r.unidades?.length ?? 0 })), unidades };
}
export const _limparMemo = () => { memo = { em: 0, redes: null }; };
