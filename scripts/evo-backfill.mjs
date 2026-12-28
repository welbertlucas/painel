// Uso: node --env-file=.env.local scripts/evo-backfill.mjs 2026-09 [2026-10 ...]
// (EVO_DNS e EVO_TOKEN no ambiente; BLOB_READ_WRITE_TOKEN vem do .env.local)
import { computeMonth } from "../server/evo.js";
import { loadMonth, saveMonth } from "../server/store.js";
import { salvarPagadores } from "../server/inadPerfil.js";
import { mesclarSemanas } from "../server/semanas.js";
import { preservarCampos } from "../server/preservar.js";
import { detalhe } from "../server/registro.js";

// Campos que não vêm desta rotina (foto de contratos de evo-contratos.mjs): preserva ao regravar o mês.
const CONTRATOS = ["alunosAtivos", "contratosAtivos", "contratosEspeciais", "contratosPersonal", "contratosLocal", "contratosParcial", "contratosRede", "contratosWg30", "contratosOutros", "alunosPlanos", "alunosGrupos", "ativosFim", "ativosIni", "cancelados", "aVencer", "naoRenovados", "naoRenovadosTipos", "naoRenovadosPlanos", "npsPromotores", "npsDetratores", "npsRespostas", "novosContratos", "vendasOnline", "diarias", "camisetas", "coqueteleiras", "personal", "oportunidades", "conversoes", "fluxoNovos", "fluxoRetornos", "fluxoCancelados", "fluxoVencidos", "permanenciaMeses", "motivosCancel", "canceladosTipos", "canceladosPlanos", "origens", "cobrancas", "recusaMotivos", "cobrancasCoorte", "treinoAtivo", "treinoVencido", "treinoFuturo"];

async function processar(ym) {
  const t0 = Date.now();
  const data = await computeMonth(ym);
  const antes = await loadMonth(ym).catch(() => null);
  if (antes?.ativosEm) data.ativosEm = antes.ativosEm;
  if (antes?.vendasEm) data.vendasEm = antes.vendasEm;
  if (antes?.contratosEm) data.contratosEm = antes.contratosEm;
  if (antes?.npsEm) data.npsEm = antes.npsEm;
  if (antes?.prospectsEm) data.prospectsEm = antes.prospectsEm;
  if (antes?.cancelEm) data.cancelEm = antes.cancelEm;
  if (antes?.cobrancasEm) data.cobrancasEm = antes.cobrancasEm;
  if (antes?.treinosEm) data.treinosEm = antes.treinosEm;
  // Quem pagou e quem ficou devendo: vai só para um arquivo temporário da rodada (perfil da inadimplência), nunca para o Blob.
  const pagadores = {};
  for (const u of data.units) { if (u._pagadores) pagadores[u.name] = u._pagadores; delete u._pagadores; }
  salvarPagadores(ym, pagadores);
  // Os campos das outras etapas (vendas, entradas, pagamentos, cobranças...) ficam como estavam até cada etapa atualizar o seu.
  data.units = data.units.map((u) => {
    const old = antes?.units.find((x) => x.name === u.name);
    const unida = preservarCampos(u, old, CONTRATOS);
    // As semanas têm partes de outras rotinas (vendas, prospects, cancelamentos): guarda as antigas e põe por cima só o faturamento e o recebimento novos.
    if (old?.semanas) unida.semanas = mesclarSemanas(old.semanas, u.semanas);
    return unida;
  });
  await saveMonth(data);
  const fat = data.units.reduce((s, u) => s + u.faturamento, 0);
  const rec = data.units.reduce((s, u) => s + u.recebimento, 0);
  console.log(`${ym}: ${data.units.length} unidades | ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  detalhe(`  faturamento ${fat.toFixed(0)} | recebimento ${rec.toFixed(0)}`);
}

// Cada mês é gravado assim que fica pronto: a falha de um não perde os outros.
let falhas = [];
for (const ym of process.argv.slice(2)) {
  try {
    await processar(ym);
  } catch (e) {
    console.log(`${ym}: FALHOU — ${e.message}`);
    falhas.push(ym);
  }
}

// Uma segunda chance para os meses que falharam, depois de uma pausa (as quedas do EVO costumam durar poucos minutos).
const PAUSA_MS = 5 * 60 * 1000;
if (falhas.length) {
  console.log(`Tentando de novo em ${PAUSA_MS / 60000} min: ${falhas.join(" ")}`);
  await new Promise((r) => setTimeout(r, PAUSA_MS));
  const deNovo = falhas;
  falhas = [];
  for (const ym of deNovo) {
    try {
      await processar(ym);
    } catch (e) {
      console.log(`${ym}: FALHOU de novo — ${e.message}`);
      falhas.push(ym);
    }
  }
}

if (falhas.length) {
  console.log(`Meses com falha (rodar de novo): ${falhas.join(" ")}`);
  process.exitCode = 1;
}
