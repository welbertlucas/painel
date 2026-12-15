import { API_BASE, authFetch } from "@/lib/auth";

export interface Manual { id: string; nome: string; aba: "funcionamento" | "marca" | "unidades"; secao?: string; descricao?: string; tamanho: number; partes: number; tipo: string; enviadoPor: string; enviadoEm: string }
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

/** Seções de cada aba, na ordem em que aparecem. Mesmos ids de server/manuais.js; arquivo sem seção fica em "Outros". */
export type AbaLista = "funcionamento" | "marca";
export const SECOES: Record<Manual["aba"], { id: string; rotulo: string }[]> = {
  funcionamento: [{ id: "equipe", rotulo: "Equipe e regras" }, { id: "atendimento", rotulo: "Atendimento" }],
  marca: [{ id: "identidade", rotulo: "Identidade da marca" }, { id: "logos", rotulo: "Logos e mascote" }, { id: "placas", rotulo: "Placas e adesivos" }, { id: "redes", rotulo: "Redes sociais" }],
  unidades: [],
};
export const MAX_DESCRICAO = 200;

/** Arquivos da aba agrupados nas seções (as vazias somem; quem não tem seção vai para "Outros", no fim). */
export function agruparPorSecao(arquivos: Manual[], aba: Manual["aba"]): { id: string; rotulo: string; arquivos: Manual[] }[] {
  const conhecidas = SECOES[aba];
  const grupos = conhecidas.map((s) => ({ ...s, arquivos: arquivos.filter((m) => m.secao === s.id) }));
  const outros = arquivos.filter((m) => !conhecidas.some((s) => s.id === m.secao));
  return [...grupos, { id: "outros", rotulo: "Outros", arquivos: outros }].filter((g) => g.arquivos.length > 0);
}

export async function editarManual(id: string, secao: string, descricao: string) {
  const res = await authFetch(`${API_BASE}/manuais`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "editar", id, secao, descricao }) });
  if (!res.ok) throw await erroDe(res, "Não consegui salvar agora.");
}

export type Forma = "empilhada" | "horizontal";
export type Cor = "preta" | "branca";
export interface LogoDaUnidade { manual: Manual; forma: Forma; cor: Cor }
export interface UnidadeLogos { unidade: string; logos: LogoDaUnidade[] }

/** "Ceilândia - empilhada - preta.png" -> unidade, forma e cor. Nome fora desse padrão devolve null. */
export function lerNomeDeLogo(nome: string): { unidade: string; forma: Forma; cor: Cor } | null {
  const m = /^(.+?) - (empilhada|horizontal) - (preta|branca)\.png$/i.exec(nome.trim());
  return m ? { unidade: m[1].trim(), forma: m[2].toLowerCase() as Forma, cor: m[3].toLowerCase() as Cor } : null;
}

/** Logos (aba "unidades") agrupadas por unidade, em ordem alfabética; a empilhada vem antes da horizontal, a preta antes da branca. */
export function logosPorUnidade(arquivos: Manual[]): UnidadeLogos[] {
  const mapa = new Map<string, LogoDaUnidade[]>();
  for (const manual of arquivos) {
    if (manual.aba !== "unidades") continue;
    const l = lerNomeDeLogo(manual.nome);
    if (!l) continue;
    mapa.set(l.unidade, [...(mapa.get(l.unidade) ?? []), { manual, forma: l.forma, cor: l.cor }]);
  }
  const peso = (x: LogoDaUnidade) => (x.forma === "empilhada" ? 0 : 2) + (x.cor === "preta" ? 0 : 1);
  return [...mapa.entries()]
    .map(([unidade, logos]) => ({ unidade, logos: logos.sort((a, b) => peso(a) - peso(b)) }))
    .sort((a, b) => a.unidade.localeCompare(b.unidade, "pt-BR"));
}

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const SUFIXO_UF = /\s+(?:ac|al|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to)$/;

/** O nome da unidade no cadastro do usuário ("Águas Lindas-GO") e o do arquivo da logo ("Águas Lindas") nem sempre
 *  trazem o mesmo sufixo de estado. Ignora acento, caixa e pontuação; o sufixo só é descartado de um lado quando o
 *  outro não tem nenhum (assim "Planaltina-GO" nunca pega a logo de "Planaltina-DF"). */
export function mesmaUnidade(a: string, b: string): boolean {
  const x = normalizar(a), y = normalizar(b);
  if (x === y) return true;
  const sx = SUFIXO_UF.test(x), sy = SUFIXO_UF.test(y);
  if (sx === sy) return false;
  return (sx ? x.replace(SUFIXO_UF, "") : x) === (sy ? y.replace(SUFIXO_UF, "") : y);
}

/** A logo que aparece na miniatura: empilhada preta; sem ela, a primeira que existir. */
export const logoDeCapa = (u: UnidadeLogos): LogoDaUnidade => u.logos[0];

export async function apagarManual(id: string) {
  const res = await authFetch(`${API_BASE}/manuais`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "apagar", id }) });
  if (!res.ok) throw await erroDe(res, "Não consegui apagar agora.");
}

export const tamanhoLegivel = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export const EXTENSOES_MANUAIS = ".pdf,.jpg,.jpeg,.png,.zip,.docx,.pptx";
