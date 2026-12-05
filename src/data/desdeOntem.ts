import { taxaRenovacao, totalDeVendas, type FotoOntem, type UnitData } from "@/data/dashboardData";

/** O que entrou no dia (números que se acumulam no mês): hoje menos a foto de ontem; null quando a foto não tem o número. */
export interface DoDia {
  faturamento: number | null;
  recebimento: number | null;
  vendasOnline: number | null;
  cancelados: number | null;
  conversoes: number | null;
  oportunidades: number | null;
}

export type ChaveNivel = "inadimplencia" | "ativos" | "cartoes" | "renovacao";
export interface Nivel {
  chave: ChaveNivel;
  rotulo: string;
  antes: number;
  agora: number;
  /** Melhorou, piorou ou ficou igual (comparando os valores como aparecem na tela). */
  situacao: "melhorou" | "piorou" | "igual";
  taxa: boolean;
}

export interface QuadroDesdeOntem {
  /** O dia que ficou para trás (o "ontem" dos números). */
  dia: string;
  doDia: DoDia;
  niveis: Nivel[];
  unidades: number;
  esperadas: number;
}

const soma = (us: UnitData[], f: (u: UnitData) => number | undefined) => us.reduce((n, u) => n + (f(u) ?? 0), 0);
/** Só soma se todas as unidades têm o número na foto de ontem. */
const somaOntem = (us: UnitData[], f: (o: FotoOntem) => number | undefined) => (us.every((u) => typeof f(u.ontem!) === "number") ? soma(us, (u) => f(u.ontem!)) : null);
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Faturamento de ontem pela mesma conta do painel (Total de Vendas; sem as vendas lidas, os títulos). null se as duas pontas não usam a mesma conta. */
function faturamentoOntem(us: UnitData[]): number | null {
  let s = 0;
  for (const u of us) {
    const o = u.ontem!;
    const tv = totalDeVendas(o);
    const ontemVendas = tv !== null && (tv > 0 || !o.faturamento);
    const hojeVendas = u.faturamentoTitulos !== undefined;
    if (ontemVendas !== hojeVendas) return null;
    const v = ontemVendas ? tv : o.faturamento;
    if (typeof v !== "number") return null;
    s += v;
  }
  return s;
}

function nivel(chave: ChaveNivel, rotulo: string, antes: number | null, agora: number, maiorEhMelhor: boolean, taxa: boolean): Nivel | null {
  if (antes === null) return null;
  const a = taxa ? r1(antes) : antes, b = taxa ? r1(agora) : agora;
  const situacao = a === b ? "igual" : (b > a) === maiorEhMelhor ? "melhorou" : "piorou";
  return { chave, rotulo, antes: a, agora: b, situacao, taxa };
}

/**
 * "Desde ontem" do Overview, somando as unidades vistas que têm a foto de ontem: o que entrou no dia e os números que sobem e descem
 * (inadimplência, alunos ativos, cartões recusados em aberto e renovação). Números que só se acumulam no mês (churn, faturamento)
 * não viram "piorou": o que importa neles é quanto entrou no dia.
 */
export function quadroDesdeOntem(units: UnitData[]): QuadroDesdeOntem | null {
  const us = units.filter((u) => !!u.ontem);
  if (!us.length) return null;
  const dia = us.reduce((m, u) => (u.ontem!.dia > m ? u.ontem!.dia : m), "");
  const usadas = us.filter((u) => u.ontem!.dia === dia);
  const menos = (hoje: number, ontem: number | null) => (ontem === null ? null : hoje - ontem);
  const fatOntem = faturamentoOntem(usadas);
  const doDia: DoDia = {
    faturamento: menos(soma(usadas, (u) => u.faturamento), fatOntem),
    recebimento: menos(soma(usadas, (u) => u.recebimento), somaOntem(usadas, (o) => o.recebimento)),
    vendasOnline: menos(soma(usadas, (u) => u.vendasOnline), somaOntem(usadas, (o) => o.vendasOnline)),
    cancelados: menos(soma(usadas, (u) => u.cancelados), somaOntem(usadas, (o) => o.cancelados)),
    conversoes: menos(soma(usadas, (u) => u.conversoes), somaOntem(usadas, (o) => o.conversoes)),
    oportunidades: menos(soma(usadas, (u) => u.oportunidades), somaOntem(usadas, (o) => o.oportunidades)),
  };
  // Inadimplência pela mesma conta do cartão do Overview: inadimplentes somados sobre pagantes somados.
  const pagHoje = soma(usadas, (u) => u.pagantes), pagOntem = somaOntem(usadas, (o) => o.pagantes);
  const inadOntem = somaOntem(usadas, (o) => o.inadimplentes);
  const vencOntem = somaOntem(usadas, (o) => o.aVencer), naoRenOntem = somaOntem(usadas, (o) => o.naoRenovados);
  const niveis = [
    pagHoje > 0 && pagOntem ? nivel("inadimplencia", "Inadimplência", inadOntem === null ? null : (inadOntem / pagOntem) * 100, (soma(usadas, (u) => u.inadimplentes) / pagHoje) * 100, false, true) : null,
    nivel("ativos", "Alunos ativos", usadas.every((u) => u.ativosFim !== undefined) ? somaOntem(usadas, (o) => o.ativosFim) : null, soma(usadas, (u) => u.ativosFim), true, false),
    nivel("cartoes", "Cartões recusados em aberto", usadas.every((u) => u.cobrancas) ? somaOntem(usadas, (o) => o.cartaoAbertas) : null, soma(usadas, (u) => u.cobrancas?.abertas), false, false),
    vencOntem && naoRenOntem !== null && soma(usadas, (u) => u.aVencer) > 0
      ? nivel("renovacao", "Renovação", taxaRenovacao(vencOntem, naoRenOntem), taxaRenovacao(soma(usadas, (u) => u.aVencer), soma(usadas, (u) => u.naoRenovados)), true, true) : null,
  ].filter((n): n is Nivel => n !== null);
  return { dia, doDia, niveis, unidades: usadas.length, esperadas: units.length };
}
