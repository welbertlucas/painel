// Foto diária do mês em andamento: poucos números por unidade, guardados uma vez por dia depois da leitura do EVO.
// Serve para comparar "hoje" com "o mesmo dia dos meses anteriores" (inadimplência, cartões, recebimento...), porque cada
// leitura do EVO sobrescreve o mês. Poucos KB por dia; fica em fotos/AAAA-MM-DD.json (o dia da leitura; os dados vão até a véspera).
import { gravarJson, lerJson } from "./armazem.js";
import { hojeBR } from "./evo.js";

export const CAMPOS_DA_FOTO = [
  "faturamento", "previsaoFaturamento", "recebimento", "inadimplentes", "inadimplenciaPerc", "pagantes",
  "novosContratos", "vendasOnline", "cancelados", "ativosIni", "aVencer", "naoRenovados",
  "oportunidades", "conversoes", "npsDetratores", "npsRespostas", "liberacoes", "novosSemAcesso",
  // para o "desde ontem" do Overview (04/12/2026): alunos ativos e as partes do Total de Vendas (o faturamento do painel)
  "ativosFim", "vendasManuais", "vendasRecorrentes", "vendasOnlineContratos",
  "baseRecebimento", // qual conta de recebimento a foto usou (server/evo.js)
];

/**
 * Monta a foto de um mês: { mes, dia, dados, units: { [nome]: { campo: valor } } }, com o valor aberto dos cartões recusados.
 * `dados` = o dia em que o mês foi recalculado (se o EVO falhou na noite, é um dia antes de `dia`).
 */
export function montarFoto(mes, dia) {
  const units = {};
  for (const u of mes.units ?? []) {
    const f = {};
    for (const c of CAMPOS_DA_FOTO) if (typeof u[c] === "number") f[c] = u[c];
    if (u.cobrancas) { f.cartaoAbertas = u.cobrancas.abertas; f.cartaoValorAberto = u.cobrancas.valorAberto; }
    // Último acesso dos ativos (faixas de server/bairros.js): sem histórico no EVO, a foto é a única forma de comparar depois.
    if (Array.isArray(u.acessos)) f.acessos = u.acessos;
    units[u.name] = f;
  }
  return { mes: mes.month, dia, ...(mes.generatedAt ? { dados: hojeBR(new Date(mes.generatedAt).getTime()) } : {}), units };
}

export async function gravarFoto(mes, dia) {
  const foto = montarFoto(mes, dia);
  await gravarJson(caminhoDaFoto(dia), foto);
  return foto;
}

export const caminhoDaFoto = (dia) => `fotos/${dia}.json`;
const diaAnterior = (dia) => new Date(Date.parse(`${dia}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

/**
 * "Desde ontem" do Overview: põe em cada unidade do mês em andamento os números da foto de ontem (`ontem` = { dia, ...campos }),
 * para a tela fazer as contas com os de hoje. Só quando as duas pontas são de um dia só: o mês foi recalculado nesta madrugada,
 * a foto de ontem é do mesmo mês (no dia 1º não há) e foi feita com os dados daquela noite (foto antiga, sem `dados`, vale).
 * Em qualquer outro caso o campo sai, para a tela não mostrar dois dias como se fossem um. Devolve quantas unidades ganharam o campo.
 */
export function anexarOntem(corrente, fotoOntem, hoje) {
  const ontem = diaAnterior(hoje);
  const valeHoje = !!corrente.generatedAt && hojeBR(new Date(corrente.generatedAt).getTime()) === hoje;
  const valeOntem = !!fotoOntem && fotoOntem.mes === corrente.month && fotoOntem.dia === ontem && (fotoOntem.dados ?? ontem) === ontem;
  let n = 0;
  for (const u of corrente.units ?? []) {
    const f = valeHoje && valeOntem ? fotoOntem.units?.[u.name] : null;
    if (f) {
      u.ontem = { dia: ontem, ...f }; n++;
      // Foto feita com a outra conta de recebimento: a diferença seria a troca de regra, não o que entrou no dia.
      if ((f.baseRecebimento ?? 0) !== (u.baseRecebimento ?? 0)) delete u.ontem.recebimento;
    } else delete u.ontem;
  }
  return n;
}

export const lerFotoDoDia = (dia) => lerJson(caminhoDaFoto(dia));
