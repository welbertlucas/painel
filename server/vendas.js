// Vendas do mês (EVO /sales) resumidas por unidade: novos contratos, vendas online e receitas complementares.
// A rota devolve as vendas de TODAS as unidades de uma vez (o filtro idBranch é ignorado), então um mês inteiro
// custa uma única varredura. Regras conferidas contra a planilha (set/2026):
//  - novos contratos: itens de contrato que NÃO renovam um contrato anterior (idMembershipRenewed vazio), sem as diárias
//    vendidas como contrato;
//  - vendas online: soma das vendas feitas pelo site/totem (saleSource = 2), batem ao centavo onde a planilha é exata;
//  - diárias, kids/brinquedoteca, camisetas e coqueteleiras: soma dos itens pelo nome (cada unidade nomeia do seu jeito);
//  - taxa de personal: soma do valor dos contratos de personal vendidos (item de contrato com PERSONAL no nome). Em set/2026
//    bateu com a planilha em 21 das 23 unidades.
import { fetchAll } from "./evo.js";
import { UNIT_NAMES } from "./units.js";
import { semanaDoDia } from "./semanas.js";

const ONLINE = 2;
/** saleSource da recorrência automática (a renovação mensal do cartão): confere com o "Total de vendas recorrentes" do Gerencial do EVO. */
const RECORRENCIA = 11;
/** Renovação automática do cartão: origem 11, ou sem origem (nos meses já fechados o EVO traz a recorrência sem `saleSource`; venda manual e online sempre trazem). */
const ehRecorrencia = (s) => s.saleSource === RECORRENCIA || s.saleSource == null;
const upper = (i) => String(i.item || i.description || "").toUpperCase();

/**
 * Categoria de receita complementar de um item da venda (ou null).
 *  - kids (Brinquedoteca): diária kids e brinquedoteca avulsa. Mensalidade kids e luta infantil são contratos
 *    normais (planos locais da unidade) e não entram aqui;
 *  - diárias: DIÁRIA no nome (DIARIA, DIÁRIA, WG PRO DIÁRIA...), avulsa ou vendida como contrato ("11 - WG DIÁRIA 30,00");
 *  - camisetas e coqueteleiras: só itens avulsos (um contrato nunca vira camiseta).
 */
export function categoriaItem(item) {
  const t = upper(item);
  const kids = /KIDS|BRINQUEDOTECA/.test(t);
  if (kids && (!item.idMembership || /DI[AÁ]RIA|BRINQUEDOTECA/.test(t))) return "kids";
  if (kids) return null; // mensalidade kids: contrato normal
  // WG Plus e Pro+: contratos (2x, 3x, com piscina, dependente) e itens avulsos, somados pelo valor como o personal.
  if (/\bPRO ?\+/.test(t)) return "proMais";
  if (/\bPLUS\b/.test(t)) return "plus";
  if (/DI[AÁ]RIA/.test(t)) return "diarias";
  if (item.idMembership) return null;
  if (/COQUETEL|COQUETEIRA|SHAKER/.test(t)) return "coqueteleiras";
  if (/CAMIS/.test(t)) return "camisetas";
  return null;
}
export const categoriaAvulsa = categoriaItem;

const round2 = (n) => Math.round(n * 100) / 100;

/** Nome do plano como aparece na venda, sem espaços sobrando (" WG 30  " → "WG 30"). */
export const nomePlano = (i) => String(i.item || i.description || "").replace(/\s+/g, " ").trim();

/**
 * "Contratos vendidos" como no cartão do Gerencial do EVO: venda de contrato lançada na recepção ou online (matrícula, rematrícula e renovação manual).
 * Ficam de fora, como no EVO: a recorrência automática do cartão, a "Renovação Antecipada" da recorrência (origem 1 ligada a uma recorrência,
 * `idSaleRecurrency`), o contrato de valor R$ 0 (VIP e cortesias), a diária e o personal. Conferido em 27/11/2026: Ceilândia 208 e Itapoã 150, iguais ao EVO.
 * O EVO conta personal e diária em algumas unidades (Asa Norte, Arniqueira) e não em outras, sem campo na API que separe; o Atlas deixa os dois de fora.
 */
