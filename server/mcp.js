// Servidor MCP do Atlas, SÓ DE LEITURA: deixa um assistente (Claude ou outro cliente MCP) consultar os totais mensais da rede
// direto do Blob, sem abrir o painel. Chega por /api/mcp, que é um rewrite para /api/indicadores?modulo=mcp (o plano da Vercel tem
// limite de funções; o mesmo truque de /api/juridico, /api/qualidade etc.).
//
// Transporte: "Streamable HTTP" do MCP, sem estado: cada POST traz uma mensagem JSON-RPC e recebe a resposta em JSON (sem SSE, sem sessão).
// GET e DELETE respondem 405, como a especificação permite para servidores sem fluxo do servidor para o cliente.
//
// Acesso: uma chave só, na variável ATLAS_MCP_CHAVE (Vercel). Sem a variável o MCP fica DESLIGADO (503), nunca aberto.
// A chave vai no cabeçalho "Authorization: Bearer <chave>" ou, para clientes que não deixam pôr cabeçalho, no endereço (?chave=...).
// Quem tem a chave vê o mesmo que o dono vê nos totais (todas as unidades, com nome).
//
// O que NÃO sai daqui, de propósito (LGPD): nada de aluno ou colaborador (nomes de consultores e vendedores, bairros onde moram os
// alunos, perfis, listas de planos com nome) e nenhuma ferramenta que grave. Só números agregados por unidade e mês, numa lista fechada
// de indicadores (INDICADORES abaixo), e o cadastro das unidades. O cadastro traz o bairro da unidade (do endereço comercial) e o aluguel
// mensal da ficha da unidade (dado comercial, liberado pelo dono em 11/12/2026); o fim do contrato e as observações da ficha não saem.
import { timingSafeEqual, createHash } from "node:crypto";
import { COORDENADAS_UNIDADES, ENDERECOS_UNIDADES, UNIT_NAMES } from "./units.js";

/**
 * Bairro da unidade, tirado do endereço comercial no formato do Google Maps: "Rua... - Bairro, Cidade - UF, CEP".
 * É o trecho antes da vírgula no penúltimo pedaço separado por " - " (o último é "UF, CEP"; a rua pode ter " - " no meio,
 * como "R. G, 10 - 11/12 - St. Leste, Planaltina - GO"). Endereço fora desse formato devolve null.
 */
export function bairroDoEndereco(endereco) {
  if (typeof endereco !== "string") return null;
  const partes = endereco.split(" - ");
  if (partes.length < 3) return null;
  const bairro = partes[partes.length - 2].split(",")[0].trim();
  return bairro || null;
}

export const NOME_SERVIDOR = "world-gym-atlas";
export const VERSAO_SERVIDOR = "0.2.0";
export const VERSOES_PROTOCOLO = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

// ---------------------------------------------------------------------------------------------------------------------------
// Indicadores: lista fechada. Campo que não está aqui não sai, mesmo que exista no arquivo do mês.
// ---------------------------------------------------------------------------------------------------------------------------

