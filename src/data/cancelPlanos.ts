import { dashboardData, type CancelPlanos } from "@/data/dashboardData";

/** Dias por mês na conta do tempo de casa (a mesma da permanência média, server/ativos.js). */
const DIAS_POR_MES = 30.4375;
/** Quantos planos aparecem numa unidade; os demais se juntam em "Demais planos". */
export const MAX_LINHAS_PLANOS = 12;

export interface LinhaPlano {
  rotulo: string;
  /** Soma dos ativos no início de cada mês do período (aluno-mês). */
  base: number;
  canc: number;
  /** Taxa média mensal (%): cancelados ÷ base. null sem base (plano só de quem entrou e saiu no mês, como diárias). */
  t: number | null;
  /** Tempo de casa médio de quem cancelou, em meses. */
  casa: number | null;
  dias: number;
}

export interface QuadroPlanos { de: string; ate: string; meses: number; unidades: number; esperadas?: number; linhas: LinhaPlano[]; geral: LinhaPlano }

const linha = (rotulo: string, base: number, canc: number, dias: number): LinhaPlano => ({
  rotulo, base, canc, dias,
  t: base > 0 ? (canc / base) * 100 : null,
  casa: canc > 0 ? dias / canc / DIAS_POR_MES : null,
});

/**
 * Junta as fotos de cancelamento por plano: numa unidade, os planos pelo nome (os maiores e o resto em "Demais planos");
 * na rede, por tipo de contrato, somando as unidades. Período: do início mais antigo ao fim mais recente das fotos.
 */
export function quadroDePlanos(fotos: CancelPlanos[], porTipo: boolean): QuadroPlanos | null {
  if (!fotos.length) return null;
  const soma = new Map<string, [number, number, number]>();
  const somar = (k: string, b: number, c: number, d: number) => {
    const v = soma.get(k) ?? [0, 0, 0];
    soma.set(k, [v[0] + b, v[1] + c, v[2] + d]);
  };
  for (const f of fotos) {
    if (porTipo) for (const [tipo, b, c, d] of f.tipos) somar(tipo, b, c, d);
    else for (const [nome, , b, c, d] of f.planos) somar(nome, b, c, d);
  }
  const todas = [...soma].map(([k, [b, c, d]]) => linha(k, b, c, d)).filter((l) => l.base > 0 || l.canc > 0);
  const demais = todas.filter((l) => l.rotulo === "Demais planos");
  const ordenadas = todas.filter((l) => l.rotulo !== "Demais planos").sort((a, b) => b.base - a.base || b.canc - a.canc);
  const topo = porTipo ? ordenadas : ordenadas.slice(0, MAX_LINHAS_PLANOS);
  const resto = [...(porTipo ? [] : ordenadas.slice(MAX_LINHAS_PLANOS)), ...demais];
  const linhas = resto.length
    ? [...topo, linha("Demais planos", ...([0, 1, 2].map((i) => resto.reduce((s, l) => s + [l.base, l.canc, l.dias][i], 0)) as [number, number, number]))]
    : topo;
  const geral = linha("Geral", ...([0, 1, 2].map((i) => todas.reduce((s, l) => s + [l.base, l.canc, l.dias][i], 0)) as [number, number, number]));
  return {
    de: fotos.reduce((m, f) => (f.de < m ? f.de : m), fotos[0].de),
    ate: fotos.reduce((m, f) => (f.ate > m ? f.ate : m), fotos[0].ate),
    meses: Math.max(...fotos.map((f) => f.meses)),
    unidades: fotos.length,
    linhas,
    geral,
  };
}

/** Foto mais recente do cancelamento por plano de cada unidade (vale para qualquer mês escolhido: o período é sempre os 12 meses fechados). */
export function cancelPlanosMaisRecente(unit: string | null, nomes: string[]): QuadroPlanos | null {
  const fotos: CancelPlanos[] = [];
  for (const nome of unit ? [unit] : nomes) {
    for (const d of [...dashboardData].reverse()) {
      const u = d.units.find((x) => x.name === nome);
      if (u?.cancelPlanos) { fotos.push(u.cancelPlanos); break; }
    }
  }
  const q = quadroDePlanos(fotos, !unit);
  return q && { ...q, esperadas: unit ? 1 : nomes.length };
}
