// Quanto foi recebido no mês por forma de pagamento (EVO /receivables pela data de recebimento), por unidade.
// Mesma base do recebimento do painel (entrouNoCaixa em evo.js), valor pago (ammountPaid). As notas fiscais seguem a data do pagamento.
import { caminhoDoCaixa, entrouNoCaixa, evoGet, hojeBR, live } from "./evo.js";

const PAGE = 1000; // a rota aceita páginas de 1.000 (bem menos chamadas que as de 100)

export const NOMES_FORMA = {
  "Credit card": "Cartão de crédito",
  "Debit card": "Cartão de débito",
  Deposit: "Pix e depósito",
  Pix: "Pix e depósito",
  Cash: "Dinheiro",
  "Bank slip": "Boleto",
  Check: "Cheque",
  "Sales credit": "Crédito de venda",
};

const round2 = (n) => Math.round(n * 100) / 100;

/** Soma o valor pago por forma de pagamento (nome em português; formas sem tradução ficam como vieram). */
export function somarFormas(titulos) {
  const out = {};
  for (const r of titulos) {
    if (r.cancellationDate || !(r.ammountPaid > 0)) continue;
    const bruto = r.paymentType?.name ?? "Não informada";
    const nome = NOMES_FORMA[bruto] ?? bruto;
    out[nome] = (out[nome] ?? 0) + r.ammountPaid;
  }
  for (const k of Object.keys(out)) out[k] = round2(out[k]);
  return out;
}

/**
 * Cobranças pagas por tipo de plano e forma de pagamento: { "WG 30": { "Cartão de crédito": [cobranças, valor], "Pix e depósito": [...] } }.
 * `tipoDaVenda` é o mapa idSale → tipo do plano (tipoPorVenda); cobrança de venda que não está no mapa vai para "Sem plano identificado".
 * Só totais: nada de aluno.
 */
export function somarFormasPorTipo(titulos, tipoDaVenda, semPlano = "Sem plano identificado") {
  const out = {};
  for (const r of titulos) {
    if (r.cancellationDate || !(r.ammountPaid > 0)) continue;
    const tipo = tipoDaVenda.get(r.idSale) ?? semPlano;
    const bruto = r.paymentType?.name ?? "Não informada";
    const forma = NOMES_FORMA[bruto] ?? bruto;
    const o = ((out[tipo] ??= {})[forma] ??= [0, 0]);
    o[0] += 1;
    o[1] += r.ammountPaid;
  }
  for (const t of Object.values(out)) for (const f of Object.keys(t)) t[f][1] = round2(t[f][1]);
  return out;
}

/** Soma o valor pago em cartão (crédito e débito) por bandeira (Visa, Mastercard, Elo...). */
export const somarBandeiras = (titulos) => somarCartaoPor(titulos, "cardFlag");
/** Soma o valor pago em cartão (crédito e débito) por adquirente / gateway (Stone, Rede, Cielo...). */
export const somarGateways = (titulos) => somarCartaoPor(titulos, "cardAcquirer");

function somarCartaoPor(titulos, campo) {
  const out = {};
  for (const r of titulos) {
    if (r.cancellationDate || !(r.ammountPaid > 0) || !/card/i.test(r.paymentType?.name ?? "")) continue;
    const nome = r[campo]?.trim() || "Não informada";
    out[nome] = (out[nome] ?? 0) + r.ammountPaid;
  }
  for (const k of Object.keys(out)) out[k] = round2(out[k]);
  return out;
}

/**
 * Por gateway (adquirente), no cartão (crédito e débito): [quantidade de cobranças pagas, taxa em reais, quantas cobranças têm taxa registrada,
 * valor bruto passado no cartão]. O EVO guarda em `fees` o PERCENTUAL da taxa de cada cobrança (conferido em 23/11/2026: ammountPaid =
 * ammount × (1 − fees/100)); a taxa em reais é ammount × fees/100. Antes desse dia somávamos os percentuais como se fossem reais (3 números);
 * os meses gravados assim são lidos pela tela como média simples dos percentuais. Só totais: nada de aluno.
 */
