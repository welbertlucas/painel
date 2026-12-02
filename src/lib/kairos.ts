// Kairós, o assistente do Atlas: responde dúvidas de uso com os textos da Central de ajuda.
// Tudo roda no navegador, sem IA de fora (decisão do dono, 02/12/2026: sem custo por enquanto). Cada parágrafo de artigo é uma
// resposta possível; a pergunta e os textos passam pela mesma limpeza (sem acento, sem palavras vazias, plural e sinônimos) e ganha o
// parágrafo que cobre mais das palavras importantes (as raras valem mais). A lista de artigos já vem cortada pelo que a pessoa vê.
import type { ArtigoAjuda } from "@/data/ajuda";
import { SUBMENUS } from "@/components/nav";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Palavras que não ajudam a achar o assunto (perguntas, artigos, verbos de procurar). */
const VAZIAS = new Set(
  ("a o as os um uma uns umas de da do das dos dum duma em no na nos nas num numa por pelo pela pelos pelas para pra pro com sem " +
    "e ou que se nao sim ja mais menos muito muita muitos muitas bem so tambem ainda entao porque pq por que qual quais quando quanto " +
    "quantos quantas como onde aonde cade eu voce vc me minha meu minhas meus seu sua seus suas ele ela eles elas isso isto esse essa " +
    "este esta aquele aquela aqui ali la ao aos à às e é sao ser estar esta estao foi era tem ter tenho tinha ha haver vai vou pode " +
    "posso podemos consigo consegue conseguir encontro encontrar encontra acho achar acha vejo ver ve veja olhar olho fica ficam mostra " +
    "mostrar aparece aparecer aparecem saber sei sabe quero queria gostaria preciso precisa favor ola oi bom dia tarde noite obrigado " +
    "obrigada atlas tela telas parte lugar item coisa tal algum alguma alguns algumas todo toda todos todas cada dentro sobre ate sistema " +
    "funciona funcionar significa significado serve servir dizer quer explica explicar entrou entrar teve tive").split(" "),
);

/** Sinônimos: variações que viram uma palavra só (já sem acento e no singular). Expressões de duas palavras vêm antes. */
const EXPRESSOES: [RegExp, string][] = [
  [/\bday ?use\b/g, "diaria"],
  [/\bnao bate(m)?\b/g, "diferente"],
  [/\bdiferente(s)? do\b/g, "diferente"],
  [/\bticket medio\b/g, "ticket"],
  [/\bcontrato social\b/g, "documento"],
];
const SINONIMOS: Record<string, string> = {
  avulsa: "diaria", avulso: "diaria",
  diferenca: "diferente", divergencia: "diferente", diverge: "diferente", divergente: "diferente", diferem: "diferente", bate: "diferente", errado: "diferente",
  receita: "faturamento", faturou: "faturamento", faturado: "faturamento", faturar: "faturamento",
  vendido: "venda", vender: "venda", vendeu: "venda",
  inadimplente: "inadimplencia", calote: "inadimplencia", devedor: "inadimplencia", atrasado: "inadimplencia", atraso: "inadimplencia",
  cliente: "aluno", membro: "aluno", matriculado: "aluno",
  cancelado: "cancelamento", cancelar: "cancelamento", cancelou: "cancelamento", cancelaram: "cancelamento", evasao: "churn",
  envio: "enviar", envia: "enviar", mandar: "enviar", mando: "enviar", manda: "enviar", subir: "enviar", anexar: "enviar", compartilhar: "enviar",
  objetivo: "meta", premiacao: "meta",
  icv: "conversao", converter: "conversao", converteu: "conversao",
  renovar: "renovacao", renovou: "renovacao", renovado: "renovacao",
  frequencia: "catraca", checkin: "catraca", entrada: "catraca",
  arquivo: "documento",
  report: "relatorio",
  password: "senha",
  unidades: "unidade", academia: "unidade", filial: "unidade",
};

/** Plural e terminações comuns, para "vendas" achar "venda" e "renovações" achar "renovação". */
function raiz(p: string): string {
  if (p.length <= 3) return p;
  if (p.endsWith("coes")) return p.slice(0, -4) + "cao";
  if (p.endsWith("oes")) return p.slice(0, -3) + "ao";
  if (p.endsWith("aes")) return p.slice(0, -3) + "ao";
  if (p.endsWith("ais")) return p.slice(0, -3) + "al";
  if (p.endsWith("eis")) return p.slice(0, -3) + "el";
  if (p.endsWith("res") || p.endsWith("zes")) return p.slice(0, -2);
  if (p.endsWith("s") && !p.endsWith("ss")) return p.slice(0, -1);
  return p;
}

/** Texto -> palavras que contam (sem acento, sem vazias, no singular, com sinônimos). */
export function palavras(texto: string): string[] {
  let t = semAcento(texto);
  for (const [re, troca] of EXPRESSOES) t = t.replace(re, troca);
  const out: string[] = [];
  for (const bruta of t.split(/[^a-z0-9]+/)) {
    if (!bruta || VAZIAS.has(bruta) || /^\d{1,2}$/.test(bruta)) continue;
    const r = raiz(bruta);
    if (VAZIAS.has(r)) continue;
    out.push(SINONIMOS[bruta] ?? SINONIMOS[r] ?? r);
  }
  return out;
}

