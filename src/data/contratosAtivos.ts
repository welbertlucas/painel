import { type UnitData } from "@/data/dashboardData";

/** `alunos`: pessoas distintas com contrato ativo nesse grupo (um aluno com dois contratos conta uma vez); ausente nas fotos antigas. */
export interface Fatia { n: number; pct: number; alunos?: number }
/**
 * Contratos ativos de uma unidade (ou da rede) em fatias.
 * Local (planos que liberam até 9 unidades) + rede (10 ou mais; nas unidades Pro, todos) + WG 30 + outros (diárias, free pass, promoções, aquática)
 * somam 100% dos contratos; especiais/VIP e personal são recortes dentro deles. Todo percentual é sobre o total de contratos ativos.
 * `wg30` e `outros` só existem nas fotos de 10/12/2026 em diante; nas antigas ficam nulos e Local + Rede somam 100%.
 */
export interface ContratosView { total: number; alunos?: number; especiais: Fatia; personal: Fatia; local: Fatia; rede: Fatia; wg30: Fatia | null; outros: Fatia | null }

type Campos = Pick<UnitData, "contratosAtivos" | "contratosEspeciais" | "contratosPersonal" | "contratosLocal" | "contratosParcial" | "contratosRede"> & Partial<Pick<UnitData, "contratosWg30" | "contratosOutros" | "alunosAtivos" | "alunosGrupos">>;

const fatia = (n: number | undefined, total: number, alunos?: number): Fatia => ({ n: n ?? 0, pct: total ? ((n ?? 0) / total) * 100 : 0, ...(alunos !== undefined ? { alunos } : {}) });

/**
 * Plano local da unidade. Fotos antigas separavam "2 a 9 unidades" (contratosParcial), e aí local + parcial + rede
 * fecham o total. Nas fotos novas isso já está no local, mas o campo antigo pode ter ficado gravado no mês: se
 * local + rede já fecham o total, o parcial é sobra da foto antiga e não entra (senão o local passa de 100%).
 */
const localDe = (u: Campos) => {
  const local = u.contratosLocal ?? 0, parcial = u.contratosParcial ?? 0;
  return parcial && local + parcial + (u.contratosRede ?? 0) === (u.contratosAtivos ?? 0) ? local + parcial : local;
};

export function contratosView(u: Campos): ContratosView | null {
  const total = u.contratosAtivos ?? 0;
  if (!total) return null;
  const a = u.alunosGrupos;
  return {
    total,
    ...(u.alunosAtivos !== undefined ? { alunos: u.alunosAtivos } : {}),
    especiais: fatia(u.contratosEspeciais, total, a?.especiais),
    personal: fatia(u.contratosPersonal, total, a?.personal),
    local: fatia(localDe(u), total, a?.local),
    rede: fatia(u.contratosRede, total, a?.rede),
    wg30: u.contratosWg30 === undefined ? null : fatia(u.contratosWg30, total, a?.wg30),
    outros: u.contratosOutros === undefined ? null : fatia(u.contratosOutros, total, a?.outros),
  };
}

/** Soma das unidades que têm a contagem. */
export function somaContratos(units: Campos[]): ContratosView | null {
  const com = units.filter((u) => (u.contratosAtivos ?? 0) > 0);
  const soma = (k: Exclude<keyof Campos, "alunosGrupos">) => com.reduce((s, u) => s + (u[k] ?? 0), 0);
  // WG 30 e outros só somam quando todas as unidades já têm a contagem nova (senão o total não fecha).
  const novo = com.every((u) => u.contratosWg30 !== undefined);
  const comAlunos = com.every((u) => u.alunosGrupos !== undefined && u.alunosAtivos !== undefined);
  const grupo = (k: "local" | "rede" | "wg30" | "outros" | "especiais" | "personal") => com.reduce((t, u) => t + (u.alunosGrupos?.[k] ?? 0), 0);
  return contratosView({
    contratosAtivos: soma("contratosAtivos"), contratosEspeciais: soma("contratosEspeciais"), contratosPersonal: soma("contratosPersonal"),
    contratosLocal: com.reduce((s, u) => s + localDe(u), 0), contratosRede: soma("contratosRede"),
    ...(comAlunos ? { alunosAtivos: soma("alunosAtivos"), alunosGrupos: { local: grupo("local"), rede: grupo("rede"), wg30: grupo("wg30"), outros: grupo("outros"), especiais: grupo("especiais"), personal: grupo("personal") } } : {}),
    ...(novo ? { contratosWg30: soma("contratosWg30"), contratosOutros: soma("contratosOutros") } : {}),
  });
}

