// Alunos ativos no fim de um mês, reconstruídos do histórico de contratos do EVO.
// Ativo no dia D = tem contrato que já começou até D, não foi cancelado até D e ainda não terminou em D.
// Contratos aqui são tuplas [início, fim, cancelamento, status, recorrente, trancamentos, plano, idPlano] (datas AAAA-MM-DD ou null);
// trancamentos = [[início, fim, desbloqueio antecipado]] (campo freezes do EVO); plano = nome do plano (sem espaços repetidos).
import { fetchAll } from "./evo.js";
import { UNIT_NAMES } from "./units.js";
import { FAIXAS_IDADE, faixaDeIdade, generoDe } from "./perfil.js";
import { saldoNoDia } from "./saldo.js";

export const ativoNoDia = (contratos, dia) =>
  contratos.some(([ini, fim, cancel]) => ini && ini <= dia && !(cancel && cancel <= dia) && fim && fim >= dia);

export const contarAtivos = (alunos, dia) => alunos.reduce((n, a) => n + (ativoNoDia(a.c, dia) ? 1 : 0), 0);

const dia10 = (x) => (x ? String(x).slice(0, 10) : null);

/** Nome do plano como os outros cartões agrupam (sem espaços repetidos); sem nome vira "Sem nome". */
export const nomePlano = (nome) => String(nome || "").trim().replace(/\s+/g, " ") || "Sem nome";

// g = gênero (0 fem, 1 masc, 2 outros) e n = nascimento: só em memória, para o perfil dos cancelamentos (nunca gravados).
export const resumoAluno = (m) => ({
  id: m.idMember,
  g: generoDe(m.gender),
  n: dia10(m.birthDate),
  c: (m.memberships || []).map((c) => [
    dia10(c.startDate), dia10(c.endDate), dia10(c.cancelDate), c.membershipStatus, Boolean(c.valueNextMonth),
    (c.freezes || []).map((z) => [dia10(z.startSuspend), dia10(z.endSuspend), dia10(z.unlockDate)]),
    nomePlano(c.name), c.idMembership ?? null,
  ]),
});

const trancadoNoDia = (trancamentos, dia) =>
  (trancamentos ?? []).some(([ini, fim, desbloqueio]) => ini && ini <= dia && fim && fim >= dia && !(desbloqueio && desbloqueio <= dia));

/**
 * Suspensos (contrato trancado) no dia D: alunos ativos em D cujo contrato vigente tem um trancamento cobrindo D.
 * Continuam contando nos ativos (o contrato segue valendo); o número sai à parte, como no EVO Insights.
 * Conferido com o status "suspended" do próprio EVO em 11/11/2026: Goiânia 2 × 2, Arniqueira 10 × 10.
 */
export const contarSuspensos = (alunos, dia) =>
  alunos.reduce((n, a) => n + (a.c.some(([ini, fim, cancel, , , tr]) => ini && ini <= dia && !(cancel && cancel <= dia) && fim && fim >= dia && trancadoNoDia(tr, dia)) ? 1 : 0), 0);

/** Último dia a considerar no mês: o último dia dele, ou hoje se o mês ainda está em andamento. */
export function diaDeCorte(ym, hoje) {
  const [y, m] = ym.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return hoje < ultimo ? hoje : ultimo;
}

/**
 * Último dia a considerar nas renovações: os contratos que vencem hoje ainda podem ser renovados hoje (a recorrência só renova no fim do dia),
 * então o mês em andamento vai até ontem. Em mês fechado é o último dia dele. Pode cair antes do dia 1 (hoje é dia 1): nada a contar ainda.
 */
export function diaDeCorteRenovacao(ym, hoje) {
  const [y, m] = ym.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return hoje <= ultimo ? diaAnterior(hoje) : ultimo;
}

