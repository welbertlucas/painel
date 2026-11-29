// Movimento da região por hora (Estudos de ponto): média do pico de shoppings, supermercados e terminais perto do ponto, e a comparação com
// o pico das concorrentes (sem React). Pedido do dono, 29/11/2026. O servidor está em server/movimentoRegiao.js.
import { NOME_DIA, type PicoAcademia, type Semana, picoDaArea, quadroDaArea, temCurva } from "@/lib/picoAcademias";

export interface LugarMovimento { id: string; tipo: "shopping" | "supermercado" | "transporte" }
export interface RespostaMovimento {
  lugares: LugarMovimento[]; porId: Record<string, PicoAcademia | null>; faltam: number;
  busca?: string; estado?: "rodando" | "pronta" | "falhou"; semSaldo?: boolean; renovaEm?: string | null;
}
export const ROTULO_TIPO_MOVIMENTO: Record<LugarMovimento["tipo"], string> = { shopping: "Shopping", supermercado: "Supermercado", transporte: "Terminal / estação" };

/** Quadro da região (média dos lugares com curva) e a hora mais cheia. */
export function quadroDoMovimento(r: Pick<RespostaMovimento, "lugares" | "porId">) {
  const lista = r.lugares.map((l) => r.porId[l.id]);
  const { media, n } = quadroDaArea(lista);
  return { media, n, semDados: lista.filter((p) => p && !temCurva(p)).length, semBusca: lista.filter((p) => !p).length, pico: picoDaArea(media) };
}

/** Frase da região, com a comparação com o pico das concorrentes quando ele existe. */
export function leituraDoMovimento(r: Pick<RespostaMovimento, "lugares" | "porId">, concorrentes: Semana | null) {
  const q = quadroDoMovimento(r);
  if (!r.lugares.length) return "O Google não encontrou shopping, supermercado nem terminal na área do ponto.";
  if (!q.n) return `Nenhum dos ${r.lugares.length} lugares de movimento perto do ponto tem horário de pico no Google${q.semBusca ? " (ou ainda não foram consultados)" : ""}.`;
  const t: string[] = [];
  t.push(`Pelo horário de pico do Google de ${q.n} ${q.n === 1 ? "lugar" : "lugares"} de movimento perto do ponto (shoppings, supermercados e terminais), a região tem mais gente ${q.pico.util ? `em dia útil às ${q.pico.util.hora}h (${NOME_DIA[q.pico.util.dia]})` : ""}${q.pico.sabado != null ? `${q.pico.util ? " e" : ""} no sábado às ${q.pico.sabado}h` : ""}.`);
  if (concorrentes) {
    const pc = picoDaArea(concorrentes);
    if (pc.util && q.pico.util) {
      const dif = pc.util.hora - q.pico.util.hora;
      t.push(dif === 0 ? `As academias concorrentes lotam no mesmo horário (${pc.util.hora}h).`
        : `As academias concorrentes lotam às ${pc.util.hora}h, ${Math.abs(dif)} ${Math.abs(dif) === 1 ? "hora" : "horas"} ${dif > 0 ? "depois" : "antes"} do pico da região.`);
    }
  }
  return t.join(" ");
}
export const NOTA_MOVIMENTO = "Horário de pico do Google Maps (100 = a hora mais cheia de cada lugar na semana): movimento relativo, não número de pessoas. Lugares: os 2 shoppings, 2 supermercados e 2 terminais ou estações mais relevantes no Google perto do ponto. Shopping e supermercado lotam em horário de compra, que não é o de treino: serve de complemento ao pico das concorrentes. Fonte: Google Maps, lido pela Apify.";

/** Movimento de um lugar numa hora: média de seg a sex (dia útil) ou o sábado, de 0 a 100 do pico dele. null sem curva. */
export function movimentoNaHora(p: PicoAcademia | null | undefined, dia: "util" | "sabado", hora: number): number | null {
  if (!temCurva(p)) return null;
  const dias = dia === "util" ? [1, 2, 3, 4, 5] : [6];
  return Math.round(dias.reduce((a, d) => a + (p.dias[d][hora] ?? 0), 0) / dias.length);
}
/** Cor do pino de cada tipo de lugar na camada do mapa. */
export const COR_TIPO_MOVIMENTO: Record<LugarMovimento["tipo"], string> = { shopping: "#7c3aed", supermercado: "#0d9488", transporte: "#d97706" };