export const pctTexto = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

/**
 * Contratos ativos por plano, do maior para o menor. Com `foco`, só o plano daquela unidade; sem, a rede
 * (planos de mesmo nome somam entre unidades). `total` é o de contratos ativos das unidades usadas, para o percentual.
 */
export function planosDeContratos(units: Pick<UnitData, "name" | "contratosAtivos" | "contratosPlanos" | "alunosPlanos">[], foco: string | null = null): { planos: [string, number][]; total: number; alunos: Map<string, number> | null } | null {
  const usadas = (foco ? units.filter((u) => u.name === foco) : units).filter((u) => u.contratosPlanos && u.contratosPlanos.length > 0);
  if (usadas.length === 0) return null;
  const por = new Map<string, number>();
  for (const u of usadas) for (const [nome, q] of u.contratosPlanos ?? []) por.set(nome, (por.get(nome) ?? 0) + q);
  const planos = [...por].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
  // Alunos distintos por plano: só quando todas as unidades usadas já têm a contagem (fotos antigas não têm).
  let alunos: Map<string, number> | null = null;
  if (usadas.every((u) => u.alunosPlanos)) {
    alunos = new Map();
    for (const u of usadas) for (const [nome, q] of u.alunosPlanos ?? []) alunos.set(nome, (alunos.get(nome) ?? 0) + q);
  }
  return { planos, total: usadas.reduce((s, u) => s + (u.contratosAtivos ?? 0), 0), alunos };
}

/** Linha de um tipo de plano: cobranças e valor pagos no mês e o detalhe por forma de pagamento (da maior para a menor). */
export interface PagamentoDoTipo { tipo: string; cobrancas: number; valor: number; formas: { forma: string; cobrancas: number; valor: number }[] }

/**
 * Cobranças pagas no mês por tipo de plano e forma de pagamento, somando as unidades (ou só a do `foco`). Ordena o WG 30 primeiro,
 * depois pelo valor. Nulo se nenhuma unidade tem o dado (meses de antes de 10/12/2026). Só totais: nenhum dado de aluno.
 */
export function pagamentosPorPlano(units: Pick<UnitData, "name" | "pagamentosPorTipo">[], foco: string | null = null): PagamentoDoTipo[] | null {
  const usadas = (foco ? units.filter((u) => u.name === foco) : units).filter((u) => u.pagamentosPorTipo);
  if (usadas.length === 0) return null;
  const por = new Map<string, Map<string, [number, number]>>();
  for (const u of usadas) for (const [tipo, formas] of Object.entries(u.pagamentosPorTipo ?? {})) {
    const t = por.get(tipo) ?? new Map<string, [number, number]>();
    for (const [forma, [q, v]] of Object.entries(formas)) { const a = t.get(forma) ?? [0, 0]; t.set(forma, [a[0] + q, a[1] + v]); }
    por.set(tipo, t);
  }
  const linhas = [...por].map(([tipo, formas]) => {
    const l = [...formas].map(([forma, [cobrancas, valor]]) => ({ forma, cobrancas, valor: Math.round(valor * 100) / 100 })).sort((a, b) => b.cobrancas - a.cobrancas || b.valor - a.valor);
    return { tipo, cobrancas: l.reduce((s, f) => s + f.cobrancas, 0), valor: Math.round(l.reduce((s, f) => s + f.valor, 0) * 100) / 100, formas: l };
  });
  return linhas.sort((a, b) => (a.tipo === "WG 30" ? -1 : b.tipo === "WG 30" ? 1 : b.valor - a.valor));
}