/** Campos lidos como estão no arquivo do mês (todos numéricos). */
const CAMPOS_DIRETOS = {
  recebimento: "Recebido no mês (R$), pela data em que o dinheiro cai (Data de recebimento do EVO), sem cancelados e sem pagamento com crédito do aluno.",
  previsaoFaturamento: "Títulos que vencem no mês inteiro (R$). No mês em andamento inclui o que ainda vai vencer.",
  vendasManuais: "Vendas de contrato lançadas na recepção (R$).",
  vendasRecorrentes: "Vendas de contrato da recorrência automática (R$).",
  vendasOnlineContratos: "Vendas de contrato online (R$).",
  vendasContratos: "Contratos vendidos no mês (quantidade, como no Gerencial do EVO).",
  vendasContratosEspeciais: "Dos contratos vendidos, quantos são especiais (VIP e cortesias).",
  novosContratos: "Novos contratos no mês (quantidade).",
  vendasOnline: "Vendas online no mês (quantidade).",
  pagantes: "Pagantes do mês: pessoas com título vencido no mês (base da inadimplência).",
  inadimplentes: "Pagantes que não pagaram (no fim do mês, ou até hoje no mês em andamento).",
  inadimplenciaPerc: "Inadimplência (%): inadimplentes ÷ pagantes.",
  ativosIni: "Alunos ativos no início do mês.",
  ativosFim: "Alunos ativos no fim do mês (ou hoje, no mês em andamento).",
  suspensosFim: "Dos ativos no fim do mês, quantos com contrato trancado.",
  alunosAtivos: "Alunos ativos (contagem do EVO).",
  contratosAtivos: "Contratos ativos (contagem do EVO).",
  cancelados: "Alunos que cancelaram no mês.",
  fluxoNovos: "Entradas de alunos novos no mês.",
  fluxoRetornos: "Entradas de alunos que voltaram no mês.",
  fluxoCancelados: "Saídas por cancelamento no mês.",
  fluxoVencidos: "Saídas por contrato vencido e não renovado no mês.",
  aVencer: "Contratos de prazo fixo que vencem no mês.",
  naoRenovados: "Desses, quantos não foram renovados.",
  permanenciaMeses: "Tempo médio de casa (meses) dos ativos no fim do mês.",
  oportunidades: "Oportunidades (cadastros) no mês.",
  conversoes: "Oportunidades do mês que viraram aluno no mesmo mês.",
  visitantes: "Visitantes presenciais (como no Dashboard do EVO).",
  convertidos: "Visitantes convertidos com contrato vendido, sem VIP.",
  diarias: "Receita de diárias (R$).",
  personal: "Receita de taxa de personal (R$).",
  kids: "Receita de Kids (R$).",
  plus: "Receita de WG Plus (R$).",
  proMais: "Receita de Pro+ (R$).",
  camisetas: "Receita de camisetas (R$).",
  coqueteleiras: "Receita de coqueteleiras (R$).",
  npsRespostas: "Respostas de NPS no mês (WeHelp).",
  npsPromotores: "Promotores no NPS do mês (WeHelp).",
  npsDetratores: "Detratores no NPS do mês (WeHelp).",
};

const arred = (v, casas = 2) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 10 ** casas) / 10 ** casas : null);
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Total de vendas do EVO (manuais + recorrentes + online); null quando o mês não tem. Igual a src/data/dashboardData.ts totalDeVendas. */
export const totalDeVendas = (u) =>
  u?.vendasManuais === undefined && u?.vendasRecorrentes === undefined && u?.vendasOnlineContratos === undefined
    ? null
    : (u.vendasManuais ?? 0) + (u.vendasRecorrentes ?? 0) + (u.vendasOnlineContratos ?? 0);

/** Campos calculados com as MESMAS regras do painel (src/data/dashboardData.ts), para o número bater com a tela. */
const CAMPOS_CALCULADOS = {
  faturamento: {
    desc: "Faturamento como no painel (R$): o Total de Vendas do EVO (recepção + recorrência + online); sem vendas lidas no mês, os títulos vencidos.",
    calc: (u) => {
      const tv = totalDeVendas(u);
      return tv !== null && (tv > 0 || !u.faturamento) ? tv : num(u.faturamento);
    },
  },
  faturamentoTitulos: {
    desc: "Títulos que já venceram no mês (R$), sem cancelados e sem cobrança de saldo devedor. É a conta antiga do faturamento.",
    calc: (u) => num(u.faturamento),
  },
  ticketMedio: {
    desc: "Ticket médio (R$): recebido ÷ alunos ativos no fim do mês (no mês em andamento, parcial).",
    calc: (u) => (num(u.ativosFim) && u.ativosFim > 0 && num(u.recebimento) !== null ? arred(u.recebimento / u.ativosFim) : num(u.ticketMedio)),
  },
  adimplentes: {
    desc: "Adimplentes: ativos no fim do mês menos inadimplentes.",
    calc: (u) => (num(u.ativosFim) && u.ativosFim > 0 ? Math.max(0, u.ativosFim - (u.inadimplentes ?? 0)) : num(u.adimplentes)),
  },
  churn: {
    desc: "Churn (%): cancelados ÷ ativos no início do mês.",
    calc: (u) => (num(u.cancelados) !== null && num(u.ativosIni) !== null ? (u.ativosIni > 0 ? Math.round((u.cancelados / u.ativosIni) * 1000) / 10 : 0) : null),
  },
  saldoAlunos: {
    desc: "Saldo de alunos no mês: ativos no fim − ativos no início.",
    calc: (u) => (num(u.ativosIni) !== null && num(u.ativosFim) !== null ? u.ativosFim - u.ativosIni : null),
  },
  renovacaoPerc: {
    desc: "Renovação (%): (a vencer − não renovados) ÷ a vencer, só contratos de prazo fixo.",
    calc: (u) => (num(u.aVencer) && u.aVencer > 0 ? arred(((u.aVencer - (u.naoRenovados ?? 0)) / u.aVencer) * 100, 1) : null),
  },
  conversaoPerc: {
    desc: "Conversão (%): conversões ÷ oportunidades do mês.",
    calc: (u) => (num(u.oportunidades) && u.oportunidades > 0 && num(u.conversoes) !== null ? arred((u.conversoes / u.oportunidades) * 100, 1) : null),
  },
  nps: {
    desc: "NPS do mês: (promotores − detratores) ÷ respostas × 100 (WeHelp).",
    calc: (u) => (num(u.npsRespostas) && u.npsRespostas > 0 ? Math.round((((u.npsPromotores ?? 0) - (u.npsDetratores ?? 0)) / u.npsRespostas) * 100) : null),
  },
  receitaComplementar: {
    desc: "Receitas complementares (R$): diárias, personal, kids, WG Plus, Pro+, camisetas e coqueteleiras.",
    calc: (u) => {
      const ks = ["diarias", "personal", "kids", "plus", "proMais", "camisetas", "coqueteleiras"];
      return ks.some((k) => num(u[k]) !== null) ? arred(ks.reduce((s, k) => s + (num(u[k]) ?? 0), 0)) : null;
    },
  },
};

