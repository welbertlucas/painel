import type { BaseProjetada, MonthData } from "@/data/dashboardData";

export interface QuadroBaseProjetada {
  em: string;
  /** Números já arredondados para alunos inteiros, de forma que hoje + entradas − cancelados − vencidos = fim. */
  ativosHoje: number;
  entradas: number;
  cancelados: number;
  vencidos: number;
  fim: number;
  /** Erro médio (%, sem sinal) da mesma conta nos meses fechados, no mesmo dia do mês; null sem histórico. */
  erroMedio: number | null;
  /** Faixa: fim ± o erro médio, em alunos. */
  faixa: [number, number] | null;
  acerto: { mes: string; projetado: number; real: number; erroPct: number }[];
  unidades: number;
  esperadas: number;
}

/**
 * Junta as projeções das unidades do mês em andamento. Na rede, só as feitas no dia mais recente (uma unidade que a rotina não leu
 * fica de fora, com aviso); o acerto da rede compara a soma das projeções com a soma dos fechamentos de cada mês.
 */
export function quadroBaseProjetada(md: MonthData | undefined, unit: string | null): QuadroBaseProjetada | null {
  if (!md) return null;
  const alvo = unit ? md.units.filter((u) => u.name === unit) : md.units;
  const com = alvo.map((u) => u.baseProjetada).filter((b): b is BaseProjetada => !!b);
  if (!com.length) return null;
  const em = com.reduce((m, b) => (b.em > m ? b.em : m), com[0].em);
  const usadas = com.filter((b) => b.em === em);
  const soma = (f: (b: BaseProjetada) => number) => usadas.reduce((s, b) => s + f(b), 0);
  const ativosHoje = Math.round(soma((b) => b.ativosHoje));
  const entradas = Math.round(soma((b) => b.entradas));
  const cancelados = Math.round(soma((b) => b.cancelados));
  const vencidos = Math.round(soma((b) => b.vencidos));
  const fim = ativosHoje + entradas - cancelados - vencidos;
  const porMes = new Map<string, [number, number]>();
  for (const b of usadas) for (const [mes, p, r] of b.acerto) {
    const v = porMes.get(mes) ?? [0, 0];
    porMes.set(mes, [v[0] + p, v[1] + r]);
  }
  const acerto = [...porMes].sort((a, b) => b[0].localeCompare(a[0])).filter(([, [, r]]) => r > 0)
    .map(([mes, [projetado, real]]) => ({ mes, projetado, real, erroPct: (projetado / real - 1) * 100 }));
  const erroMedio = acerto.length ? acerto.reduce((s, a) => s + Math.abs(a.erroPct), 0) / acerto.length : null;
  const margem = erroMedio === null ? null : Math.round((fim * erroMedio) / 100);
  return {
    em, ativosHoje, entradas, cancelados, vencidos, fim, erroMedio,
    faixa: margem === null ? null : [fim - margem, fim + margem],
    acerto, unidades: usadas.length, esperadas: alvo.length,
  };
}
