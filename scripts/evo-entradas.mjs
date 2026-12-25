// Grava nos meses já calculados as entradas na catraca por unidade: mapa de calor (dia da semana × hora), liberações manuais,
// entradas por dia e pessoas diferentes que vieram; com o mapa de origem da etapa dos alunos, quem treinou em outra unidade.
// Só contagens.
// Uso: node --env-file=.env.local scripts/evo-entradas.mjs 2026-10 2026-11
import { hojeBR } from "../server/evo.js";
import { entradasDoMes } from "../server/entradas.js";
import { loadMonth, saveMonth } from "../server/store.js";
import { lerAtivos, lerMapa } from "../server/origem.js";
import { faixasDeFrequencia } from "../server/frequencia.js";
import { UNIT_NAMES } from "../server/units.js";
import { detalhe } from "../server/registro.js";

const hoje = hojeBR();
const origem = lerMapa();
console.log(origem ? "Mapa de origem: lido" : "Sem mapa de origem: alunos de outras unidades ficam de fora");
// Dias ativos de cada aluno no mês, deixados pela etapa dos alunos: sem eles, as faixas de frequência ficam como estavam.
const ativos = lerAtivos();
console.log(ativos ? `Frequência: dias ativos de ${Object.keys(ativos).join(", ")}` : "Sem dias ativos dos alunos: faixas de frequência ficam como estavam");
const falhas = [];
for (const ym of process.argv.slice(2)) {
  const t0 = Date.now();
  try {
    const month = await loadMonth(ym);
    if (!month) throw new Error("mês ainda não foi calculado; rode evo-backfill antes");
    const mesAtivos = ativos?.[ym];
    const visitas = mesAtivos ? new Map() : null;
    const por = await entradasDoMes(ym, hoje, origem, visitas);
    for (const u of month.units) if (por[u.name]) Object.assign(u, por[u.name]);
    // Só as unidades que a etapa dos alunos leu nesta rodada; as outras ficam com as faixas da noite anterior.
    if (mesAtivos) {
      const faixas = faixasDeFrequencia(mesAtivos, visitas, UNIT_NAMES);
      for (const u of month.units) if (faixas[u.name]) Object.assign(u, faixas[u.name]);
      console.log(`${ym}: faixas de frequência de ${Object.keys(faixas).length} unidades (até ${mesAtivos.ate})`);
    }
    month.entradasEm = new Date().toISOString();
    await saveMonth(month);
    const total = Object.values(por).reduce((s, u) => s + u.entradas, 0);
    console.log(`${ym}: ${Object.keys(por).length} unidades | ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    detalhe(`  ${total.toLocaleString("pt-BR")} entradas`);
  } catch (e) {
    console.log(`${ym}: FALHOU — ${e.message}`);
    falhas.push(ym);
  }
}
if (falhas.length) { console.log(`Meses com falha: ${falhas.join(" ")}`); process.exitCode = 1; }