/** Dia anterior a uma data AAAA-MM-DD. */
export function diaAnterior(dia) {
  const t = new Date(`${dia}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - 1);
  return t.toISOString().slice(0, 10);
}

/** Alunos distintos com algum contrato cancelado entre `de` e `ate` (inclusive). */
export const contarCancelados = (alunos, de, ate) =>
  alunos.reduce((n, a) => n + (a.c.some(([, , cancel]) => cancel && cancel >= de && cancel <= ate) ? 1 : 0), 0);

/**
 * Contratos de prazo fixo (sem cobrança recorrente) que terminam entre `de` e `ate` e não foram cancelados:
 * é o "a vencer" do painel de Renovações do EVO. Os recorrentes se renovam sozinhos todo mês e ficam de fora.
 */
export const contarAVencer = (alunos, de, ate) =>
  alunos.reduce((n, a) => n + a.c.filter(([, fim, cancel, , rec]) => fim && fim >= de && fim <= ate && !cancel && !rec).length, 0);

/** Números de um mês a partir do histórico de contratos: ativos no início e no fim, cancelados e contratos a vencer no mês. */
export function movimentoDoMes(alunos, ym, hoje) {
  const fim = diaDeCorte(ym, hoje);
  const fimRenov = diaDeCorteRenovacao(ym, hoje);
  const ini = `${ym}-01`;
  return { ativosFim: contarAtivos(alunos, fim), ativosIni: contarAtivos(alunos, diaAnterior(ini)), cancelados: contarCancelados(alunos, ini, fim), aVencer: contarAVencer(alunos, ini, fimRenov) };
}

const DIAS_POR_MES = 30.4375;
const diasEntre = (de, ate) => Math.round((new Date(`${ate}T00:00:00Z`) - new Date(`${de}T00:00:00Z`)) / 86400000);
const primeiroInicio = (a) => a.c.reduce((m, [ini]) => (ini && (!m || ini < m) ? ini : m), null);

/**
 * Fluxo de alunos no mês, fechando com ativosIni + entradas − saídas = ativosFim:
 *  - novos: não estavam ativos no início, estão no fim e o 1º contrato de sempre começou no mês;
 *  - retornos: idem, mas já tinham contrato antes (voltaram);
 *  - cancelados / vencidos: estavam ativos no início e não estão no fim, com cancelamento no mês ou sem (contrato acabou).
 * Permanência = média, em meses, do tempo desde o primeiro contrato dos alunos ativos no fim do mês.
 */
export function fluxoDoMes(alunos, ym, hoje) {
  const fim = diaDeCorte(ym, hoje);
  const ini = `${ym}-01`;
  const antes = diaAnterior(ini);
  let novos = 0, retornos = 0, cancelados = 0, vencidos = 0, somaDias = 0, ativos = 0;
  for (const a of alunos) {
    const noInicio = ativoNoDia(a.c, antes);
    const noFim = ativoNoDia(a.c, fim);
    const primeiro = primeiroInicio(a);
    if (!noInicio && noFim) (primeiro && primeiro >= ini ? novos++ : retornos++);
    if (noInicio && !noFim) (a.c.some(([, , cancel]) => cancel && cancel >= ini && cancel <= fim) ? cancelados++ : vencidos++);
    if (noFim && primeiro) { somaDias += Math.max(0, diasEntre(primeiro, fim)); ativos++; }
  }
  return {
    fluxoNovos: novos, fluxoRetornos: retornos, fluxoCancelados: cancelados, fluxoVencidos: vencidos,
    permanenciaMeses: ativos ? Math.round((somaDias / ativos / DIAS_POR_MES) * 10) / 10 : 0,
  };
}

/**
 * Perfil dos cancelamentos do mês: por gênero e por faixa de idade (no dia 1º do mês), [ativos no início, cancelados no mês].
 * Mesmas regras do churn do painel (cancelados ÷ ativos no início), então as somas batem com ativosIni e cancelados.
 */
export function cancelamentosPorPerfil(alunos, ym, hoje) {
  const fim = diaDeCorte(ym, hoje);
  const ini = `${ym}-01`;
  const antes = diaAnterior(ini);
  const g = [0, 1, 2].map(() => [0, 0]), i = Array.from({ length: FAIXAS_IDADE }, () => [0, 0]);
  for (const a of alunos) {
    const noInicio = ativoNoDia(a.c, antes);
    const cancelou = a.c.some(([, , cancel]) => cancel && cancel >= ini && cancel <= fim);
    if (!noInicio && !cancelou) continue;
    const gi = a.g ?? 2, ii = faixaDeIdade(a.n, ini);
    if (noInicio) { g[gi][0]++; i[ii][0]++; }
    if (cancelou) { g[gi][1]++; i[ii][1]++; }
  }
  return { g, i };
}

/** Quantos meses fechados entram no cancelamento por plano e quantos planos ficam gravados por unidade (o resto vai para "Demais planos"). */
export const MESES_POR_PLANO = 12;
const MAX_PLANOS_CANCEL = 40;

/** Mês AAAA-MM deslocado de `n` meses. */
const somarMeses = (ym, n) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

/**
 * Plano do aluno no dia: o contrato ativo naquele dia que começou por último (quem renovou antes do fim do contrato
 * fica no plano novo). Devolve a tupla do contrato ou null.
 */
const contratoNoDia = (contratos, dia) => contratos
  .filter(([ini, fim, cancel]) => ini && ini <= dia && !(cancel && cancel <= dia) && fim && fim >= dia)
  .reduce((m, c) => (!m || c[0] > m[0] || (c[0] === m[0] && c[1] > m[1]) ? c : m), null);

/**
 * Cancelamento e tempo de casa por plano nos últimos `nMeses` meses FECHADOS antes de `hoje`, com as regras do churn do painel:
 *  - ativos no início: em cada mês, quem estava ativo no dia anterior ao dia 1º conta no plano do contrato vigente naquele dia;
 *  - cancelados: em cada mês, quem teve contrato cancelado no mês conta no plano do primeiro contrato cancelado (mesmo sem estar ativo no início);
 *  - tempo de casa: dias desde o primeiro contrato de sempre até esse cancelamento.
 * Somando os planos, cada mês bate com ativosIni e cancelados do movimento do mês. A taxa do plano (cancelados ÷ soma dos ativos no início)
 * é a média mensal do período, comparável ao churn. `tipoDe(nome, idPlano)` dá o tipo do contrato (WG Local, Promoções...).
 * LTV: para cada cancelado cujo plano tem mensalidade de tabela (`mensalidadeDe(idPlano)`), mensalidade × meses de casa.
 * Grava [nome, tipo, soma dos ativos no início, cancelados, soma dos dias de casa, soma do LTV, cancelados com LTV] por plano e o mesmo por tipo (completo, para a rede).
 */
export function cancelamentosPorPlano(alunos, hoje, tipoDe, nMeses = MESES_POR_PLANO, mensalidadeDe = () => null) {
  const ate = somarMeses(hoje.slice(0, 7), -1);
  const de = somarMeses(ate, -(nMeses - 1));
  const porPlano = new Map(); // nome -> [tipo, base, cancelados, dias, somaLtv, comLtv]
  const linha = (c) => {
    const nome = c[6] ?? "Sem nome";
    let l = porPlano.get(nome);
    if (!l) porPlano.set(nome, (l = [tipoDe(nome, c[7] ?? null), 0, 0, 0, 0, 0]));
    return l;
  };
  for (let k = 0; k < nMeses; k++) {
    const ym = somarMeses(de, k);
    const ini = `${ym}-01`;
    const fim = diaDeCorte(ym, hoje);
    const antes = diaAnterior(ini);
    for (const a of alunos) {
      const vigente = contratoNoDia(a.c, antes);
      if (vigente) linha(vigente)[1]++;
      const cancelado = a.c.filter(([, , cancel]) => cancel && cancel >= ini && cancel <= fim).reduce((m, c) => (!m || c[2] < m[2] ? c : m), null);
      if (cancelado) {
        const l = linha(cancelado);
        l[2]++;
        const primeiro = primeiroInicio(a);
        if (primeiro) {
          const dias = Math.max(0, diasEntre(primeiro, cancelado[2]));
          l[3] += dias;
          const mensal = mensalidadeDe(cancelado[7] ?? null);
          if (mensal != null) { l[4] += (mensal * dias) / DIAS_POR_MES; l[5]++; }
        }
      }
    }
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  const todos = [...porPlano].map(([nome, [tipo, base, canc, dias, ltv, com]]) => [nome, tipo, base, canc, dias, r2(ltv), com])
    .sort((a, b) => b[2] - a[2] || b[3] - a[3] || a[0].localeCompare(b[0], "pt-BR"));
  const planos = todos.slice(0, MAX_PLANOS_CANCEL);
  const resto = todos.slice(MAX_PLANOS_CANCEL);
  if (resto.length) planos.push(["Demais planos", null, ...[2, 3, 4, 5, 6].map((i) => r2(resto.reduce((s, p) => s + p[i], 0)))]);
  const porTipo = new Map();
  for (const [, tipo, ...valores] of todos) {
    const t = porTipo.get(tipo) ?? [0, 0, 0, 0, 0];
    porTipo.set(tipo, t.map((x, i) => r2(x + valores[i])));
  }
  const tipos = [...porTipo].map(([tipo, v]) => [tipo, ...v]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
  return { de, ate, meses: nMeses, planos, tipos };
}

/** Quantas safras (meses de entrada) ficam gravadas e até quantos meses de casa cada uma é acompanhada. */
export const SAFRAS = 24;
export const MESES_DE_CASA = 12;
/** Tipos de contrato que não abrem safra: quem só comprou diária ou fez aula experimental não "entrou" na academia. */
export const TIPOS_FORA_DA_SAFRA = ["Diárias", "Free pass e experimental"];

const ultimoDiaDoMes = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/**
 * Retenção por safra de entrada, nos meses fechados antes de `hoje`.
 * Safra do aluno = mês do primeiro contrato dele que não é diária, free pass ou experimental (`tipoDe(nome, idPlano)` dá o tipo).
 * Para cada safra das `nSafras` últimas: quantos entraram e quantos estavam ativos no último dia do mês de entrada (k = 0) e de cada um dos
 * `nMeses` meses seguintes já fechados (k = 1, 2...), pela mesma regra dos ativos do painel. Quem saiu e voltou conta como ativo de novo.
 * Grava { ate, linhas: [[AAAA-MM, entraram, [ativos em k = 0, 1, ...]]] }, da safra mais antiga para a mais nova.
 */
export function safrasDeEntrada(alunos, hoje, tipoDe, nSafras = SAFRAS, nMeses = MESES_DE_CASA) {
  const ate = somarMeses(hoje.slice(0, 7), -1);
  const de = somarMeses(ate, -(nSafras - 1));
  const safras = new Map();
  for (let k = 0; k < nSafras; k++) safras.set(somarMeses(de, k), []);
  const fora = new Set(TIPOS_FORA_DA_SAFRA);
  for (const a of alunos) {
    let inicio = null;
    for (const c of a.c) if (c[0] && (!inicio || c[0] < inicio) && !fora.has(tipoDe(c[6] ?? "", c[7] ?? null))) inicio = c[0];
    const lista = inicio && safras.get(inicio.slice(0, 7));
    if (lista) lista.push(a);
  }
  const linhas = [];
  for (const [ym, lista] of safras) {
    const ativos = [];
    for (let k = 0; k <= nMeses; k++) {
      const mes = somarMeses(ym, k);
      if (mes > ate) break;
      const dia = ultimoDiaDoMes(mes);
      ativos.push(lista.reduce((n, a) => n + (ativoNoDia(a.c, dia) ? 1 : 0), 0));
    }
    linhas.push([ym, lista.length, ativos]);
  }
  return { ate, linhas };
}

/** Saldo devedor em aberto no último dia do mês (ou hoje), com a parte de quem era aluno ativo naquele dia. */
export function saldoDoMes(alunos, titulos, ym, hoje) {
  const dia = diaDeCorte(ym, hoje);
  return saldoNoDia(titulos, dia, new Set(alunos.filter((a) => ativoNoDia(a.c, dia)).map((a) => a.id)));
}

/**
 * Baixa os alunos de uma unidade (ou usa `membros` já baixados) e calcula o movimento de cada mês pedido.
 * Com `titulos` (saldo devedor, de server/saldo.js), grava também o saldo devedor em aberto no fim de cada mês.
 */
export async function ativosDaUnidade(idBranch, meses, hoje, membros = null, titulos = null) {
  const alunos = (membros ?? (await fetchAll(`/members?idBranch=${idBranch}`))).map(resumoAluno);
  return Object.fromEntries(meses.map((ym) => [ym, {
    ...movimentoDoMes(alunos, ym, hoje), ...fluxoDoMes(alunos, ym, hoje),
    suspensosFim: contarSuspensos(alunos, diaDeCorte(ym, hoje)), cancelPerfil: cancelamentosPorPerfil(alunos, ym, hoje),
    ...(titulos ? { saldoDevedor: saldoDoMes(alunos, titulos, ym, hoje) } : {}),
  }]));
}

export const UNIDADES = UNIT_NAMES;