export const contaComoContratoVendido = (venda, item) =>
  !!item.idMembership && !ehRecorrencia(venda) && venda.idSaleRecurrency == null && item.saleValue > 0 && categoriaItem(item) !== "diarias" && !/PERSONAL/.test(upper(item));

/**
 * Tipo da venda de contrato: novo (matrícula), rematrícula (ex-aluno voltando) ou renovação. "renewal" no EVO é toda nova venda depois de um
 * contrato anterior, manual (plano com vigência) ou automática (recorrência mensal): a separação é feita em `tipoVenda.auto`.
 */
export function tipoDaVenda(venda, item) {
  if (venda.registrationKind === "enrollment") return "novo";
  if (venda.registrationKind === "re-enrollment") return "remat";
  if (venda.registrationKind === "renewal" || item.idMembershipRenewed) return "renov";
  return "novo";
}

/** Faixa de duração do plano: 0 mensal, 1 trimestral, 2 semestral, 3 anual, 4 outra (diária, semanal, 2 anos...). */
export function faixaDuracao(plano) {
  if (!plano || !plano.duration) return 4;
  const meses = plano.durationType === "Days" ? plano.duration / 30 : plano.durationType === "Months" ? plano.duration : plano.durationType === "Years" ? plano.duration * 12 : NaN;
  if (!(meses > 0)) return 4;
  if (meses >= 0.9 && meses <= 1.1) return 0;
  if (meses >= 2 && meses <= 3) return 1;
  if (meses >= 4 && meses <= 6) return 2;
  if (meses >= 7 && meses <= 12) return 3;
  return 4;
}

/**
 * Família do plano, para comparar a rede: cada unidade dá nome próprio aos seus planos ("WG JARDIM INGÁ LOCAL | R$ 139,90",
 * "01 - WG LOCAL RIACHO 2"...), então o ranking da rede agrupa pelo tipo do plano. A ordem das regras importa.
 */
export const CORTESIAS = "Cortesias e promoções";
const FAMILIAS = [
  // Cortesias, testes, promoções e convênios: contam nos planos vendidos, mas o painel não os mostra na lista por tipo.
  // Vêm antes para que "WG LOCAL MILITAR" não caia em WG Local.
  [CORTESIAS, /FREE ?PASS/],
  [CORTESIAS, /EXPERIMENTAL/],
  [CORTESIAS, /EX-? ?ALUNO|1[º°O]? M[ÊE]S/],
  ["Aquática", /AQUA|NATA[ÇC]|COMBO ?DUO/],
  [CORTESIAS, /PARCE|PACEIRO|MILITAR|GIFT|CONV[ÊE]NIO|TOP LIFE/],
  // WG 90 (pacote trimestral) conta como WG 30.
  ["WG 30", /WG ?-? ?90\b/],
  // Rede, PRO e Fit contam como WG Rede (antes de WG 30: "WG PRO 30" é Rede). Anual também, menos Anual VIP e Anual Local.
  ["WG Rede", /REDE|\bPRO\b|\bFIT\b|^(?!.*(VIP?\b|LOCAL)).*ANUAL/],
  ["WG 30", /WG ?-? ?30/],
  // O WG 30 de Asa Norte se chama "WORLD GYM MENSAL (R$ 189,90)": mensal de R$ 189,90 é WG 30, não WG Local.
  ["WG 30", /\bMENSAL\b.*\b189[,.]90|\b189[,.]90.*\bMENSAL\b/],
  ["WG Local", /LOCAL|MENSAL|FLEX|\b[1-5] ?X\b/],
];
/** Plano com a primeira parcela abaixo disto conta como promoção, qualquer que seja o tipo (um WG Local ou um WG 30 barato é promoção). */
export const LIMITE_PROMOCAO = 129.9;
export const ehBarato = (preco) => typeof preco === "number" && preco >= 0 && preco < LIMITE_PROMOCAO;