/** Um parágrafo de artigo, pronto para ser comparado com a pergunta. */
interface Trecho { artigo: ArtigoAjuda; texto: string; tela?: string; doTexto: Set<string>; doTitulo: Set<string>; doRotulo: Set<string> }

/** O rótulo de um parágrafo ("Receitas complementares: diárias, ...") leva à aba certa da tela do artigo. */
function telaDoTrecho(artigo: ArtigoAjuda, texto: string): string | undefined {
  if (!artigo.tela) return undefined;
  const menu = artigo.tela.split("/")[0];
  const rotulo = texto.includes(":") ? semAcento(texto.slice(0, texto.indexOf(":"))).trim() : "";
  const aba = rotulo && rotulo.length <= 40 ? SUBMENUS[menu]?.find((a) => semAcento(a.rotulo) === rotulo) : undefined;
  return aba ? `${menu}/${aba.id}` : artigo.tela;
}

export function prepararTrechos(artigos: ArtigoAjuda[]): Trecho[] {
  return artigos.flatMap((artigo) => {
    const doTitulo = new Set(palavras(`${artigo.titulo} ${artigo.resumo}`));
    return artigo.paragrafos.map((texto) => {
      // rótulo curto no começo do parágrafo ("Faturamento: ...", "Contratos vendidos: ..."); frase longa antes de ":" não é rótulo
      const rotulo = texto.includes(":") && texto.indexOf(":") <= 30 ? texto.slice(0, texto.indexOf(":")) : "";
      return { artigo, texto, tela: telaDoTrecho(artigo, texto), doTexto: new Set(palavras(texto)), doTitulo, doRotulo: new Set(palavras(rotulo)) };
    });
  });
}

/** Artigo de dúvida frequente (título em forma de pergunta) é a resposta pensada para aquela pergunta: o título pesa mais. */
const pesoTitulo = (a: ArtigoAjuda) => (a.titulo.trim().endsWith("?") ? 2.5 : 1.5);

export interface RespostaKairos {
  /** Parágrafo que responde, com o artigo de onde veio e a tela para abrir. */
  principal: { artigo: ArtigoAjuda; texto: string; tela?: string } | null;
  /** Outros artigos que podem ajudar (no máximo 2, sem repetir o da resposta). */
  outros: ArtigoAjuda[];
  /** Pergunta sem nenhuma palavra que dê para procurar (ex.: "oi"). */
  vazia: boolean;
}

/**
 * Procura a resposta. Cada palavra da pergunta vale mais quanto mais rara nos textos; o parágrafo ganha pela palavra no texto, mais
 * um pouco se ela está no título do artigo ou no rótulo do parágrafo. Só responde se as palavras achadas somarem pelo menos metade
 * do peso da pergunta (para não responder qualquer coisa).
 */
export function responder(trechos: Trecho[], pergunta: string): RespostaKairos {
  const termos = [...new Set(palavras(pergunta))];
  if (!termos.length || !trechos.length) return { principal: null, outros: [], vazia: termos.length === 0 };
  // "onde vejo/encontro/fica...": quem pergunta quer a tela; o parágrafo que leva a uma tela ganha um pouco no desempate
  const querLugar = /\b(onde|aonde|cade|encontr\w*|ach\w*|localiz\w*|fica\w*)\b/.test(semAcento(pergunta));
  const n = trechos.length;
  const peso = Object.fromEntries(termos.map((t) => {
    const df = trechos.filter((x) => x.doTexto.has(t) || x.doTitulo.has(t)).length;
    return [t, df ? Math.log(1 + n / df) : 0];
  }));
  const total = termos.reduce((s, t) => s + (peso[t] || Math.log(1 + n)), 0); // palavra que não existe em lugar nenhum pesa como a mais rara
  const notas = trechos.map((x) => {
    let nota = 0, coberto = 0;
    for (const t of termos) {
      const noTexto = x.doTexto.has(t), noTitulo = x.doTitulo.has(t);
      if (noTexto || noTitulo) coberto += peso[t];
      // o título diz do que o artigo trata e o rótulo diz de qual assunto o parágrafo fala: os dois pesam mais que o texto corrido
      nota += peso[t] * ((noTexto ? 1 : 0) + (noTitulo ? pesoTitulo(x.artigo) : 0) + (x.doRotulo.has(t) ? 2 : 0));
    }
    if (querLugar && x.tela) nota += total;
    return { x, nota, cobertura: total ? coberto / total : 0 };
  }).filter((r) => r.nota > 0).sort((p, q) => q.nota - p.nota);
  // a melhor nota entre os parágrafos que cobrem pelo menos metade da pergunta
  const melhor = notas.find((r) => r.cobertura >= 0.5);
  const principal = melhor ? { artigo: melhor.x.artigo, texto: melhor.x.texto, tela: melhor.x.tela } : null;
  const outros: ArtigoAjuda[] = [];
  for (const r of notas) {
    if (outros.length >= 2) break;
    if (r.cobertura < 0.5 || r.x.artigo.id === principal?.artigo.id || outros.includes(r.x.artigo)) continue;
    outros.push(r.x.artigo);
  }
  return { principal, outros, vazia: false };
}

export const SAUDACAO = ["Eu sou o Kairós, assistente do Atlas.", "Como posso te ajudar?"];
export const SUGESTOES = ["Onde vejo as vendas de diárias?", "Por que o faturamento é diferente do EVO?", "Como troco minha senha?"];
