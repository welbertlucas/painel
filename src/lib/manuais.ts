import { API_BASE, authFetch } from "@/lib/auth";

export interface Manual { id: string; nome: string; aba: "funcionamento" | "marca"; tamanho: number; partes: number; tipo: string; enviadoPor: string; enviadoEm: string }
export interface DadosManuais { arquivos: Manual[]; limites: { parte: number; arquivo: number; total: number; arquivos: number }; podeEnviar: boolean }

async function erroDe(res: Response, padrao: string) {
  return new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? padrao);
}

export async function carregarManuais(): Promise<DadosManuais> {
  const res = await authFetch(`${API_BASE}/manuais`);
  if (!res.ok) throw await erroDe(res, "Não consegui carregar os manuais agora.");
  return res.json();
}

/** Baixa as partes em ordem e junta num arquivo só. */
export async function baixarManual(m: Manual, aoAndar?: (feitas: number, total: number) => void): Promise<Blob> {
  const partes: ArrayBuffer[] = [];
  for (let p = 0; p < m.partes; p += 1) {
    const res = await authFetch(`${API_BASE}/manuais?arquivo=${encodeURIComponent(m.id)}&parte=${p}`);
    if (!res.ok) throw await erroDe(res, "Não consegui baixar o arquivo agora.");
    partes.push(await res.arrayBuffer());
    aoAndar?.(p + 1, m.partes);
  }
  return new Blob(partes, { type: m.tipo });
}

/** Só o dono. Envia em partes (o servidor aceita até 4,5 MB por pedido); `limite` é o tamanho de cada parte. */
export async function enviarManual(arquivo: File, aba: Manual["aba"], limite: number, aoAndar?: (feitas: number, total: number) => void) {
  const id = crypto.randomUUID();
  const partes = Math.max(1, Math.ceil(arquivo.size / limite));
  for (let p = 0; p < partes; p += 1) {
    const dados = encodeURIComponent(JSON.stringify({ id, parte: p, partes, nome: arquivo.name, aba }));
    const res = await authFetch(`${API_BASE}/manuais`, { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Atlas-Manual": dados }, body: arquivo.slice(p * limite, (p + 1) * limite) });
    if (!res.ok) throw await erroDe(res, `Não consegui enviar "${arquivo.name}".`);
    aoAndar?.(p + 1, partes);
  }
}

export async function apagarManual(id: string) {
  const res = await authFetch(`${API_BASE}/manuais`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "apagar", id }) });
  if (!res.ok) throw await erroDe(res, "Não consegui apagar agora.");
}

export const tamanhoLegivel = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const EXTENSOES_MANUAIS = ".pdf,.jpg,.jpeg,.png,.zip,.docx,.pptx";
