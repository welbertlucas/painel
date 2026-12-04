// Frequência semanal dos alunos ativos no mês, em quatro faixas: não veio, até 2 vezes por semana, 3 a 4 e 5 ou mais.
// A etapa dos alunos (evo-alunos.mjs) anota, por unidade, quantos dias cada aluno esteve ativo no mês; a etapa das entradas
// (evo-entradas.mjs) conta em quantos dias diferentes cada aluno passou na catraca (em qualquer unidade da rede) e junta as duas.
// Os números de cadastro só existem em memória e no arquivo temporário da rotina (server/origem.js): no painel ficam só as faixas.
import { diaAnterior } from "./ativos.js";

/** Visitas por semana que separam as faixas: abaixo de 2,5 é "até 2"; de 2,5 a 4,5, "3 a 4"; de 4,5 para cima, "5 ou mais". */
export const LIMITES_FREQ = [2.5, 4.5];
/** Quem ficou ativo menos dias que isso no período fica de fora (poucos dias não dão uma semana para medir). */
export const DIAS_MINIMOS_FREQ = 7;

const trancado = (tr, dia) => (tr ?? []).some(([ini, fim, desbloqueio]) => ini && ini <= dia && fim && fim >= dia && !(desbloqueio && desbloqueio <= dia));

/** Dias entre `de` e `ate` (inclusive) em que o aluno tinha contrato valendo e não trancado. */
export function diasAtivos(contratos, de, ate) {
  let n = 0;
  for (let t = Date.parse(`${de}T00:00:00Z`), fim = Date.parse(`${ate}T00:00:00Z`); t <= fim; t += 86400000) {
    const dia = new Date(t).toISOString().slice(0, 10);
    if (contratos.some(([ini, f, cancel, , , tr]) => ini && ini <= dia && !(cancel && cancel <= dia) && f && f >= dia && !trancado(tr, dia))) n++;
  }
  return n;
}

/**
 * Último dia do mês que entra na frequência: o último dia em mês fechado; no mês em andamento, ontem (a rotina roda de madrugada,
 * quando o dia de hoje ainda não teve entradas). null se ainda não há dia a contar (hoje é dia 1).
 */
export function ultimoDiaFrequencia(ym, hoje) {
  const [y, m] = ym.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  if (hoje > ultimo) return ultimo;
  const ontem = diaAnterior(hoje);
  return ontem >= `${ym}-01` ? ontem : null;
}

/**
 * Anota no arquivo temporário os dias ativos de cada aluno da unidade em cada mês: arquivo[ym] = { ate, unidades: { idBranch: { idMember: dias } } }.
 * `alunos` vêm de resumoAluno. A unidade entra mesmo sem alunos ativos, para a etapa das entradas saber que ela foi lida.
 */
export function anotarDiasAtivos(arquivo, alunos, idBranch, meses, hoje) {
  for (const ym of meses) {
    const ate = ultimoDiaFrequencia(ym, hoje);
    if (!ate) continue;
    const de = `${ym}-01`;
    const mes = (arquivo[ym] ??= { ate, unidades: {} });
    const doMes = (mes.unidades[idBranch] = {});
    for (const a of alunos) {
      // atalho: só quem tem contrato que encosta no período
      if (!a.c.some(([ini, fim]) => ini && ini <= ate && fim && fim >= de)) continue;
      const dias = diasAtivos(a.c, de, ate);
      if (dias > 0 && a.id) doMes[a.id] = dias;
    }
  }
  return arquivo;
}

/** Marca o dia `dd` (1 a 31) em que o aluno passou na catraca. Visita = dia com entrada (duas entradas no mesmo dia contam uma). */
export function anotarVisita(visitas, idMember, dd) {
  if (!idMember || !(dd >= 1 && dd <= 31)) return;
  visitas.set(idMember, (visitas.get(idMember) ?? 0) | (1 << (dd - 1)));
}

/** Quantos dias marcados até o dia `ateDia`. */
const diasComVisita = (mascara, ateDia) => {
  let n = 0;
  for (let d = 0; d < ateDia; d++) if (mascara & (1 << d)) n++;
  return n;
};

/** Faixa (0 a 3) de quem fez `visitas` visitas em `dias` dias ativos. */
export function faixaDaFrequencia(visitas, dias) {
  if (!visitas) return 0;
  const porSemana = visitas / (dias / 7);
  return porSemana < LIMITES_FREQ[0] ? 1 : porSemana < LIMITES_FREQ[1] ? 2 : 3;
}

/**
 * Faixas de frequência por unidade a partir dos dias ativos (`mes`, do arquivo temporário) e das visitas do mês (Map idMember -> dias marcados).
 * `nomes`: idBranch -> nome da unidade. Grava por unidade:
 *  faixasFreq = [não veio, até 2, 3 a 4, 5 ou mais] (alunos), freqVisitas e freqSemanas (visitas e semanas ativas de quem veio,
 *  para a média de visitas por semana e para somar a rede), freqFora (ativos menos de 7 dias no período) e freqAte (último dia contado).
 */
export function faixasDeFrequencia(mes, visitas, nomes) {
  const ateDia = Number(mes.ate.slice(8, 10));
  const out = {};
  for (const [idBranch, alunos] of Object.entries(mes.unidades)) {
    const nome = nomes[idBranch];
    if (!nome) continue;
    const faixas = [0, 0, 0, 0];
    let fora = 0, somaVisitas = 0, somaDias = 0;
    for (const [id, dias] of Object.entries(alunos)) {
      if (dias < DIAS_MINIMOS_FREQ) { fora++; continue; }
      const v = diasComVisita(visitas.get(Number(id)) ?? 0, ateDia);
      faixas[faixaDaFrequencia(v, dias)]++;
      if (v) { somaVisitas += v; somaDias += dias; }
    }
    out[nome] = { faixasFreq: faixas, freqVisitas: somaVisitas, freqSemanas: Math.round((somaDias / 7) * 100) / 100, freqFora: fora, freqAte: mes.ate };
  }
  return out;
}
