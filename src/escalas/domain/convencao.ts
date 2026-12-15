// Instrumento coletivo (convenção ou acordo) cadastrado por unidade: dá base para as exceções de compensação e de folgas.
// Só vale com número de registro no Mediador, data de início e UF. A compensação sem acordo individual é só do DF.
import type { InstrumentoColetivo } from './types';

/** Menor total de folgas no mês que permite agrupar folgas quando as duas da semana não couberem (com instrumento cadastrado). */
export const FOLGAS_MINIMAS_NO_MES = 8;

/** Compensação entre dias pela convenção do DF: até 42h na semana e até 10h no dia. */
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
