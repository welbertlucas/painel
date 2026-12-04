// Base de alunos projetada para o fim do mês em andamento, a partir do histórico de contratos (server/ativos.js, resumoAluno).
// Conta: ativos hoje + entradas esperadas − cancelamentos esperados − vencimentos esperados = ativos no fim do mês.
// Cada parte repete o que aconteceu nos mesmos dias (de amanhã ao fim do mês) dos 3 meses anteriores: as entradas em número (média),
// os cancelamentos e vencimentos como parte da base (somados os 3 meses), aplicada aos ativos de hoje.
// Os vencimentos também saem do histórico, como os cancelamentos, e não da lista de quem ainda não renovou: o resumo de contratos
// (resumoAluno) não guarda a data da venda da renovação, e sem ela o "ainda não renovado" de um dia passado não dá para refazer.
// Assim a mesma conta pode ser refeita nos meses fechados para medir o erro.
// Só contagens: os alunos ficam em memória.
import { ativoNoDia } from "./ativos.js";

/** Quantos meses anteriores formam a base da conta e quantos meses fechados entram no acerto. */
export const MESES_BASE = 3;
export const MESES_ACERTO = 6;

const ultimoDia = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const mesAnterior = (ym, k) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 - k, 1)).toISOString().slice(0, 7);
};
/** O dia `n` do mês (num mês mais curto, o último dia). */
const diaDoMes = (ym, n) => {
  const u = ultimoDia(ym);
  const d = `${ym}-${String(n).padStart(2, "0")}`;
  return d > u ? u : d;
};

/**
 * Movimento entre o corte (dia `n` do mês) e o último dia do mês: base (ativos no corte), fim (ativos no último dia), entradas (não estavam
 * no corte e estão no fim), cancelados e vencidos (estavam no corte e não estão no fim, com ou sem cancelamento depois do corte).
 * Fecha sempre: base + entradas − cancelados − vencidos = fim.
 */
export function movimentoAteOFim(alunos, ym, n) {
  const corte = diaDoMes(ym, n), fim = ultimoDia(ym);
  const r = { base: 0, fim: 0, entradas: 0, cancelados: 0, vencidos: 0 };
  for (const a of alunos) {
    const noCorte = ativoNoDia(a.c, corte), noFim = ativoNoDia(a.c, fim);
    if (noCorte) r.base++;
    if (noFim) r.fim++;
    if (!noCorte && noFim) r.entradas++;
    if (noCorte && !noFim) (a.c.some(([, , c]) => c && c > corte && c <= fim) ? r.cancelados++ : r.vencidos++);
  }
  return r;
}

/** Projeção do mês `ym` feita no dia `n` (os ativos são os do dia `n`), com os mesmos dias dos `nMeses` meses anteriores. */
export function projetarBase(alunos, ym, n, nMeses = MESES_BASE) {
  const agora = movimentoAteOFim(alunos, ym, n);
  const hist = Array.from({ length: nMeses }, (_, k) => movimentoAteOFim(alunos, mesAnterior(ym, k + 1), n));
  const soma = (f) => hist.reduce((s, h) => s + f(h), 0);
  const base = soma((h) => h.base);
  const entradas = soma((h) => h.entradas) / nMeses;
  const cancelados = base ? agora.base * (soma((h) => h.cancelados) / base) : 0;
  const vencidos = base ? agora.base * (soma((h) => h.vencidos) / base) : 0;
  return { ativosHoje: agora.base, entradas, cancelados, vencidos, fim: agora.base + entradas - cancelados - vencidos, real: agora.fim };
}

const r1 = (x) => Math.round(x * 10) / 10;

/**
 * Projeção do mês em andamento na madrugada de `hoje` (o corte é hoje, o mesmo dia dos ativos do painel) e o acerto da mesma conta nos
 * `MESES_ACERTO` meses fechados, feita no mesmo dia do mês: [mês, projetado, ativos no fim]. Vai para o campo `baseProjetada` da unidade.
 */
export function baseProjetadaDoMes(alunos, hoje) {
  const ym = hoje.slice(0, 7), n = Number(hoje.slice(8, 10));
  const p = projetarBase(alunos, ym, n);
  const acerto = Array.from({ length: MESES_ACERTO }, (_, k) => mesAnterior(ym, k + 1)).map((m) => {
    const q = projetarBase(alunos, m, n);
    return [m, r1(q.fim), q.real];
  });
  return { em: hoje, ativosHoje: p.ativosHoje, entradas: r1(p.entradas), cancelados: r1(p.cancelados), vencidos: r1(p.vencidos), acerto };
}