/**
 * Valor da primeira parcela de um plano do catálogo do EVO: o valor do período promocional, quando o plano tem um; senão a mensalidade
 * equivalente (valor do contrato ÷ meses). Nulo quando o catálogo não traz valor ou duração (aí vale só o nome do plano).
 */
export function primeiraParcela(p) {
  const promo = Number(p?.valuePromotionalPeriod);
  if (promo > 0) return promo;
  const valor = Number(p?.value);
  const meses = p?.durationType === "Days" ? p.duration / 30 : p?.durationType === "Months" ? p.duration : p?.durationType === "Years" ? p.duration * 12 : NaN;
  return valor > 0 && meses > 0 ? Math.round((valor / meses) * 100) / 100 : null;
}

/**
 * Mensalidade de tabela de um plano (sem o desconto do 1º mês): na recorrência mensal é o próprio valor; no contrato comum, o valor ÷ meses.
 * Nulo quando não dá para saber: cortesia (R$ 0), sem duração, ou contrato longo com cara de mensalidade digitada no lugar do total.
 */
export function mensalidadeDoPlano(p) {
  const valor = Number(p?.value);
  if (!(valor > 0)) return null;
  if (p.membershipType === "Monthly recurrence") return valor;
  const meses = p.durationType === "Days" ? p.duration / 30 : p.durationType === "Months" ? p.duration : p.durationType === "Years" ? p.duration * 12 : NaN;
  if (!(meses > 0)) return null;
  const m = Math.round((valor / meses) * 100) / 100;
  return meses > 1 && m < 40 ? null : m;
}

/**
 * Tipo de um contrato (vencido ou cancelado), para comparar a rede: diárias e free pass/experimental à parte; promoções de 1º mês, parcerias,
 * militares, gift card, os planos sem tipo reconhecido ("outros") e os de primeira parcela abaixo de R$ 129,90 como "Promoções"; o resto pelos tipos dos planos vendidos.
 */
export function tipoContrato(nome, preco = null) {
  const t = String(nome || "").toUpperCase();
  if (/DI[AÁ]RIA/.test(t)) return "Diárias";
  if (/FREE ?PASS|EXPERIMENTAL/.test(t)) return "Free pass e experimental";
  const f = familiaPlano(nome, preco);
  return f === CORTESIAS ? "Promoções" : f;
}

/** Família do plano. Sem tipo reconhecido ("outros") e plano barato (primeira parcela abaixo do limite) caem em Cortesias e promoções. */
export function familiaPlano(nome, preco = null) {
  const t = String(nome || "").toUpperCase();
  let f = CORTESIAS;
  for (const [fam, re] of FAMILIAS) if (re.test(t)) { f = fam; break; }
  return ehBarato(preco) ? CORTESIAS : f;
}

/** Item avulso que não é produto nem serviço: multa, taxa, pró-rata, inadimplência, estorno, ajuste. */
export const ehTaxa = (nome) => /MULTA|PR[OÓ][ -]?RATA|TAXA|ADES[AÃ]O|INADIMPL|CONTESTA|ESTORNO|AJUSTE|ACORDO|RECEBIMENTO|^TESTE/.test(String(nome || "").toUpperCase());

/** Plano de academia (entra no ranking de contratos vendidos): contrato que não é diária, brinquedoteca nem personal. */
const ehPlano = (i) => i.idMembership && !categoriaItem(i) && !/PERSONAL/.test(upper(i));


/**
 * Linha agrupada da lista de produtos e serviços: Pro+, WG Plus, diárias, brinquedoteca e taxa de personal entram com o total da categoria
 * (avulsas e vendidas como contrato, como nos cartões), em vez de uma linha por nome cadastrado na unidade.
 */
function grupoProduto(i, cat) {
  if (cat === "proMais") return "Pro+";
  if (cat === "plus") return "WG Plus";
  if (cat === "diarias") return "Diária";
  if (cat === "kids") return "Brinquedoteca";
  if (i.idMembership && /PERSONAL/.test(upper(i))) return "Taxa de personal";
  return null;
}

