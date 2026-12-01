// Instagram das unidades (gravado por scripts/instagram-sync.mjs a cada 4 horas).
// GET /api/instagram            -> { geradoEm, contas, seguidores, posts, stories, erros } (só as contas que a pessoa pode ver)
// GET /api/instagram?midia=<id> -> a imagem pequena guardada daquele post/story (JPEG)
// GET /api/instagram?influenciadores=1 -> { influenciadores, perfis } (cadastro e perfil público; unidades só os seus)
// GET /api/instagram?perfil=<@> -> foto pequena do perfil de um influenciador que a pessoa vê (JPEG)
// POST /api/instagram { acao: "criar" | "atualizar" | "remover", ... } -> dono e Master em qualquer unidade; unidades só nas suas (ver server/influenciadores.js)
// GET /api/instagram?concorrencia=1 -> { em, anuncios, podeEditar, paginas?, instagram: { em, anteriorEm, perfis } } (Marketing > Concorrência: dono e Master tudo; unidades, nacional + a própria praça)
// GET /api/instagram?concorrencia=1&foto=<@> -> foto pequena do perfil de uma rede concorrente que a pessoa vê (JPEG)
// POST /api/instagram?concorrencia=1 { paginas } -> troca a lista de páginas monitoradas (só o dono)
import { loadInstagram, loadMidiaInstagram } from "../server/store.js";
import { cors, exigirLogin } from "./_auth.js";
import { filtrarInstagram, filtrarInfluenciadores } from "../server/visibilidade.js";
import { tratarInfluenciadores } from "../server/influenciadores.js";
import { ErroConcorrencia, anunciosParaTela, pracaDaUnidade, salvarPaginas } from "../server/anunciosConcorrentes.js";
import { fotosVisiveis, idDaFotoConcorrente, instagramParaTela } from "../server/instagramConcorrentes.js";

const TTL_MS = 10 * 60 * 1000;
let memo = null;

async function dados() {
  if (!memo || Date.now() - memo.em > TTL_MS) memo = { em: Date.now(), dados: (await loadInstagram()) ?? { geradoEm: null, contas: [], seguidores: {}, posts: [], stories: [], erros: [] } };
  return memo.dados;
}

export default async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  const sessao = await exigirLogin(req, res);
  if (!sessao) return;
  // Anúncios das concorrentes (Marketing > Concorrência). Também nesta rota, para não criar mais uma função na Vercel.
  if (req.query?.concorrencia !== undefined) {
    try {
      const dono = sessao.papel === "dono";
      if (req.method === "POST") {
        if (!dono) return res.status(403).json({ error: "só o dono troca as páginas monitoradas" });
        const corpo = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body ?? {});
        return res.status(200).json({ paginas: await salvarPaginas(corpo.paginas) });
      }
      const pracas = sessao.papel === "unidades" ? [...new Set((sessao.unidades ?? []).map(pracaDaUnidade))] : null;
      // Foto de perfil de uma rede concorrente (JPEG): só de perfil da lista que a pessoa vê
      if (req.query?.foto !== undefined) {
        const u = String(req.query.foto);
        const stream = (await fotosVisiveis(pracas)).some((f) => f.usuario === u) ? await loadMidiaInstagram(idDaFotoConcorrente(u)) : null;
        if (!stream) return res.status(404).end();
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "private, max-age=86400");
        return res.status(200).send(Buffer.from(await new Response(stream).arrayBuffer()));
      }
      res.setHeader("Cache-Control", "private, no-store");
      // Instagram das concorrentes (pedido do dono, 30/11/2026): se falhar, os anúncios aparecem do mesmo jeito
      const [anuncios, instagram] = await Promise.all([anunciosParaTela({ pracas, podeEditar: dono }), instagramParaTela({ pracas }).catch(() => null)]);
      return res.status(200).json({ ...anuncios, instagram });
    } catch (e) {
      if (e instanceof ErroConcorrencia) return res.status(e.status).json({ error: e.message });
      return res.status(500).json({ error: String(e?.message ?? e) });
    }
  }
  // Cadastro dos influenciadores (Marketing > Influenciadores). Fica nesta rota para não criar mais uma função na Vercel.
  if (req.method === "POST" || req.query?.influenciadores !== undefined || req.query?.perfil !== undefined) return tratarInfluenciadores(req, res, sessao, filtrarInfluenciadores, { imagem: loadMidiaInstagram });
  try {
    const visiveis = filtrarInstagram(await dados(), sessao);
    const id = typeof req.query?.midia === "string" ? req.query.midia : null;
    if (id) {
      // Só entrega a imagem de um post/story que a pessoa pode ver (o id vem da lista filtrada acima).
      if (!/^\d+$/.test(id) || ![...visiveis.posts, ...visiveis.stories].some((x) => x.id === id && x.midia)) return res.status(404).end();
      const stream = await loadMidiaInstagram(id);
      if (!stream) return res.status(404).end();
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "private, max-age=604800, immutable");
      return res.status(200).send(Buffer.from(await new Response(stream).arrayBuffer()));
    }
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.status(200).json(visiveis);
  } catch (e) {
    return res.status(500).json({ error: String(e?.message ?? e) });
  }
}
