import { authFetch, API_BASE, type Papel } from "@/lib/auth";

/** `resumo`: recebe o resumo diário por e-mail. `gerenciaAcessos`: Master que o dono liberou a criar e alterar acessos. */
export interface UsuarioApi { id: string; nome: string; email: string; papel: Papel; unidades: string[]; ativo: boolean; resumo: boolean; gerenciaAcessos?: boolean; geraRelatorios?: boolean; verRoyalties?: boolean; verJuridico?: boolean; verQualidade?: boolean; preencheChecklist?: boolean; verEstudos?: boolean; verObras?: boolean; verEscalas?: boolean; acessaDocumentos?: boolean; geraArtes?: boolean; criadoEm: string }
/** `evento`: o "esqueci minha senha" (pedido do link, senha redefinida). Entra com ok=false e não conta como entrada nem como senha errada. */
export interface EntradaRegistro { em: string; email: string; usuarioId: string | null; nome: string | null; ok: boolean; evento?: "redefinicao-pedida" | "senha-redefinida" }
export interface EntradaAtividade { em: string; usuarioId: string; nome: string; email: string; tela: string; evento: "tela" | "exportar"; /** Unidade do filtro (null = a rede toda) e mês (AAAA-MM); ausentes nos registros antigos. */ unidade?: string | null; mes?: string | null }
export type Resposta<T> = { ok: true; dados: T } | { ok: false; erro: string };

async function chamar<T>(url: string, init?: RequestInit): Promise<Resposta<T>> {
  try {
    const res = await authFetch(url, init);
    const corpo = (await res.json().catch(() => ({}))) as { error?: string } & T;
    if (!res.ok) return { ok: false, erro: corpo.error ?? "Não consegui concluir agora. Tente de novo." };
    return { ok: true, dados: corpo };
  } catch {
    return { ok: false, erro: "Sem conexão com o servidor." };
  }
}

const enviar = <T>(corpo: object) => chamar<T>(`${API_BASE}/usuarios`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

export const listarAcessos = () => chamar<{ usuarios: UsuarioApi[]; unidades: string[]; legado: boolean }>(`${API_BASE}/usuarios`);
export const lerRegistro = () => chamar<{ registro: EntradaRegistro[] }>(`${API_BASE}/usuarios?registro=1`);
export const lerAtividade = () => chamar<{ atividade: EntradaAtividade[] }>(`${API_BASE}/usuarios?atividade=1`);
/** Quem abriu ou trocou de tela nos últimos `janelaMin` minutos (só o dono). */
export interface PessoaOnline { id: string; nome: string; papel: Papel; unidades: string[]; haMin: number }
export const lerOnline = () => chamar<{ online: PessoaOnline[]; janelaMin: number }>(`${API_BASE}/usuarios?online=1`);
export const criarDono = (c: { nome: string; email: string; senha: string }) => enviar<{ usuario: UsuarioApi }>({ acao: "primeiro-dono", ...c });
/** Resultado do e-mail com a senha (Zoho). `enviado: false` = a senha só está na tela. */
export type EmailDeAcesso = { enviado: boolean; para: string; erro?: string };
type ComSenha = { usuario: UsuarioApi; senhaProvisoria: string; email?: EmailDeAcesso };

export const criarAcesso = (c: { nome: string; email: string; papel: Papel; unidades: string[]; resumo: boolean; gerenciaAcessos?: boolean; geraRelatorios?: boolean; verRoyalties?: boolean; verJuridico?: boolean; verQualidade?: boolean; preencheChecklist?: boolean; verEstudos?: boolean; verObras?: boolean; verEscalas?: boolean; acessaDocumentos?: boolean; geraArtes?: boolean }) => enviar<ComSenha>({ acao: "criar", ...c });
export const atualizarAcesso = (id: string, c: Partial<Pick<UsuarioApi, "nome" | "email" | "papel" | "unidades" | "ativo" | "resumo" | "gerenciaAcessos" | "geraRelatorios" | "verRoyalties" | "verJuridico" | "verQualidade" | "preencheChecklist" | "verEstudos" | "verObras" | "verEscalas" | "acessaDocumentos" | "geraArtes">>) => enviar<{ usuario: UsuarioApi }>({ acao: "atualizar", id, ...c });
export const redefinirSenha = (id: string) => enviar<ComSenha>({ acao: "redefinir", id });