export const SEM_VENDEDOR = "Sem vendedor";
/** Quem vendeu (`nameEmployeeSale`). Vendas sem vendedor no EVO (online, recorrência) viram "Sem vendedor". */
export const nomeVendedor = (venda) => String(venda.nameEmployeeSale ?? "").replace(/\s+/g, " ").trim() || SEM_VENDEDOR;

/** Quantos contratos o vendedor precisa ter feito no mês para entrar no ranking de desconto (com poucos, a porcentagem engana). */
export const MIN_CONTRATOS_VENDEDOR = 10;
/** Desconto em % do preço cheio (cobrado + desconto). */
export const descontoPct = (desconto, cobrado) => (desconto + cobrado > 0 ? (100 * desconto) / (desconto + cobrado) : 0);

/**
 * Resume as vendas do mês por unidade. `dias` = tamanho do mês, para `vendasDia` (novos contratos em cada dia do mês,
 * pelo dia da venda; o horário do EVO não é confiável, muitas vendas vêm às 00:00, então fica só o dia).
 */
export function resumirVendas(vendas, planos = new Map(), dias = 31) {
  const por = {};
  for (const s of vendas) {
    const nome = UNIT_NAMES[s.idBranch];
    if (!nome || s.removed) continue;
    const u = (por[nome] ??= { novosContratos: 0, vendasContratos: 0, vendasManuais: 0, vendasRecorrentes: 0, vendasOnlineContratos: 0, vendasOnline: 0, diarias: 0, camisetas: 0, coqueteleiras: 0, personal: 0, kids: 0, plus: 0, proMais: 0, _planos: new Map(), _vendedores: new Map(), _familias: new Map(), _avulsos: new Map(), _taxas: new Map(), _vouchers: new Map(), tipoVenda: { novo: [0, 0], remat: [0, 0], renov: [0, 0], auto: [0, 0] }, duracaoVenda: [0, 0, 0, 0, 0], vendasDia: Array(dias).fill(0), semanas: Array.from({ length: dias > 28 ? 5 : 4 }, () => ({ novosContratos: 0, vendasContratos: 0, contratos: 0, valorContratos: 0, totalVendas: 0, vendasOnline: 0, diarias: 0, camisetas: 0, coqueteleiras: 0, personal: 0, kids: 0, plus: 0, proMais: 0 })) });
    u._desc ??= [0, 0, 0, 0, 0]; u._descVend ??= new Map(); u._descPlano ??= new Map(); // desconto dado nas vendas de contrato
    const dia = Number(String(s.saleDate ?? "").slice(8, 10));
    const sem = dia >= 1 && dia <= dias ? u.semanas[semanaDoDia(dia) - 1] : null; // semana do mês (relatórios semanais)
    for (const i of s.saleItens || []) {
      // Produtos e serviços avulsos (camiseta, coqueteleira, diária, avaliação...): ranking pelo valor vendido.
      const grupo = grupoProduto(i, categoriaItem(i));
      if (grupo) {
        const at = u._avulsos.get(grupo) ?? [0, 0];
        u._avulsos.set(grupo, [at[0] + (i.quantity || 1), at[1] + (i.saleValue || 0)]);
      } else if (!i.idMembership) {
        const n = nomePlano(i) || "Sem descrição";
        const lista = ehTaxa(n) ? u._taxas : u._avulsos;
        const at = lista.get(n) ?? [0, 0];
        lista.set(n, [at[0] + (i.quantity || 1), at[1] + (i.saleValue || 0)]);
      }
      if (ehPlano(i)) {
        const tipo = tipoDaVenda(s, i);
        const v = i.saleValue || 0;
        u.tipoVenda[tipo][0] += 1;
        u.tipoVenda[tipo][1] += v;
        // Renovação de plano de recorrência mensal (o item vem com valueNextMonth): o EVO renova sozinho todo mês. `auto` é parte de `renov`.
        if (tipo === "renov" && i.valueNextMonth != null) { u.tipoVenda.auto[0] += 1; u.tipoVenda.auto[1] += v; }
        // Regra única de contratos do Atlas (matrícula + rematrícula + renovação de plano com vigência), por semana, com o valor vendido
        else if (sem) { sem.contratos += 1; sem.valorContratos += v; }
        // Ranking e duração olham só a venda nova (matrícula e rematrícula): renovação é, na maior parte, a recorrência mensal automática.
        if (tipo !== "renov") {
          const n = nomePlano(i);
          const at = u._planos.get(n) ?? [0, 0];
          u._planos.set(n, [at[0] + 1, at[1] + v]);
          const f = familiaPlano(n, planos.get(i.idMembership)?.primeira);
          const af = u._familias.get(f) ?? [0, 0];
          u._familias.set(f, [af[0] + 1, af[1] + v]);
          u.duracaoVenda[faixaDuracao(planos.get(i.idMembership))] += 1;
          // Ranking de vendedores (quem vendeu, `nameEmployeeSale`; o campo da comissão não é usado): contratos novos e rematrículas e o valor deles.
          const vend = nomeVendedor(s);
          const av = u._vendedores.get(vend) ?? [0, 0];
          u._vendedores.set(vend, [av[0] + 1, av[1] + v]);
        }
      }
      // Vouchers: contratos vendidos com voucher (fora a recorrência automática), pelo código em maiúsculas
      // ("cupom10" e "CUPOM10" são o mesmo): quantas vendas, quanto foi cobrado, a mensalidade contratada e o desconto dado.
      // Desconto dado na venda (`discount` do item), em todo contrato vendido fora a recorrência automática: total, por plano e por vendedor.
      // [contratos vendidos, com desconto, desconto em R$, cobrado em R$, cobrado só nos contratos com desconto]. O preço cheio é o cobrado mais o desconto.
      if (i.idMembership && !ehRecorrencia(s)) {
        const cobrado = i.saleValue || 0, desc = Math.max(i.discount || 0, 0);
        const soma = (a) => { a[0] += 1; if (desc > 0) { a[1] += 1; a[2] += desc; a[4] += cobrado; } a[3] += cobrado; return a; };
        soma(u._desc);
        const vnd = nomeVendedor(s);
        if (vnd !== SEM_VENDEDOR) u._descVend.set(vnd, soma(u._descVend.get(vnd) ?? [0, 0, 0, 0, 0]));
        const pl = nomePlano(i) || SEM_PLANO;
        u._descPlano.set(pl, soma(u._descPlano.get(pl) ?? [0, 0, 0, 0, 0]));
      }
      if (i.idMembership && i.voucher && !ehRecorrencia(s)) {
        const k = String(i.voucher).trim().toUpperCase();
        const a = u._vouchers.get(k) ?? [0, 0, 0, 0];
        a[0] += 1; a[1] += i.saleValue || 0; a[2] += i.valueNextMonth || 0; a[3] += i.discount || 0;
        u._vouchers.set(k, a);
      }
      const cat = categoriaItem(i);
      // Diária vendida como contrato conta como diária, não como contrato novo.
      if (i.idMembership && !i.idMembershipRenewed && cat !== "diarias") {
        u.novosContratos += 1;
        if (dia >= 1 && dia <= dias) u.vendasDia[dia - 1] += 1;
        if (sem) sem.novosContratos += 1;
      }
      if (contaComoContratoVendido(s, i)) { u.vendasContratos += 1; if (sem) sem.vendasContratos += 1; }
      // "Total de vendas" como no Gerencial do EVO: o valor das vendas de contrato do mês, separado por origem (recepção, recorrência automática, online).
      if (i.idMembership) {
        const v = i.saleValue || 0;
        if (sem) sem.totalVendas += v; // o "Total de vendas" de cada semana (o relatório semanal usa este, e não os títulos)
        if (ehRecorrencia(s)) u.vendasRecorrentes += v;
        else if (s.saleSource === ONLINE) u.vendasOnlineContratos += v;
        else u.vendasManuais += v;
      }
      if (s.saleSource === ONLINE) { u.vendasOnline += i.saleValue || 0; if (sem) sem.vendasOnline += i.saleValue || 0; }
      if (i.idMembership && /PERSONAL/.test(upper(i))) { u.personal += i.saleValue || 0; if (sem) sem.personal += i.saleValue || 0; }
      if (cat) { u[cat] += i.saleValue || 0; if (sem && cat in sem) sem[cat] += i.saleValue || 0; }
    }
  }
  for (const u of Object.values(por)) {
    for (const k of ["vendasManuais", "vendasRecorrentes", "vendasOnlineContratos", "vendasOnline", "diarias", "camisetas", "coqueteleiras", "personal", "kids", "plus", "proMais"]) u[k] = round2(u[k]);
    for (const t of Object.values(u.tipoVenda)) t[1] = round2(t[1]);
    for (const w of u.semanas) for (const k of ["totalVendas", "valorContratos", "vendasOnline", "diarias", "camisetas", "coqueteleiras", "personal"]) w[k] = round2(w[k]);
    // Guarda os 10 planos mais vendidos (o painel mostra 5; a rede soma os das unidades).
    u.contratosVendidos = [...u._planos].map(([n, [q, v]]) => [n, q, round2(v)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).slice(0, 10);
    u.familiasVendidas = [...u._familias].map(([n, [q, v]]) => [n, q, round2(v)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]);
    const porValor = (m) => [...m].map(([n, [q, v]]) => [n, q, round2(v)]).filter(([, , v]) => v > 0).sort((a, b) => b[2] - a[2] || b[1] - a[1]).slice(0, 10);
    u.produtosVendidos = porValor(u._avulsos);
    u.taxasCobradas = porValor(u._taxas);
    // Resumo de todas as cobranças avulsas (a lista acima guarda só as 10 maiores): [valor total, multas (qtd), multas (valor)].
    const todas = [...u._taxas];
    const multas = todas.filter(([n]) => /MULTA/i.test(n));
    u.taxasResumo = [round2(todas.reduce((n, [, [, v]]) => n + v, 0)), multas.reduce((n, [, [q]]) => n + q, 0), round2(multas.reduce((n, [, [, v]]) => n + v, 0))];
    // Vendedores: os 10 maiores por quantidade de contratos (e valor, no empate) e o total da unidade, para o painel mostrar "Outros".
    // "Sem vendedor" (online e recorrência, que o EVO não atribui a ninguém) entra na soma, mas nunca no ranking.
    const vend = [...u._vendedores].map(([n, [q, v]]) => [n, q, round2(v)]);
    u.vendedores = vend.filter(([n]) => n !== SEM_VENDEDOR).sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0].localeCompare(b[0], "pt-BR")).slice(0, 10);
    u.vendedoresTotal = [vend.reduce((n, [, q]) => n + q, 0), round2(vend.reduce((n, [, , v]) => n + v, 0)), vend.filter(([n]) => n !== SEM_VENDEDOR).length, vend.filter(([n]) => n === SEM_VENDEDOR).reduce((n, [, q]) => n + q, 0)];
    delete u._vendedores;
    delete u._planos;
    delete u._familias;
    delete u._avulsos;
    delete u._taxas;
    // Vouchers usados: [código, vendas, cobrado na venda, mensalidade contratada, desconto], os 15 mais usados; e o total do mês.
    const vou = [...u._vouchers].map(([n, [q, c, m, d]]) => [n, q, round2(c), round2(m), round2(d)]);
    u.vouchersUsados = vou.sort((a, b) => b[1] - a[1] || b[3] - a[3] || a[0].localeCompare(b[0])).slice(0, 15);
    u.vouchersResumo = [vou.reduce((n, [, q]) => n + q, 0), round2(vou.reduce((n, [, , c]) => n + c, 0)), round2(vou.reduce((n, [, , , m]) => n + m, 0)), round2(vou.reduce((n, [, , , , d]) => n + d, 0)), vou.length];
    delete u._vouchers;
    // Desconto dado: total da unidade, os 10 planos com mais desconto em R$ e os 10 vendedores que mais descontam (em % do preço cheio).
    const linha = ([n, [q, d, v, c, f]]) => [n, q, d, round2(v), round2(c), round2(f)];
    u.descontoResumo = u._desc.map((x, k) => (k >= 2 ? round2(x) : x));
    u.descontoPlanos = [...u._descPlano].map(linha).filter((l) => l[2] > 0).sort((a, b) => b[3] - a[3] || a[0].localeCompare(b[0], "pt-BR")).slice(0, 10);
    u.descontoVendedores = [...u._descVend].map(linha).filter((l) => l[1] >= MIN_CONTRATOS_VENDEDOR && l[3] > 0)
      .sort((a, b) => descontoPct(b[3], b[4]) - descontoPct(a[3], a[4]) || a[0].localeCompare(b[0], "pt-BR")).slice(0, 10);
    delete u._desc; delete u._descVend; delete u._descPlano;
  }
  return por;
}

