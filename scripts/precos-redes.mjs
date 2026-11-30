// Preço das concorrentes (Estudos de ponto): lê a mensalidade de cada unidade das redes nos sites públicos delas e grava no Blob.
// Roda toda semana pela rotina precos-redes.yml. Uso local para conferir sem gravar:
//   node scripts/precos-redes.mjs --sem-gravar [smartfit bluefit ...]
import { LEITORES, REDES_PRECO, lerTodasAsRedes } from "../server/precosRedes.js";

const args = process.argv.slice(2);
const semGravar = args.includes("--sem-gravar");
const so = args.filter((a) => !a.startsWith("--"));

if (semGravar) {
  for (const r of REDES_PRECO.filter((x) => !so.length || so.includes(x.id))) {
    const t0 = Date.now();
    try {
      const us = (await LEITORES[r.id]({})).filter(Boolean);
      const planos = us.flatMap((u) => u.planos);
      const comPromo = planos.filter((p) => p.promo != null).length;
      const menores = us.map((u) => Math.min(...u.planos.map((p) => p.mensal))).sort((a, b) => a - b);
      const mediana = menores.length ? menores[Math.floor(menores.length / 2)] : null;
      console.log(`${r.rede}: ${us.length} unidades, ${planos.length} planos (${comPromo} com promoção), menor mensalidade mediana R$ ${mediana}, ${Math.round((Date.now() - t0) / 1000)} s`);
      if (us[0]) console.log(`  exemplo: ${JSON.stringify(us[0]).slice(0, 400)}`);
    } catch (e) { console.log(`${r.rede}: FALHOU ${e.message}`); }
  }
} else {
  const rs = await lerTodasAsRedes();
  for (const x of rs) console.log(`${x.id}: ${x.ok ? "ok" : "NÃO GRAVOU"} ${x.n} unidades (antes ${x.anterior})${x.erro ? ` - ${x.erro}` : ""}`);
  // uma rede que falhou já faz a rotina terminar com erro (as outras ficam gravadas), para o aviso de falha chegar por e-mail
  if (rs.some((x) => !x.ok)) process.exit(1);
}
