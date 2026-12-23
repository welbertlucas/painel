// Kairós com IA: perguntas sobre os números do painel, respondidas pelo Claude (Anthropic) usando as mesmas consultas de totais do MCP
// (server/mcp.js). Autorizado pelo dono: saem do Atlas o texto da pergunta e os totais que a pessoa já pode ver. Nenhum nome de aluno,
// de colaborador ou de quem pergunta vai nas consultas. Chave ANTHROPIC_API_KEY só na Vercel; sem ela, o Kairós segue só com a ajuda.
//
// Três travas:
//   1. Quem vê só algumas unidades recebe as outras como "Unidade 07" (como nas telas) e não consulta outra unidade pelo nome.
//   2. A IA recebe os números já escritos como aparecem na tela e não calcula: resposta com número que não veio das consultas é descartada.
//   3. Limite de perguntas por pessoa e por dia, e um teto para a rede toda (a cobrança é por uso).
import Anthropic from "@anthropic-ai/sdk";
import { gravarJson, lerJson } from "./armazem.js";
import { ErroFerramenta, FERRAMENTAS, INDICADORES, rodarFerramenta } from "./mcp.js";
import { propria, rotulo, veTudo } from "./visibilidade.js";
import { UNIT_NAMES } from "./units.js";

export const MODELO = "claude-haiku-5-5";
export const LIMITE_POR_PESSOA = 30;
export const LIMITE_DA_REDE = 500;
const MAXIMO_DE_RODADAS = 5;
/** Prazo para a resposta inteira; passou disso, o Kairós responde com a ajuda (a rota tem 60 s). */
export const PRAZO_MS = 40_000;
/** Marca que a IA devolve quando a pergunta é sobre como usar o Atlas: a tela responde com a Central de ajuda. */
const MARCA_AJUDA = "AJUDA";

export const iaLigada = () => Boolean(process.env.ANTHROPIC_API_KEY);

// O cadastro das unidades fica de fora (tem aluguel e outros dados que nem toda tela mostra).
const NOMES_FERRAMENTAS = ["listar_meses", "listar_indicadores", "visao_geral_rede", "indicadores_unidades", "ranking_unidades", "evolucao_unidade"];
const ferramentas = () => FERRAMENTAS.filter((f) => NOMES_FERRAMENTAS.includes(f.name)).map((f) => ({ name: f.name, description: f.description, input_schema: f.inputSchema }));

// ---- números como na tela ----------------------------------------------------------------------------------------------------

