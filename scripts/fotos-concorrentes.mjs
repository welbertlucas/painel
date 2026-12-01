// Foto de perfil do Instagram de cada rede concorrente (Marketing > Concorrência), lida pelo @ com o Business Discovery da Meta,
// do mesmo jeito que a dos influenciadores: sem Apify, sem custo. Guarda uma cópia pequena (160 px) e troca a cada 7 dias.
// Roda na rotina do Instagram (a cada 4 horas), depois do instagram-sync (usa a conta da marca que ele já guardou). Falha aqui não derruba o resto.
// Uso: META_TOKEN_DFGO=... BLOB_READ_WRITE_TOKEN=... node scripts/fotos-concorrentes.mjs
import sharp from "sharp";
import { lerJson, gravarJson } from "../server/armazem.js";
import { lerPerfil, precisaDeFoto } from "../server/perfisInfluenciadores.js";
import { CAMINHO_FOTOS, PERFIS_PADRAO, idDaFotoConcorrente } from "../server/instagramConcorrentes.js";
import { loadInstagram, saveMidiaInstagram } from "../server/store.js";

const token = process.env.META_TOKEN_DFGO;
if (!token) { console.log("Fotos das concorrentes desligadas: sem META_TOKEN_DFGO."); process.exit(0); }

const dados = await loadInstagram();
const marca = dados?.contas?.find((c) => c.unidade === null) ?? dados?.contas?.[0];
if (!marca) { console.log("Ainda não há conta do Instagram guardada para consultar os perfis. Nada foi gravado."); process.exit(0); }

const antigos = (await lerJson(CAMINHO_FOTOS)) ?? {};
const agora = new Date();
const novos = {};
let novas = 0, semFoto = 0;
for (const { usuario } of PERFIS_PADRAO) {
  const velho = antigos[usuario];
  novos[usuario] = velho ?? { foto: false, fotoEm: null };
  if (!precisaDeFoto(velho, agora)) continue;
  // perfil sem foto (conta pessoal, Meta recusou): tenta de novo só no dia seguinte, para não gastar o limite do Meta a cada 4 horas
  if (!velho?.foto && velho?.tentouEm && Date.parse(velho.tentouEm) > agora.getTime() - 864e5) continue;
  const leitura = await lerPerfil(marca.id, usuario, token);
  if (!leitura.ok || !leitura.fotoUrl) {
    semFoto++;
    novos[usuario] = { ...novos[usuario], tentouEm: agora.toISOString() };
    console.log(`@${usuario}: foto não lida${leitura.ok ? " (o Meta não entregou a foto)" : ` — ${leitura.detalhe}`}`);
  } else {
    try {
      const res = await fetch(leitura.fotoUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const jpeg = await sharp(Buffer.from(await res.arrayBuffer())).resize(160, 160, { fit: "cover" }).jpeg({ quality: 80 }).toBuffer();
      await saveMidiaInstagram(idDaFotoConcorrente(usuario), jpeg);
      novos[usuario] = { foto: true, fotoEm: agora.toISOString() };
      novas++;
      console.log(`@${usuario}: foto guardada`);
    } catch (e) { semFoto++; novos[usuario] = { ...novos[usuario], tentouEm: agora.toISOString() }; console.log(`@${usuario}: foto não copiada (${e.message})`); }
  }
  await new Promise((r) => setTimeout(r, 400));
}
await gravarJson(CAMINHO_FOTOS, novos);
console.log(`Fotos das concorrentes: ${novas} novas, ${semFoto} sem foto, ${Object.values(novos).filter((x) => x.foto).length} de ${PERFIS_PADRAO.length} com foto guardada.`);