export const INDICADORES = {
  ...Object.fromEntries(Object.entries(CAMPOS_CALCULADOS).map(([k, v]) => [k, v.desc])),
  ...CAMPOS_DIRETOS,
};
export const NOMES_INDICADORES = Object.keys(INDICADORES);

/** Os indicadores de uma unidade num mês: só a lista fechada, só números (o resto do arquivo não sai). */
export function indicadoresDaUnidade(u, campos = NOMES_INDICADORES) {
  const out = {};
  for (const k of campos) {
    const v = CAMPOS_CALCULADOS[k] ? CAMPOS_CALCULADOS[k].calc(u) : k in CAMPOS_DIRETOS ? num(u?.[k]) : null;
    if (v !== null && v !== undefined) out[k] = typeof v === "number" ? arred(v) : v;
  }
  return out;
}

// Campos que somam para a rede; os de % e médias são refeitos a partir das somas (nunca média de percentuais).
const SOMAVEIS = Object.keys(CAMPOS_DIRETOS).filter((k) => !["inadimplenciaPerc", "permanenciaMeses"].includes(k));

/** Totais da rede num mês, com as taxas refeitas a partir das somas. */
export function totalDaRede(units) {
  const lista = (units ?? []).filter((u) => Object.values(UNIT_NAMES).includes(u?.name));
  const soma = { name: "REDE" };
  for (const k of SOMAVEIS) {
    const vals = lista.map((u) => num(u[k])).filter((v) => v !== null);
    if (vals.length) soma[k] = arred(vals.reduce((a, b) => a + b, 0));
  }
  const titulos = lista.map((u) => num(u.faturamento)).filter((v) => v !== null);
  if (titulos.length) soma.faturamento = arred(titulos.reduce((a, b) => a + b, 0));
  // faturamento da rede = soma do faturamento de cada unidade (cada uma escolhe vendas ou títulos)
  const fat = lista.map((u) => CAMPOS_CALCULADOS.faturamento.calc(u)).filter((v) => v !== null);
  // inadimplência da rede: só as unidades que têm as duas contagens (pagantes e inadimplentes)
  const comInad = lista.filter((u) => num(u.pagantes) && num(u.inadimplentes) !== null);
  const pag = comInad.reduce((s, u) => s + u.pagantes, 0);
  if (pag > 0) soma.inadimplenciaPerc = arred((comInad.reduce((s, u) => s + u.inadimplentes, 0) / pag) * 100);
  const ind = indicadoresDaUnidade(soma);
  if (fat.length) ind.faturamento = arred(fat.reduce((a, b) => a + b, 0));
  // ticket médio e adimplentes da rede: só com as unidades que têm ativos no fim (as outras não entram no divisor)
  const comAtivos = lista.filter((u) => num(u.ativosFim) && u.ativosFim > 0);
  if (comAtivos.length) {
    const rec = comAtivos.reduce((s, u) => s + (num(u.recebimento) ?? 0), 0), at = comAtivos.reduce((s, u) => s + u.ativosFim, 0);
    ind.ticketMedio = arred(rec / at);
  }
  // tempo de casa da rede: média ponderada pelos ativos no fim
  const comPerm = lista.filter((u) => num(u.permanenciaMeses) !== null && num(u.ativosFim));
  if (comPerm.length) ind.permanenciaMeses = arred(comPerm.reduce((s, u) => s + u.permanenciaMeses * u.ativosFim, 0) / comPerm.reduce((s, u) => s + u.ativosFim, 0), 1);
  return { unidades: lista.length, ...ind };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Ferramentas
// ---------------------------------------------------------------------------------------------------------------------------

const MES = { type: "string", pattern: "^\\d{4}-\\d{2}$", description: "Mês no formato AAAA-MM. Sem ele, o mês mais recente." };
const NOMES_UNIDADES = Object.values(UNIT_NAMES);
const SO_LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const FERRAMENTAS = [
  {
    name: "listar_meses",
    title: "Meses disponíveis",
    description: "Lista os meses que o Atlas tem calculados (AAAA-MM), do mais antigo ao mais novo, com a hora da última leitura do EVO de cada um. Diz também qual é o mês em andamento (parcial).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Meses disponíveis", ...SO_LEITURA },
  },
  {
    name: "listar_indicadores",
    title: "Indicadores disponíveis",
    description: "Lista os indicadores que as outras ferramentas devolvem, com o que cada um quer dizer e como é calculado.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Indicadores disponíveis", ...SO_LEITURA },
  },
  {
    name: "visao_geral_rede",
    title: "Visão geral da rede",
    description: "Totais da rede World Gym num mês (faturamento, recebido, alunos, cancelamentos, inadimplência, vendas, NPS...), com as taxas refeitas a partir das somas, e a variação contra o mês anterior.",
    inputSchema: { type: "object", properties: { mes: MES }, additionalProperties: false },
    annotations: { title: "Visão geral da rede", ...SO_LEITURA },
  },
  {
    name: "indicadores_unidades",
    title: "Indicadores por unidade",
    description: "Indicadores de cada unidade num mês. Pode filtrar por unidades e escolher os indicadores (veja listar_indicadores).",
    inputSchema: {
      type: "object",
      properties: {
        mes: MES,
        unidades: { type: "array", items: { type: "string", enum: NOMES_UNIDADES }, description: "Só estas unidades. Sem o filtro, todas." },
        indicadores: { type: "array", items: { type: "string", enum: NOMES_INDICADORES }, description: "Só estes indicadores. Sem o filtro, todos." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Indicadores por unidade", ...SO_LEITURA },
  },
  {
    name: "ranking_unidades",
    title: "Ranking da rede",
    description: "Ordena as unidades por um indicador num mês (maior primeiro, ou menor primeiro com ordem 'asc'), com a posição, o valor e a média da rede.",
    inputSchema: {
      type: "object",
      properties: {
        mes: MES,
        indicador: { type: "string", enum: NOMES_INDICADORES, description: "Indicador do ranking. Padrão: faturamento." },
        ordem: { type: "string", enum: ["desc", "asc"], description: "desc (maior primeiro, padrão) ou asc." },
        limite: { type: "integer", minimum: 1, maximum: 50, description: "Quantas unidades devolver. Padrão: todas." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Ranking da rede", ...SO_LEITURA },
  },
  {
    name: "evolucao_unidade",
    title: "Evolução de uma unidade",
    description: "Série mês a mês de uma unidade (ou da rede inteira, com unidade 'REDE') entre dois meses, nos indicadores escolhidos.",
    inputSchema: {
      type: "object",
      properties: {
        unidade: { type: "string", enum: [...NOMES_UNIDADES, "REDE"], description: "Nome da unidade, ou REDE para o total." },
        de: { ...MES, description: "Primeiro mês (AAAA-MM). Padrão: 12 meses antes do último." },
        ate: { ...MES, description: "Último mês (AAAA-MM). Padrão: o mais recente." },
        indicadores: { type: "array", items: { type: "string", enum: NOMES_INDICADORES }, description: "Indicadores da série. Padrão: faturamento, recebimento, ativosFim, churn, inadimplenciaPerc e ticketMedio." },
      },
      required: ["unidade"],
      additionalProperties: false,
    },
    annotations: { title: "Evolução de uma unidade", ...SO_LEITURA },
  },
  {
    name: "cadastro_unidades",
    title: "Cadastro das unidades",
    description: "As unidades da rede: nome, número no EVO, endereço, bairro, posição no mapa, aluguel mensal em reais (quando preenchido na ficha da unidade) e, quando cadastrados nos Estudos de ponto, mês de abertura (AAAA-MM), modelo (low ou pro) e área em m².",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Cadastro das unidades", ...SO_LEITURA },
  },
];

export class ErroFerramenta extends Error {}

const ordenados = (meses) => [...(meses ?? [])].filter((m) => m?.month).sort((a, b) => a.month.localeCompare(b.month));
const mesAnterior = (ym) => { const [a, m] = ym.split("-").map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`; };

function escolherMes(meses, mes) {
  const lista = ordenados(meses);
  if (!lista.length) throw new ErroFerramenta("O Atlas ainda não tem nenhum mês calculado.");
  if (mes === undefined || mes === null || mes === "") return lista[lista.length - 1];
  if (typeof mes !== "string" || !/^\d{4}-\d{2}$/.test(mes)) throw new ErroFerramenta("mes deve estar no formato AAAA-MM.");
  const m = lista.find((x) => x.month === mes);
  if (!m) throw new ErroFerramenta(`O mês ${mes} não está calculado. Meses disponíveis: ${lista[0].month} a ${lista[lista.length - 1].month}.`);
  return m;
}

const validarLista = (lista, validos, nome) => {
  if (lista === undefined) return undefined;
  if (!Array.isArray(lista)) throw new ErroFerramenta(`${nome} deve ser uma lista.`);
  const fora = lista.filter((x) => !validos.includes(x));
  if (fora.length) throw new ErroFerramenta(`${nome} desconhecido(s): ${fora.join(", ")}.`);
  return lista.length ? lista : undefined;
};

const variacao = (atual, anterior) => {
  const out = {};
  for (const [k, v] of Object.entries(atual)) {
    const a = anterior?.[k];
    if (typeof v !== "number" || typeof a !== "number" || k === "unidades") continue;
    out[k] = /Perc$|^churn$|^nps$/.test(k) ? { pontos: arred(v - a, 2) } : { diferenca: arred(v - a), percentual: a !== 0 ? arred(((v - a) / Math.abs(a)) * 100, 1) : null };
  }
  return out;
};

/**
 * Roda uma ferramenta. `fontes`: { carregarMeses(): Promise<mês[]>, carregarPremissas(): Promise<premissas|null>,
 * carregarFichas(): Promise<{ [unidade]: ficha }|null>, hoje: "AAAA-MM-DD" }.
 * Devolve um objeto (vira JSON no resultado do MCP).
 */
export async function rodarFerramenta(nome, args, fontes) {
  const a = args ?? {};
  if (typeof a !== "object" || Array.isArray(a)) throw new ErroFerramenta("Os argumentos devem ser um objeto.");
  const mesHoje = fontes.hoje.slice(0, 7);
  switch (nome) {
    case "listar_meses": {
      const lista = ordenados(await fontes.carregarMeses());
      return { meses: lista.map((m) => ({ mes: m.month, lidoEm: m.generatedAt ?? null, emAndamento: m.month === mesHoje })), mesEmAndamento: mesHoje };
    }
    case "listar_indicadores":
      return { indicadores: Object.entries(INDICADORES).map(([indicador, descricao]) => ({ indicador, descricao })), observacao: "Valores do EVO e do WeHelp gravados pelo Atlas. Metas, nota do Google e Reclame Aqui vêm da planilha e não entram aqui." };
    case "visao_geral_rede": {
      const meses = await fontes.carregarMeses();
      const m = escolherMes(meses, a.mes);
      const atual = totalDaRede(m.units);
      const ant = ordenados(meses).find((x) => x.month === mesAnterior(m.month));
      const anterior = ant ? totalDaRede(ant.units) : null;
      return { mes: m.month, emAndamento: m.month === mesHoje, lidoEm: m.generatedAt ?? null, rede: atual, mesAnterior: ant ? ant.month : null, variacao: anterior ? variacao(atual, anterior) : null };
    }
    case "indicadores_unidades": {
      const m = escolherMes(await fontes.carregarMeses(), a.mes);
      const unidades = validarLista(a.unidades, NOMES_UNIDADES, "unidades");
      const campos = validarLista(a.indicadores, NOMES_INDICADORES, "indicadores") ?? NOMES_INDICADORES;
      const lista = (m.units ?? []).filter((u) => NOMES_UNIDADES.includes(u?.name) && (!unidades || unidades.includes(u.name)));
      return { mes: m.month, emAndamento: m.month === mesHoje, unidades: lista.map((u) => ({ unidade: u.name, ...indicadoresDaUnidade(u, campos) })).sort((x, y) => x.unidade.localeCompare(y.unidade, "pt-BR")) };
    }
    case "ranking_unidades": {
      const m = escolherMes(await fontes.carregarMeses(), a.mes);
      const indicador = a.indicador ?? "faturamento";
      if (!NOMES_INDICADORES.includes(indicador)) throw new ErroFerramenta(`indicador desconhecido: ${indicador}.`);
      if (a.ordem !== undefined && a.ordem !== "asc" && a.ordem !== "desc") throw new ErroFerramenta("ordem deve ser asc ou desc.");
      const limite = a.limite === undefined ? undefined : Number(a.limite);
      if (limite !== undefined && (!Number.isInteger(limite) || limite < 1 || limite > 50)) throw new ErroFerramenta("limite deve ser um inteiro de 1 a 50.");
      const linhas = (m.units ?? []).filter((u) => NOMES_UNIDADES.includes(u?.name)).map((u) => ({ unidade: u.name, valor: indicadoresDaUnidade(u, [indicador])[indicador] })).filter((x) => typeof x.valor === "number");
      linhas.sort((x, y) => (a.ordem === "asc" ? x.valor - y.valor : y.valor - x.valor));
      const media = linhas.length ? arred(linhas.reduce((s, x) => s + x.valor, 0) / linhas.length) : null;
      return { mes: m.month, emAndamento: m.month === mesHoje, indicador, descricao: INDICADORES[indicador], mediaDasUnidades: media, semDado: (m.units ?? []).filter((u) => NOMES_UNIDADES.includes(u?.name)).length - linhas.length, ranking: linhas.slice(0, limite).map((x, i) => ({ posicao: i + 1, ...x })) };
    }
    case "evolucao_unidade": {
      const unidade = a.unidade;
      if (unidade !== "REDE" && !NOMES_UNIDADES.includes(unidade)) throw new ErroFerramenta(`unidade desconhecida: ${unidade}. Use cadastro_unidades para ver os nomes.`);
      const campos = validarLista(a.indicadores, NOMES_INDICADORES, "indicadores") ?? ["faturamento", "recebimento", "ativosFim", "churn", "inadimplenciaPerc", "ticketMedio"];
      const lista = ordenados(await fontes.carregarMeses());
      if (!lista.length) throw new ErroFerramenta("O Atlas ainda não tem nenhum mês calculado.");
      for (const [k, v] of [["de", a.de], ["ate", a.ate]]) if (v !== undefined && (typeof v !== "string" || !/^\d{4}-\d{2}$/.test(v))) throw new ErroFerramenta(`${k} deve estar no formato AAAA-MM.`);
      const ate = a.ate ?? lista[lista.length - 1].month;
      const de = a.de ?? (() => { let x = ate; for (let i = 0; i < 12; i++) x = mesAnterior(x); return x; })();
      if (de > ate) throw new ErroFerramenta("de deve ser antes de ate.");
      const serie = lista.filter((m) => m.month >= de && m.month <= ate).map((m) => {
        if (unidade === "REDE") { const t = totalDaRede(m.units); return { mes: m.month, ...Object.fromEntries(campos.filter((k) => k in t).map((k) => [k, t[k]])) }; }
        const u = (m.units ?? []).find((x) => x?.name === unidade);
        return u ? { mes: m.month, ...indicadoresDaUnidade(u, campos) } : { mes: m.month, semDado: true };
      });
      return { unidade, de, ate, mesEmAndamento: mesHoje, serie };
    }
    case "cadastro_unidades": {
      const [premissas, fichas] = await Promise.all([
        fontes.carregarPremissas().catch(() => null),
        (fontes.carregarFichas ? fontes.carregarFichas() : Promise.resolve(null)).catch(() => null),
      ]);
      const observacoes = [
        premissas ? null : "As premissas dos Estudos de ponto não foram lidas agora: abertura, modelo e m² ficaram vazios.",
        fichas ? null : "As fichas das unidades não foram lidas agora: o aluguel ficou vazio.",
      ].filter(Boolean);
      return {
        unidades: Object.entries(UNIT_NAMES).map(([id, nome]) => {
          const p = premissas?.unidades?.[nome] ?? {};
          const endereco = ENDERECOS_UNIDADES[id] ?? null;
          // da ficha sai só o aluguel; fim do contrato e observações ficam de fora
          const aluguel = num(fichas?.[nome]?.aluguel);
          return { unidade: nome, idEvo: Number(id), endereco, bairro: bairroDoEndereco(endereco), posicao: COORDENADAS_UNIDADES[id] ?? null, aluguelMensal: aluguel !== null && aluguel > 0 ? aluguel : null, abertura: typeof p.abertura === "string" ? p.abertura : null, modelo: typeof p.modelo === "string" ? p.modelo : null, m2: num(p.m2) };
        }).sort((x, y) => x.unidade.localeCompare(y.unidade, "pt-BR")),
        observacao: observacoes.length ? observacoes.join(" ") : null,
      };
    }
    default:
      throw new ErroFerramenta(`Ferramenta desconhecida: ${nome}.`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// Protocolo (JSON-RPC 2.0 sobre HTTP, sem estado)
// ---------------------------------------------------------------------------------------------------------------------------

const resposta = (id, result) => ({ jsonrpc: "2.0", id, result });
const erro = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Responde a UMA mensagem JSON-RPC. Notificação (sem id) devolve null (nada a responder). */
export async function responderMensagem(msg, fontes) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return erro(msg?.id, -32600, "Pedido JSON-RPC inválido.");
  const ehNotificacao = !("id" in msg);
  if (ehNotificacao) return null;
  const { id, method, params } = msg;
  switch (method) {
    case "initialize": {
      const pedida = params?.protocolVersion;
      return resposta(id, {
        protocolVersion: VERSOES_PROTOCOLO.includes(pedida) ? pedida : VERSOES_PROTOCOLO[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: NOME_SERVIDOR, title: "World Gym Atlas", version: VERSAO_SERVIDOR },
        instructions: "Consulta só de leitura aos totais mensais da rede World Gym no Atlas (EVO e WeHelp). Valores em reais; mês no formato AAAA-MM. O mês em andamento é parcial. Comece por listar_meses ou visao_geral_rede.",
      });
    }
    case "ping":
      return resposta(id, {});
    case "tools/list":
      return resposta(id, { tools: FERRAMENTAS });
    case "tools/call": {
      const nome = params?.name;
      if (!FERRAMENTAS.some((f) => f.name === nome)) return erro(id, -32602, `Ferramenta desconhecida: ${nome}.`);
      try {
        const dados = await rodarFerramenta(nome, params?.arguments, fontes);
        return resposta(id, { content: [{ type: "text", text: JSON.stringify(dados) }], structuredContent: dados, isError: false });
      } catch (e) {
        if (e instanceof ErroFerramenta) return resposta(id, { content: [{ type: "text", text: e.message }], isError: true });
        return resposta(id, { content: [{ type: "text", text: "Não consegui ler os dados do Atlas agora. Tente de novo em instantes." }], isError: true });
      }
    }
    case "resources/list":
      return resposta(id, { resources: [] });
    case "prompts/list":
      return resposta(id, { prompts: [] });
    default:
      return erro(id, -32601, `Método não suportado: ${method}.`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------------------------------------------

const resumo = (s) => createHash("sha256").update(String(s)).digest();
/** Compara a chave sem vazar tempo (os resumos têm sempre o mesmo tamanho). */
export const chaveConfere = (recebida, certa) => Boolean(certa) && typeof recebida === "string" && recebida.length > 0 && timingSafeEqual(resumo(recebida), resumo(certa));

export function chaveDoPedido(req) {
  const cab = String(req.headers?.authorization ?? "");
  if (/^Bearer\s+/i.test(cab)) return cab.replace(/^Bearer\s+/i, "").trim();
  const q = req.query?.chave;
  return typeof q === "string" ? q : "";
}

function corpoDe(req) {
  const c = req.body;
  if (c === undefined || c === null || c === "") return undefined;
  if (typeof c === "string") return JSON.parse(c);
  if (Buffer.isBuffer(c)) return JSON.parse(c.toString("utf8"));
  return c;
}

/**
 * Atende /api/mcp. `fontes` (opcional, para testes): { carregarMeses, carregarPremissas, hoje, chave }.
 * Na Vercel, sem `fontes`, lê o consolidado e as premissas do Blob e a chave de ATLAS_MCP_CHAVE.
 */
export async function atenderMcp(req, res, fontes) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  const chave = fontes?.chave ?? process.env.ATLAS_MCP_CHAVE ?? "";
  if (!chave) return res.status(503).json({ error: "MCP do Atlas desligado: falta configurar ATLAS_MCP_CHAVE." });
  if (!chaveConfere(chaveDoPedido(req), chave)) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="atlas-mcp"');
    return res.status(401).json({ error: "chave do MCP ausente ou errada" });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Use POST (MCP Streamable HTTP, sem fluxo do servidor)." });
  }
  let corpo;
  try {
    corpo = corpoDe(req);
  } catch {
    return res.status(400).json(erro(null, -32700, "JSON inválido."));
  }
  if (corpo === undefined) return res.status(400).json(erro(null, -32600, "Corpo vazio."));

  const f = fontes ?? (await fontesReais());
  const lote = Array.isArray(corpo);
  const mensagens = lote ? corpo : [corpo];
  if (!mensagens.length) return res.status(400).json(erro(null, -32600, "Lote vazio."));
  const respostas = (await Promise.all(mensagens.map((m) => responderMensagem(m, f)))).filter(Boolean);
  if (!respostas.length) return res.status(202).end(); // só notificações
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(200).send(JSON.stringify(lote ? respostas : respostas[0]));
}

// Leitura de verdade (Blob privado). Import dinâmico: os testes rodam sem o @vercel/blob.
const TTL_MS = 10 * 60 * 1000;
let memo = null;
/** Mesmo arquivo de server/estudos.js (ARQUIVO_PREMISSAS); repetido aqui para não carregar os Estudos inteiros a cada pedido. */
const ARQUIVO_PREMISSAS = "estudos/premissas.json";
/** Mesmo arquivo de server/fichas.js (ARQUIVO_FICHAS); repetido pelo mesmo motivo. */
const ARQUIVO_FICHAS = "unidades/fichas.json";
/** Hoje no horário de Brasília (igual a server/evo.js hojeBR). */
const hojeBR = (agora = Date.now()) => new Date(agora - 3 * 3600 * 1000).toISOString().slice(0, 10);
export async function fontesReais() {
  const { loadAll, listMonths, loadMonth } = await import("./store.js");
  const { lerJsonGuardado } = await import("./armazem.js");
  return {
    hoje: hojeBR(),
    async carregarMeses() {
      if (memo && Date.now() - memo.em < TTL_MS) return memo.dados;
      let dados = await loadAll();
      if (!dados) dados = (await Promise.all((await listMonths()).map((m) => loadMonth(m)))).filter(Boolean);
      memo = { em: Date.now(), dados };
      return dados;
    },
    carregarPremissas: () => lerJsonGuardado(ARQUIVO_PREMISSAS, TTL_MS),
    async carregarFichas() {
      const d = await lerJsonGuardado(ARQUIVO_FICHAS, TTL_MS);
      return d?.fichas && typeof d.fichas === "object" ? d.fichas : {}; // sem arquivo: nenhuma ficha preenchida ainda
    },
  };
}
