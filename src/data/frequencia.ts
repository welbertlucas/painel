import { dashboardData, type MonthData, type UnitData } from "@/data/dashboardData";

/** Faixas de frequência semanal (server/frequencia.js), na ordem gravada em `faixasFreq`. */
export const FAIXAS_FREQ = [
  { rotulo: "Não veio", cor: "bg-destructive/70" },
  { rotulo: "Até 2 vezes por semana", cor: "bg-warning/70" },
  { rotulo: "3 a 4 vezes", cor: "bg-success/40" },
  { rotulo: "5 vezes ou mais", cor: "bg-success/70" },
] as const;

export interface QuadroFrequencia {
  /** Mês dos números (o escolhido ou, no começo do mês, o anterior). */
  mes: string;
  /** Último dia contado. */
  ate: string;
  faixas: number[];
  /** Média de visitas por semana de quem veio. */
  media: number | null;
  fora: number;
  unidades: { name: string; faixas: number[] }[];
  /** Quantas unidades deveriam ter o número (a rede inteira ou a unidade escolhida). */
  esperadas: number;
}

const comFaixas = (u: UnitData | undefined): u is UnitData & { faixasFreq: [number, number, number, number] } => !!u?.faixasFreq;

/**
 * Faixas de frequência do mês escolhido, somadas na rede. Se o mês ainda não tem (no começo do mês, quando ninguém tem 7 dias ativos),
 * usa o mês mais recente antes dele que tem, dizendo qual é.
 */
export function quadroDeFrequencia(month: string, unit: string | null, meses: MonthData[] = dashboardData): QuadroFrequencia | null {
  const candidatos = meses.filter((d) => d.month <= month).sort((a, b) => b.month.localeCompare(a.month));
  for (const d of candidatos) {
    const us = (unit ? d.units.filter((u) => u.name === unit) : d.units).filter(comFaixas);
    if (!us.length) continue;
    const faixas = [0, 1, 2, 3].map((i) => us.reduce((n, u) => n + (u.faixasFreq[i] ?? 0), 0));
    const visitas = us.reduce((n, u) => n + (u.freqVisitas ?? 0), 0);
    const semanas = us.reduce((n, u) => n + (u.freqSemanas ?? 0), 0);
    return {
      mes: d.month,
      ate: us.reduce((m, u) => (u.freqAte && u.freqAte > m ? u.freqAte : m), ""),
      faixas,
      media: semanas > 0 ? visitas / semanas : null,
      fora: us.reduce((n, u) => n + (u.freqFora ?? 0), 0),
      unidades: us.map((u) => ({ name: u.name, faixas: u.faixasFreq })),
      esperadas: unit ? 1 : d.units.length,
    };
  }
  return null;
}
