// Contagem de contratos ATIVOS por unidade, com destaque para os especiais/VIP e os de personal.
// É uma foto do dia (o EVO não guarda histórico de "ativos em tal data"), por isso entra só no mês corrente.
//
// Regras (validadas com a contagem manual de Pro Águas Claras = 128 e Asa Norte = 28):
//  - especial/VIP: categoria VIP (idCategoryMembership = 1) OU plano com "VIP" no nome e valor zero.
//    (o checkbox "contrato especial" do plano não aparece na API; "INFLUENCER" e "PARCEIROS" não contam)
//  - personal: categoria Personal (3) OU "PERSONAL" no nome do plano.
import { fetchAll } from "./evo.js";
import { UNIT_NAMES } from "./units.js";
import { primeiraParcela, tipoContrato } from "./vendas.js";

/** Quantos planos ficam gravados por unidade (a maior unidade tem cerca de 35). */
const MAX_PLANOS = 80;

const isVip = (n) => /v\.?\s?i\.?\s?p/i.test(n);

// Alcance do plano pelo que o EVO libera de fato (campo accessBranches do plano), não pelo nome
// (o nome erra nos dois sentidos: há plano "REDE" liberado só numa unidade e plano de 10+ unidades sem "REDE" no nome):
//   rede = 10 ou mais unidades
//   local = até 9 unidades (a própria e, no máximo, algumas vizinhas); sem nenhuma unidade listada (free pass) também é local
// Nas unidades Pro todo plano é de rede.
export const REDE_MIN = 10;
export const alcance = (plano, unidadePro = false) => {
  if (unidadePro) return "rede";
  return (plano?.accessBranches ?? []).length >= REDE_MIN ? "rede" : "local";
};

/** Unidade Pro: o nome da unidade no dashboard tem "Pro" (Águas Claras Pro, Goiânia Pro-GO, Salvador Pro-BA). */
/**
 * Grupo do contrato ativo: "wg30" (plano WG 30, mesmo critério dos planos vendidos), "outros" (diárias, free pass, promoções, cortesias e aquática),
 * ou o alcance do plano ("local" ou "rede"). O WG 30 e os outros saem de Local e Rede, que juntos com eles somam 100% (decisão do dono, 10/12/2026).
 */
export function grupoDoContrato(nome, plano, pro) {
  const tipo = tipoContrato(nome, primeiraParcela(plano));
  if (tipo === "WG 30") return "wg30";
  if (tipo !== "WG Local" && tipo !== "WG Rede") return "outros";
  return alcance(plano, pro);
}

export const ehUnidadePro = (nomeDaUnidade) => /\bPro\b/.test(nomeDaUnidade ?? "");

/**
 * `membros`: a lista completa de alunos já baixada (a leitura única de evo-alunos.mjs); dela ficam só os ativos,
 * pelo campo status = "Active", que bate exatamente com o filtro status=1 da rota (Goiânia, 11/11/2026: 1.063 × 1.063).
 * Sem ela, baixa só os ativos.
 */
export async function contratosUnidade(idBranch, membros) {
  const plans = Object.fromEntries((await fetchAll(`/membership?idBranch=${idBranch}`)).map((p) => [p.idMembership, p]));
  const members = membros ? membros.filter((m) => m.status === "Active") : await fetchAll(`/members?idBranch=${idBranch}&status=1`);
  const pro = ehUnidadePro(UNIT_NAMES[idBranch]);
  const r = { alunosAtivos: members.length, contratosAtivos: 0, contratosEspeciais: 0, contratosPersonal: 0, contratosLocal: 0, contratosRede: 0, contratosWg30: 0, contratosOutros: 0, contratosParcial: 0 }; // parcial: campo antigo, zerado para não sobrar de fotos velhas
  const porPlano = new Map(); // nome do plano -> contratos ativos (só totais, nenhum dado de aluno)
  const alunosPorPlano = new Map(); // nome do plano -> alunos distintos com contrato ativo nele (só a contagem)
  const alunosPorGrupo = { local: 0, rede: 0, wg30: 0, outros: 0, especiais: 0, personal: 0 };
  for (const m of members) {
    const planosDoAluno = new Set(), gruposDoAluno = new Set();
    for (const c of m.memberships || []) {
      if (c.membershipStatus !== "active") continue;
      r.contratosAtivos++;
      const nome = String(c.name || "").trim();
      const chave = nome.replace(/\s+/g, " ") || "Sem nome";
      porPlano.set(chave, (porPlano.get(chave) ?? 0) + 1);
      const plano = plans[c.idMembership];
      const especial = c.idCategoryMembership === 1 || (isVip(nome) && plano && plano.value === 0);
      const g = grupoDoContrato(nome, plano, pro);
      planosDoAluno.add(chave);
      gruposDoAluno.add(g);
      if (g === "rede") r.contratosRede++;
      else if (g === "wg30") r.contratosWg30++;
      else if (g === "outros") r.contratosOutros++;
      else r.contratosLocal++;
      const personal = c.idCategoryMembership === 3 || /personal/i.test(nome);
      if (especial) { r.contratosEspeciais++; gruposDoAluno.add("especiais"); }
      else if (personal) { r.contratosPersonal++; gruposDoAluno.add("personal"); }
    }
    for (const p of planosDoAluno) alunosPorPlano.set(p, (alunosPorPlano.get(p) ?? 0) + 1);
    for (const g of gruposDoAluno) alunosPorGrupo[g]++;
  }
  // Contratos ativos por plano, do maior para o menor (como o relatório "Clientes por contratos" do EVO).
  r.contratosPlanos = [...porPlano].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR")).slice(0, MAX_PLANOS);
  // Alunos ativos distintos por plano e por grupo (quem tem dois contratos ativos conta uma vez em cada plano e uma vez em cada grupo).
  r.alunosPlanos = r.contratosPlanos.map(([nome]) => [nome, alunosPorPlano.get(nome) ?? 0]);
  r.alunosGrupos = alunosPorGrupo;
  return r;
}

// Devolve { "Nome da unidade": {...contagens} } para todas as unidades do dashboard.
export async function contratosTodas(log = () => {}) {
  const out = {};
  for (const [id, name] of Object.entries(UNIT_NAMES)) {
    out[name] = await contratosUnidade(id);
    log(name, out[name]);
  }
  return out;
}