export function somarGatewaysDet(titulos) {
  const out = {};
  for (const r of titulos) {
    if (r.cancellationDate || !(r.ammountPaid > 0) || !/card/i.test(r.paymentType?.name ?? "")) continue;
    const nome = r.cardAcquirer?.trim() || "Não informada";
    const o = (out[nome] ??= [0, 0, 0, 0]);
    const bruto = Number(r.ammount) > 0 ? Number(r.ammount) : r.ammountPaid;
    o[0] += 1; o[3] += bruto;
    if (Number(r.fees) > 0) { o[1] += (bruto * Number(r.fees)) / 100; o[2] += 1; }
  }
  for (const k of Object.keys(out)) { out[k][1] = round2(out[k][1]); out[k][3] = round2(out[k][3]); }
  return out;
}

/** Formas de pagamento, bandeiras e gateways do cartão do mês, com uma só leitura dos recebimentos (devolvidos em `titulos`). */
export async function pagamentosDoMes(idBranch, ym, hoje = hojeBR()) {
  const todos = await titulosDoCaixa(idBranch, ym, hoje);
  // `cobrados`: os pagos pelos alunos no mês, que é o que as notas fiscais cobrem.
  return { formas: somarFormas(todos), bandeiras: somarBandeiras(todos), gateways: somarGateways(todos), gatewaysDet: somarGatewaysDet(todos), titulos: todos, cobrados: await titulosDoMes(idBranch, ym) };
}

export async function formasDoMes(idBranch, ym) {
  return somarFormas(await titulosDoCaixa(idBranch, ym, hojeBR()));
}

async function titulosDoCaixa(idBranch, ym, hoje) {
  if (hoje < `${ym}-01`) return [];
  const todos = [];
  for (let skip = 0; ; skip += PAGE) {
    const rows = await evoGet(`${caminhoDoCaixa(idBranch, ym, hoje)}&take=${PAGE}&skip=${skip}`);
    todos.push(...rows);
    if (rows.length < PAGE) break;
  }
  // O crédito do aluno e o que ainda não foi recebido ficam de fora, como no total.
  return todos.filter((r) => entrouNoCaixa(r, hoje));
}

async function titulosDoMes(idBranch, ym) {
  const [y, m] = ym.split("-").map(Number);
  const fim = `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const todos = [];
  for (let skip = 0; ; skip += PAGE) {
    const rows = await evoGet(`/receivables?idBranch=${idBranch}&chargeDateStart=${ym}-01&chargeDateEnd=${fim}&take=${PAGE}&skip=${skip}`);
    todos.push(...rows);
    if (rows.length < PAGE) break;
  }
  return todos;
}

/**
 * Cartão de crédito por dia em que o dinheiro cai (data de recebimento do EVO, em geral a cobrança mais 30 dias): { "AAAA-MM-DD": [valor, cobranças] }.
 * Só crédito, pago e não cancelado, com recebimento dentro do mês `ym`. Só totais: nada de aluno. O valor é o bruto (sem a taxa da operadora).
 */
export function somarCartaoAReceber(titulos, ym) {
  const out = {};
  for (const r of titulos) {
    if (!live(r) || !(r.ammountPaid > 0) || !/credit/i.test(r.paymentType?.name ?? "")) continue;
    const dia = String(r.receivingDate ?? r.dueDate ?? "").slice(0, 10);
    if (!dia.startsWith(ym)) continue;
    const o = (out[dia] ??= [0, 0]);
    o[0] += r.ammountPaid;
    o[1] += 1;
  }
  for (const k of Object.keys(out)) out[k][0] = round2(out[k][0]);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

/** Lê os recebimentos que vencem no mês (os de cartão de crédito já cobrados, que ainda vão cair na conta) e agrupa por dia. */
export async function cartaoAReceberDoMes(idBranch, ym) {
  const [y, m] = ym.split("-").map(Number);
  const fim = `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
  const todos = [];
  for (let skip = 0; ; skip += PAGE) {
    const rows = await evoGet(`/receivables?idBranch=${idBranch}&dueDateStart=${ym}-01&dueDateEnd=${fim}&take=${PAGE}&skip=${skip}`);
    todos.push(...rows);
    if (rows.length < PAGE) break;
  }
  return somarCartaoAReceber(todos, ym);
}
