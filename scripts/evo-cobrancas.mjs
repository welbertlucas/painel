// Grava por unidade, nos meses indicados: `cobrancas` (títulos que falharam no vencimento: recuperados e em aberto)
// e `recusaMotivos` (motivo da última recusa do cartão).
// Depois grava `cobrancasCoorte` (cada dívida no mês do vencimento original) nos últimos meses, porque dívida antiga continua sendo paga.
// Uso: node --env-file=.env.local scripts/evo-cobrancas.mjs 2026-10 2026-11 [--coorte=6]
import { hojeBR } from "../server/evo.js";
import { coortesDaUnidade, devedoresDaUnidade } from "../server/cobrancas.js";
import { UNIDADES } from "../server/ativos.js";
import { loadMonth, saveMonth } from "../server/store.js";

const hoje = hojeBR();
const falhas = [];
const args = process.argv.slice(2);
const nCoorte = Number(args.find((a) => a.startsWith("--coorte="))?.split("=")[1] ?? 6);
for (const ym of args.filter((a) => !a.startsWith("--"))) {
  try {
    const blob = await loadMonth(ym);
    if (!blob) throw new Error("mês ainda não foi calculado; rode evo-backfill antes");
    let n = 0;
    for (const [id, nome] of Object.entries(UNIDADES)) {
      const u = blob.units.find((x) => x.name === nome);
      if (!u) continue;
      const { motivos, ...resumo } = await devedoresDaUnidade(Number(id), ym, hoje);
      u.cobrancas = resumo;
      u.recusaMotivos = motivos;
      n++;
    }
    blob.cobrancasEm = new Date().toISOString();
    await saveMonth(blob);
    console.log(`${ym}: ${n} unidades`);
  } catch (e) {
    console.log(`${ym}: FALHOU — ${e.message}`);
    falhas.push(ym);
  }
}
// Os `nCoorte` meses até o de hoje, do mais antigo para o mais novo.
const meses = Array.from({ length: nCoorte }, (_, i) => {
  const d = new Date(Date.UTC(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1 - (nCoorte - 1 - i), 1));
  return d.toISOString().slice(0, 7);
});
try {
  const blobs = [];
  for (const ym of meses) { const b = await loadMonth(ym); if (b) blobs.push(b); }
  const lidos = blobs.map((b) => b.month);
  for (const [id, nome] of Object.entries(UNIDADES)) {
    try {
      const coortes = await coortesDaUnidade(Number(id), lidos, hoje);
      for (const b of blobs) {
        const u = b.units.find((x) => x.name === nome);
        if (u) u.cobrancasCoorte = coortes[b.month];
      }
    } catch (e) {
      // A unidade fica com o que já tinha; as outras seguem.
      console.log(`coorte ${nome}: FALHOU — ${e.message}`);
      falhas.push(`coorte:${nome}`);
    }
  }
  for (const b of blobs) await saveMonth(b);
  console.log(`coorte: ${lidos.join(" ")}`);
} catch (e) {
  console.log(`coorte: FALHOU — ${e.message}`);
  falhas.push("coorte");
}
if (falhas.length) { console.log(`Com falha: ${falhas.join(" ")}`); process.exitCode = 1; }
