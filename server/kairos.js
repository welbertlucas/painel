// Perguntas que o Kairós (assistente do Atlas) não soube responder: o dono lê para saber o que falta escrever na Central de ajuda.
// Guarda só o texto da pergunta (cortado), quando, o nome de quem perguntou e se ele respondeu mas não ajudou; as últimas 200. Nada sai do Atlas.
import { gravarJson, lerJson } from "./armazem.js";

export const ARQUIVO_SEM_RESPOSTA = "kairos/sem-resposta.json";
const MAXIMO = 200;

/**
 * Anota a pergunta. Texto vazio ou só espaços não entra; perguntas longas são cortadas em 300 caracteres.
 * `motivo` "nao-ajudou": o Kairós respondeu, mas a pessoa disse que não resolveu.
 */
export async function anotarSemResposta(pergunta, sessao, agora = new Date(), motivo = null) {
  const texto = String(pergunta ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!texto) return false;
  const d = (await lerJson(ARQUIVO_SEM_RESPOSTA)) ?? {};
  const itens = Array.isArray(d.itens) ? d.itens : [];
  itens.unshift({ pergunta: texto, em: agora.toISOString(), nome: String(sessao?.nome ?? "").slice(0, 80), ...(motivo === "nao-ajudou" ? { naoAjudou: true } : {}) });
  await gravarJson(ARQUIVO_SEM_RESPOSTA, { itens: itens.slice(0, MAXIMO) });
  return true;
}

export async function lerSemResposta() {
  const d = await lerJson(ARQUIVO_SEM_RESPOSTA);
  return Array.isArray(d?.itens) ? d.itens : [];
}