/** Catálogo de planos de todas as unidades (id → duração, nome e valor da primeira parcela), para a duração e o tipo dos contratos. */
export async function catalogoDePlanos() {
  const planos = new Map();
  for (const id of Object.keys(UNIT_NAMES)) {
    for (const p of await fetchAll(`/membership?idBranch=${id}`)) planos.set(p.idMembership, { duration: p.duration, durationType: p.durationType, nome: p.nameMembership, primeira: primeiraParcela(p), mensalidade: mensalidadeDoPlano(p) });
  }
  return planos;
}

export const SEM_PLANO = "Sem plano identificado";
export const SEM_CONTRATO = "Produtos e taxas";

/**
 * Tipo do plano de cada venda do mês (idSale → "WG 30", "WG Local", "WG Rede", "Diárias", "Promoções"...), para saber de que plano é cada cobrança paga.
 * Vale o primeiro item de contrato da venda; venda só de produtos ou taxas vira "Produtos e taxas". `planos` é o catálogo (preço do plano, que
 * separa promoção de plano normal).
 */
export function tipoPorVenda(vendas, planos = new Map()) {
  const m = new Map();
  for (const s of vendas) {
    if (s.removed || s.idSale == null) continue;
    const it = (s.saleItens || []).find((i) => i.idMembership);
    m.set(s.idSale, it ? tipoContrato(nomePlano(it), planos.get(it.idMembership)?.primeira) : SEM_CONTRATO);
  }
  return m;
}

