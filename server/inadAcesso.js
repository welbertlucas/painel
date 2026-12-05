// Inadimplência cruzada com o último acesso na catraca: quem está devendo, separado por há quantos dias passou na catraca pela última vez
// (as faixas do "Último check-in", server/bairros.js). Quem deve e ainda vem costuma pagar quando é lembrado no balcão; quem parou de vir
// está perto de cancelar. Quem está devendo vem do arquivo temporário da etapa do faturamento (server/inadPerfil.js: ids, nunca no Blob);
// aqui só saem as contagens. O último acesso é o de hoje, então a conta só vale para o mês em andamento (num mês fechado fica a última foto).
import { FAIXAS_ACESSO, faixaDoAcesso } from "./bairros.js";

/**
 * `membros`: cadastros da unidade no EVO; `devendo`: ids de quem está devendo no mês (só os numéricos, de alunos);
 * `inadimplentes`: o número do painel (inclui quem pagou por um prospect). Devolve { em, faixas: [6], fora }, com
 * fora = inadimplentes que não são alunos cadastrados na unidade, para que faixas + fora = inadimplentes.
 */
export function inadimplentesPorAcesso(membros, devendo, hoje, inadimplentes) {
  const porId = new Map(membros.map((m) => [m.idMember, m]));
  const faixas = Array(FAIXAS_ACESSO).fill(0);
  let achados = 0;
  for (const id of new Set(devendo)) {
    const m = porId.get(id);
    if (!m) continue;
    faixas[faixaDoAcesso(m, hoje)]++;
    achados++;
  }
  const total = typeof inadimplentes === "number" ? inadimplentes : new Set(devendo).size;
  return { em: hoje, faixas, fora: Math.max(0, total - achados) };
}
