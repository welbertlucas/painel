// Convenção coletiva e termo aditivo cadastrados por unidade: dão base para a compensação entre dias e para a exceção das folgas.
// Só valem com o registro da convenção no Mediador, a data de assinatura do aditivo e a UF. A compensação sem acordo individual é só do DF
// (termo aditivo à CCT 2026/2027, cláusula terceira: até 42h na semana, sem homologação do sindicato nem acordo individual;
// o teto de 10h por dia vem das cláusulas 28ª e 29ª da convenção, que também limitam a 176h a cada 4 meses no regime de compensação).
import type { InstrumentoColetivo } from './types';

/**
 * Menor total de folgas no mês que permite agrupar folgas quando as duas da semana não couberem (com instrumento cadastrado).
 * Base: Emenda Constitucional 141/2026, art. 7º, § 2º (lido no Planalto em 15/12/2026): convenção ou acordo coletivo pode fixar regime compensatório com,
 * na média, 2 dias de repouso no mês-calendário, garantido ao menos 1 dia em cada semana. Também o termo aditivo (cláusulas terceira e quarta).
 * Atenção: o texto do aditivo não institui esse regime de repouso por si; a conferência jurídica fica com o dono.
 */
export const FOLGAS_MINIMAS_NO_MES = 8;

/** Compensação entre dias pela convenção do DF: 42h na semana (cláusula terceira do aditivo) e até 10h no dia (cláusulas 28ª e 29ª da convenção 2026/2027). */
export const COMPENSACAO_DF = { semanaHoras: 42, diaHoras: 10 } as const;

const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const iso = (ano: number, mes: number, dia: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
const dataOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** O instrumento está completo e vigora em algum dia do mês da escala. */
export function instrumentoVigente(i: InstrumentoColetivo | undefined | null, ano: number, mes: number): i is InstrumentoColetivo {
  if (!i || !i.registro?.trim() || !i.uf?.trim() || !dataOk(i.vigenteDesde)) return false;
  if (i.vigenteDesde > iso(ano, mes, ultimoDia(ano, mes))) return false;
  if (i.vigenteAte && dataOk(i.vigenteAte) && i.vigenteAte < iso(ano, mes, 1)) return false;
  return true;
}

/** Compensação entre dias sem acordo individual: instrumento completo, vigente e da UF = DF. Unidades de Goiás ficam fora. */
export function compensacaoDoDF(i: InstrumentoColetivo | undefined | null, ano: number, mes: number): boolean {
  return instrumentoVigente(i, ano, mes) && i.uf.trim().toUpperCase() === 'DF';
}