const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const tipoDoIndicador = (k) => {
  if (k === "nps") return "numero";
  const d = INDICADORES[k] ?? "";
  return /\(R\$|R\$\)/.test(d) ? "reais" : /\(%/.test(d) ? "percentual" : "numero";
};
function escrever(valor, tipo) {
  if (tipo === "reais") return reais.format(valor).replace(/\u00a0/g, " ");
  return tipo === "percentual" ? `${numero.format(valor)}%` : numero.format(valor);
}

/** Troca todo número do resultado de uma consulta pelo texto como aparece na tela (R$, %, milhar). `indicador`: o do ranking. */
export function comoNaTela(dado, chave = "", indicador = null) {
  if (Array.isArray(dado)) return dado.map((x) => comoNaTela(x, chave, indicador));
  if (dado && typeof dado === "object") {
    const ind = typeof dado.indicador === "string" ? dado.indicador : indicador;
    return Object.fromEntries(Object.entries(dado).map(([k, v]) => {
      // variação contra o mês anterior: { diferenca, percentual } ou { pontos }
      if (k === "variacao" && v) {
        return [k, Object.fromEntries(Object.entries(v).map(([campo, d]) => [campo, "pontos" in d
          ? { pontos: `${numero.format(d.pontos)} p.p.` }
          : { diferenca: escrever(d.diferenca, tipoDoIndicador(campo)), percentual: d.percentual === null ? null : escrever(d.percentual, "percentual") }]))];
      }
      return [k, comoNaTela(v, k, ind)];
    }));
  }
  if (typeof dado !== "number") return dado;
  return escrever(dado, tipoDoIndicador(chave === "valor" || chave === "mediaDasUnidades" ? indicador : chave));
}

const NUMERO_NO_TEXTO = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g;
const valorDe = (s) => Number(s.replace(/\./g, "").replace(",", "."));
const numerosDe = (texto) => (texto.match(NUMERO_NO_TEXTO) ?? []).map(valorDe);

/**
 * Todo número da resposta tem de ter vindo das consultas. Passam sem conferir os inteiros que são data ou contagem de itens
 * (dia, mês, "12 meses", ano), desde que não sejam dinheiro nem percentual.
 */
export function numerosConferem(resposta, resultados) {
  const vistos = new Set(numerosDe(resultados.join(" ")));
  const re = new RegExp(NUMERO_NO_TEXTO);
  for (const m of resposta.matchAll(re)) {
    const v = valorDe(m[0]);
    if (vistos.has(v)) continue;
    const antes = resposta.slice(Math.max(0, m.index - 4), m.index);
    const depois = resposta.slice(m.index + m[0].length, m.index + m[0].length + 12);
    const solto = !/R\$\s*-?$/.test(antes) && !/^\s*(%|p\.p|mil|milh)/i.test(depois);
    if (solto && Number.isInteger(v) && (v <= 31 || (v >= 2020 && v <= 2035))) continue;
    return false;
  }
  return true;
}

// ---- o que cada pessoa pode ver ----------------------------------------------------------------------------------------------

const NOMES = Object.values(UNIT_NAMES);

/**
 * Roda uma consulta com o alcance da pessoa. Quem vê só algumas unidades: total da rede normal; nas listas as outras viram
 * "Unidade 07" (ordenadas pelo rótulo, para a ordem alfabética não revelar quem é); pedir outra pelo nome é recusado.
 */
export async function consultar(nome, args, sessao, fontes) {
  if (!NOMES_FERRAMENTAS.includes(nome)) throw new ErroFerramenta("Consulta não disponível.");
  if (veTudo(sessao)) return rodarFerramenta(nome, args, fontes);
  const recusa = "Esta pessoa não pode consultar outra unidade pelo nome. Só as dela e o total da rede.";
  const pedidas = [...(Array.isArray(args?.unidades) ? args.unidades : []), ...(typeof args?.unidade === "string" ? [args.unidade] : [])];
  if (pedidas.some((u) => u !== "REDE" && !propria(sessao, u))) throw new ErroFerramenta(recusa);
  const r = await rodarFerramenta(nome, args, fontes);
  const esconder = (l) => (NOMES.includes(l.unidade) && !propria(sessao, l.unidade) ? { ...l, unidade: rotulo(l.unidade) } : l);
  if (r.unidades && Array.isArray(r.unidades)) return { ...r, unidades: r.unidades.map(esconder).sort((a, b) => a.unidade.localeCompare(b.unidade, "pt-BR")) };
  if (r.ranking) return { ...r, ranking: r.ranking.map(esconder) };
  return r;
}

// ---- limite de uso -----------------------------------------------------------------------------------------------------------

export const arquivoDeUso = (dia) => `kairos/uso-${dia}.json`;
export async function contarPergunta(sessao, dia) {
  const uso = (await lerJson(arquivoDeUso(dia))) ?? {};
  const id = String(sessao.id ?? "?");
  const total = Object.values(uso).reduce((s, n) => s + n, 0);
  if ((uso[id] ?? 0) >= LIMITE_POR_PESSOA || total >= LIMITE_DA_REDE) return false;
  await gravarJson(arquivoDeUso(dia), { ...uso, [id]: (uso[id] ?? 0) + 1 });
  return true;
}

// ---- mês em andamento ---------------------------------------------------------------------------------------------------------

export const AVISO_PARCIAL = "Atenção: a comparação é com o mês anterior inteiro, e este mês ainda está em andamento.";

/** A resposta citou alguma variação de um mês que ainda não acabou? Então a comparação parece uma queda maior do que é. */
function citaVariacaoParcial(resposta, variacoes) {
  const citados = new Set(numerosDe(resposta));
  return variacoes.some((v) => numerosDe(v).some((n) => citados.has(n)));
}

// ---- conversa ----------------------------------------------------------------------------------------------------------------

const instrucoes = (sessao, hoje) => `Você é o Kairós, assistente do Atlas, o painel da rede de academias World Gym. Responda em português do Brasil, simples e curto (até 5 frases ou uma lista curta), em texto puro, sem markdown.

Hoje é ${hoje}. ${veTudo(sessao) ? "A pessoa vê todas as unidades." : `A pessoa só vê pelo nome as unidades: ${(sessao.unidades ?? []).join(", ") || "nenhuma"}. As outras aparecem como "Unidade NN" e não podem ser identificadas. Se não disser a unidade, pergunte sobre as dela.`}

Regras dos números:
- Todo número vem das ferramentas. Copie exatamente como veio, sem arredondar, abreviar, somar, dividir nem calcular nada. Se a conta pedida não vier pronta, diga que não tem esse número.
- Diga sempre de que mês é o número. Se o mês está em andamento, diga que é parcial.
- Se não houver o dado, diga que não tem. Nunca estime.

Se a pergunta for sobre como usar o Atlas, onde fica uma tela, senha, ou o que um indicador significa (e não sobre um valor), responda só com a palavra ${MARCA_AJUDA}, sem usar ferramentas. Recuse com uma frase o que não for sobre a rede ou o Atlas.`;

/** Perguntas e respostas anteriores (no máximo 2 pares), para a pessoa poder dizer "e no Gama?". */
function anteriores(historico) {
  if (!Array.isArray(historico)) return [];
  return historico.slice(-2).flatMap((h) => {
    const p = String(h?.pergunta ?? "").slice(0, 300).trim();
    const r = String(h?.resposta ?? "").slice(0, 1200).trim();
    return p && r ? [{ role: "user", content: p }, { role: "assistant", content: r }] : [];
  });
}

/**
 * Responde uma pergunta. Devolve { texto, meses } | { ajuda: true } (a tela usa a Central de ajuda) | { limite: true } |
 * { semChave: true } | { falhou: true }. `cliente` e `fontes` são trocados nos testes.
 */
export async function perguntar({ pergunta, historico, sessao, hoje, fontes, cliente }) {
  const texto = String(pergunta ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (!texto) return { ajuda: true };
  if (!cliente && !iaLigada()) return { semChave: true };
  if (!(await contarPergunta(sessao, hoje))) return { limite: true };
  const api = cliente ?? new Anthropic();
  const mensagens = [...anteriores(historico), { role: "user", content: texto }];
  const resultados = [];
  const meses = new Map();
  const variacoesParciais = [];
  const inicio = Date.now();
  for (let rodada = 0; rodada < MAXIMO_DE_RODADAS; rodada++) {
    const resta = PRAZO_MS - (Date.now() - inicio);
    if (resta <= 1000) return { falhou: true };
    const r = await api.messages.create({
      model: MODELO,
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: instrucoes(sessao, hoje),
      tools: ferramentas(),
      messages: mensagens,
    }, { timeout: resta, maxRetries: 0 });
    if (r.stop_reason === "tool_use") {
      mensagens.push({ role: "assistant", content: r.content });
      const respostas = [];
      for (const bloco of r.content.filter((b) => b.type === "tool_use")) {
        try {
          const dado = await consultar(bloco.name, bloco.input, sessao, fontes);
          if (dado.mes) meses.set(dado.mes, Boolean(dado.emAndamento));
          for (const l of dado.serie ?? []) meses.set(l.mes, l.mes === hoje.slice(0, 7));
          const naTela = comoNaTela(dado);
          if (dado.emAndamento && naTela.variacao) variacoesParciais.push(...Object.values(naTela.variacao).flatMap((v) => Object.values(v).filter(Boolean)));
          const saida = JSON.stringify(naTela);
          resultados.push(saida);
          respostas.push({ type: "tool_result", tool_use_id: bloco.id, content: saida });
        } catch (e) {
          if (!(e instanceof ErroFerramenta)) throw e;
          respostas.push({ type: "tool_result", tool_use_id: bloco.id, content: e.message, is_error: true });
        }
      }
      mensagens.push({ role: "user", content: respostas });
      continue;
    }
    if (r.stop_reason !== "end_turn") return { falhou: true };
    const resposta = r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!resposta || resposta.startsWith(MARCA_AJUDA)) return { ajuda: true };
    // sem consulta nenhuma, só passa resposta sem número (recusa ou pergunta de volta)
    if (!numerosConferem(resposta, resultados)) return { falhou: true };
    const comAviso = citaVariacaoParcial(resposta, variacoesParciais) ? `${resposta}\n\n${AVISO_PARCIAL}` : resposta;
    return { texto: comAviso, consultou: resultados.length > 0, meses: [...meses].sort().map(([mes, emAndamento]) => ({ mes, emAndamento })) };
  }
  return { falhou: true };
}