/** Todas as vendas do mês (de todas as unidades), como vêm do EVO. */
export function vendasBrutasDoMes(ym) {
  const [y, m] = ym.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return fetchAll(`/sales?idBranch=5&dateSaleStart=${ym}-01&dateSaleEnd=${ym}-${String(ultimo).padStart(2, "0")}`);
}

let memoCatalogo = null;
/**
 * O mesmo catálogo, lido uma vez só por execução (cancelados e não renovados classificam pelo preço do plano). Se a leitura falhar, segue só pelo
 * nome do plano, avisando, para não derrubar a rotina.
 */
export function catalogoEmMemoria() {
  memoCatalogo ??= catalogoDePlanos().catch((e) => { console.warn(`catálogo de planos indisponível (${e.message}): tipos só pelo nome do plano`); return new Map(); });
  return memoCatalogo;
}
/** Nome do plano (sem espaços repetidos, em maiúsculas) → primeira parcela, para os relatórios que só trazem o nome do contrato. */
export function precosPorNome(planos) {
  const m = new Map();
  for (const p of planos.values()) if (p.nome && p.primeira != null) { const k = String(p.nome).trim().replace(/\s+/g, " ").toUpperCase(); if (!m.has(k)) m.set(k, p.primeira); }
  return m;
}

export async function vendasDoMes(ym, planos) {
  const [y, m] = ym.split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // idBranch é obrigatório na rota, mas ignorado: traz todas as unidades.
  return resumirVendas(await fetchAll(`/sales?idBranch=5&dateSaleStart=${ym}-01&dateSaleEnd=${ym}-${String(ultimo).padStart(2, "0")}`), planos, ultimo);
}
