// Pedido à API dos estudos de ponto (POST /estudos) usado pelas seções que buscam na Apify.
// A conta gratuita da Apify roda no máximo 5 buscas ao mesmo tempo, e um estudo de cidade nova dispara mais que isso (pico, reclamações,
// movimento, aluguéis, lançamentos, modalidades, Hyrox). Quando a Apify recusa por isso, o servidor responde 429: aqui o pedido espera e
// tenta de novo sozinho, sem mostrar erro (visto num estudo de Feira de Santana, 29/11/2026).
import { API_BASE, authFetch } from "@/lib/auth";

export const ESPERA_FILA_MS = 20_000, TENTATIVAS_FILA = 30; // até ~10 minutos
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function postEstudosComFila<T = unknown>(corpo: object, { esperar = espera }: { esperar?: (ms: number) => Promise<unknown> } = {}): Promise<T> {
  for (let i = 0; ; i++) {
    const r = await authFetch(`${API_BASE}/estudos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429 && i < TENTATIVAS_FILA) { await esperar(ESPERA_FILA_MS); continue; }
    if (!r.ok) throw new Error(j.error ?? "Não consegui buscar agora.");
    return j as T;
  }
}
