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
  /** LTV médio de quem cancelou: mensalidade de tabela × meses de casa. null sem mensalidade conhecida ou em carga antiga. */
  ltv: number | null;
  somaLtv: number;
  comLtv: number;
}

export interface QuadroPlanos { de: string; ate: string; meses: number; unidades: number; esperadas?: number; linhas: LinhaPlano[]; geral: LinhaPlano }

type Somas = [base: number, canc: number, dias: number, somaLtv: number, comLtv: number];
const linha = (rotulo: string, [base, canc, dias, somaLtv, comLtv]: Somas): LinhaPlano => ({
  rotulo, base, canc, dias, somaLtv, comLtv,
  t: base > 0 ? (canc / base) * 100 : null,
  casa: canc > 0 ? dias / canc / DIAS_POR_MES : null,
  ltv: comLtv > 0 ? somaLtv / comLtv : null,
});
const juntar = (ls: LinhaPlano[]) => ls.reduce<Somas>((s, l) => [s[0] + l.base, s[1] + l.canc, s[2] + l.dias, s[3] + l.somaLtv, s[4] + l.comLtv], [0, 0, 0, 0, 0]);

/**
 * Junta as fotos de cancelamento por plano: numa unidade, os planos pelo nome (os maiores e o resto em "Demais planos");
 * na rede, por tipo de contrato, somando as unidades. Período: do início mais antigo ao fim mais recente das fotos.
 */
export function quadroDePlanos(fotos: CancelPlanos[], porTipo: boolean): QuadroPlanos | null {
  if (!fotos.length) return null;
  const soma = new Map<string, Somas>();
  // Sem os números do LTV em alguma unidade (carga antiga), a média sairia só das outras: melhor não mostrar.
  const temLtv = fotos.every((f) => (porTipo ? f.tipos.every((t) => t.length > 4) : f.planos.every((p) => p.length > 5)));
  const somar = (k: string, b: number, c: number, d: number, l = 0, n = 0) => {
    const v = soma.get(k) ?? [0, 0, 0, 0, 0];
    soma.set(k, [v[0] + b, v[1] + c, v[2] + d, v[3] + (temLtv ? l : 0), v[4] + (temLtv ? n : 0)]);
  };
  for (const f of fotos) {
    if (porTipo) for (const [tipo, b, c, d, l, n] of f.tipos) somar(tipo, b, c, d, l, n);
    else for (const [nome, , b, c, d, l, n] of f.planos) somar(nome, b, c, d, l, n);
  }
  const todas = [...soma].map(([k, v]) => linha(k, v)).filter((l) => l.base > 0 || l.canc > 0);
  const demais = todas.filter((l) => l.rotulo === "Demais planos");
  const ordenadas = todas.filter((l) => l.rotulo !== "Demais planos").sort((a, b) => b.base - a.base || b.canc - a.canc);
  const topo = porTipo ? ordenadas : ordenadas.slice(0, MAX_LINHAS_PLANOS);
  const resto = [...(porTipo ? [] : ordenadas.slice(MAX_LINHAS_PLANOS)), ...demais];
  const linhas = resto.length
    ? [...topo, linha("Demais planos", juntar(resto))]
    : topo;
  const geral = linha("Geral", juntar(todas));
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
