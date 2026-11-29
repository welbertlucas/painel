// Horários de pico das academias concorrentes (Estudos de ponto): tipos e contas da tela (sem React).
// A curva vem do "Popular times" do Google Maps (lido pela Apify): para cada academia, 0 a 100 por hora, relativo ao pico DELA na semana.
// Não é número de pessoas e não compara o tamanho de uma academia com outra.

/** 7 dias (domingo = 0 ... sábado = 6) × 24 horas. */
export type Semana = number[][];
/** O que a tela tem de cada academia: a curva, ou "sem dados" quando o Google não tem horário de pico para ela. */
export type PicoAcademia = ({ dias: Semana } | { semDados: true }) & { /** Nome no Google (guardado desde 29/11/2026). */ nome?: string; /** Posição no mapa (guardada desde 29/11/2026). */ c?: [number, number] };

export const NOME_DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** Ordem do quadro: segunda a domingo. */
export const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
/** Horas do quadro (academia quase não tem movimento de madrugada). */
export const HORAS_QUADRO = Array.from({ length: 19 }, (_, i) => i + 5); // 5h a 23h
/** Hora "cheia": 90% ou mais do pico da própria academia. */
export const CHEIO = 90;
/** Manhã forte: em algum dia útil, alguma hora das 6h às 11h com 70% ou mais do pico. */
export const MANHA_FORTE = 70;

export const temCurva = (p: PicoAcademia | null | undefined): p is { dias: Semana } => !!p && "dias" in p;

/** "seg, ter e qua"; dias seguidos de seg a sex viram faixa ("seg a qui"). */
export function textoDias(dias: number[]): string {
  const o = ORDEM_DIAS.filter((d) => dias.includes(d));
  if (!o.length) return "";
  const pos = o.map((d) => ORDEM_DIAS.indexOf(d));
  const seguidos = pos.every((p, i) => i === 0 || p === pos[i - 1] + 1);
  if (seguidos && o.length >= 3) return `${NOME_DIA[o[0]]} a ${NOME_DIA[o[o.length - 1]]}`;
  return o.length === 1 ? NOME_DIA[o[0]] : `${o.slice(0, -1).map((d) => NOME_DIA[d]).join(", ")} e ${NOME_DIA[o[o.length - 1]]}`;
}
const textoHoras = (hs: number[]) => (hs.length === 1 || hs[0] === hs[hs.length - 1] ? `${hs[0]}h` : `${hs[0]}h–${hs[hs.length - 1]}h`);

/** Linha curta de uma academia: quando lota (horas com 90%+ do pico dela) e se tem manhã forte. */
export function linhaPico(p: PicoAcademia | null | undefined): string | null {
  if (!p) return null;
  if (!temCurva(p)) return "sem horário de pico no Google";
  const max = Math.max(...p.dias.flat());
  if (!(max > 0)) return "sem horário de pico no Google";
  const lim = (CHEIO / 100) * max;
  const diasCheios = p.dias.map((h, d) => (h.some((v) => v >= lim) ? d : -1)).filter((d) => d >= 0);
  const horas = [...new Set(p.dias.flatMap((h) => h.map((v, hr) => (v >= lim ? hr : -1)).filter((hr) => hr >= 0)))].sort((a, b) => a - b);
  const manha = [1, 2, 3, 4, 5].some((d) => p.dias[d].slice(6, 12).some((v) => v >= (MANHA_FORTE / 100) * max));
  return `lota ${textoDias(diasCheios)} às ${textoHoras(horas)}${manha ? " · manhã forte" : ""}`;
}

/** Quadro da área: média das curvas (cada uma já relativa ao próprio pico), por dia e hora. Só as academias com curva entram. */
export function quadroDaArea(picos: (PicoAcademia | null | undefined)[]): { media: Semana; n: number } {
  const com = picos.filter(temCurva);
  const media = Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => (com.length ? Math.round(com.reduce((a, p) => a + p.dias[d][h], 0) / com.length) : 0)));
  return { media, n: com.length };
}

/** Hora mais cheia da área num dia útil e no sábado (para o texto do quadro). */
export function picoDaArea(media: Semana): { util: { dia: number; hora: number } | null; sabado: number | null } {
  let util: { dia: number; hora: number; v: number } | null = null;
  for (const d of [1, 2, 3, 4, 5]) media[d].forEach((v, h) => { if (v > 0 && (!util || v > util.v)) util = { dia: d, hora: h, v }; });
  const sab = media[6].reduce((m, v, h) => (v > (m.v ?? 0) ? { h, v } : m), { h: -1, v: 0 } as { h: number; v: number });
  const u = util as { dia: number; hora: number; v: number } | null;
  return { util: u ? { dia: u.dia, hora: u.hora } : null, sabado: sab.h >= 0 ? sab.h : null };
}
