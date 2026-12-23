// Prints das telas da central de ajuda (gravados por scripts/ajuda-imagens.mjs, com números fictícios).
// GET /api/ajuda?imagem=<nome> -> PNG (só com login)
// GET /api/ajuda?video=<nome> -> { url } link assinado do vídeo, vale 1 hora (só com login)
// Kairós (assistente do Atlas, responde no navegador com os textos da ajuda):
//   POST /api/ajuda { semResposta: "<pergunta>", motivo?: "nao-ajudou" } -> anota a pergunta que ele não soube responder, ou cuja resposta
//     a pessoa disse que não ajudou (quem está logado);
//   GET /api/ajuda?semResposta=1 -> { itens: [{ pergunta, em, nome, naoAjudou? }] }, só o dono.
// Kairós com IA (server/kairosIA.js, números do painel):
//   GET /api/ajuda?kairosIA=1 -> { ativo }; POST /api/ajuda { perguntaIA, historico? } -> { texto, meses } | { ajuda } | { limite } | { semChave } | { falhou }
import { linkVideoAjuda, loadImagemAjuda } from "../server/store.js";
import { anotarSemResposta, lerSemResposta } from "../server/kairos.js";
import { iaLigada, perguntar } from "../server/kairosIA.js";
import { fontesReais } from "../server/mcp.js";
import { cors, exigirLogin } from "./_auth.js";

/** A resposta com IA pode levar alguns segundos (prazo de 40 s em server/kairosIA.js). */
export const config = { maxDuration: 60 };

const doCorpo = (req) => {
  if (typeof req.body !== "string") return req.body ?? {};
  try { return JSON.parse(req.body) ?? {}; } catch { return {}; }
};

export default async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  const sessao = await exigirLogin(req, res);
  if (!sessao) return;
  if (req.method === "POST" && typeof doCorpo(req).perguntaIA === "string") {
    res.setHeader("Cache-Control", "no-store");
    try {
      const c = doCorpo(req), fontes = await fontesReais();
      return res.status(200).json(await perguntar({ pergunta: c.perguntaIA, historico: c.historico, sessao, hoje: fontes.hoje, fontes }));
    } catch (e) {
      console.error("kairos ia:", e?.status ?? "", e?.name ?? "erro"); // sem a pergunta nem os números no registro
      return res.status(200).json({ falhou: true });
    }
  }
  if (req.method === "POST") {
    try { const c = doCorpo(req); return res.status(200).json({ ok: await anotarSemResposta(c.semResposta, sessao, new Date(), c.motivo === "nao-ajudou" ? "nao-ajudou" : null) }); }
    catch { return res.status(500).json({ error: "não consegui anotar agora" }); }
  }
  if (req.query?.kairosIA) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ativo: iaLigada() });
  }
  if (req.query?.semResposta) {
    res.setHeader("Cache-Control", "no-store");
    if ((sessao.papelReal ?? sessao.papel) !== "dono") return res.status(403).json({ error: "só o dono" });
    try { return res.status(200).json({ itens: await lerSemResposta() }); }
    catch { return res.status(500).json({ error: "não consegui ler agora" }); }
  }
  if (typeof req.query?.video === "string") {
    const video = req.query.video;
    if (!/^[a-z0-9-]{1,40}$/.test(video)) return res.status(404).end();
    res.setHeader("Cache-Control", "private, no-store");
    try { return res.status(200).json({ url: await linkVideoAjuda(video) }); }
    catch { return res.status(500).json({ error: "não consegui abrir o vídeo agora" }); }
  }
  const nome = typeof req.query?.imagem === "string" ? req.query.imagem : "";
  if (!/^[a-z0-9-]{1,40}$/.test(nome)) return res.status(404).end();
  try {
    const stream = await loadImagemAjuda(nome);
    if (!stream) return res.status(404).end();
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "private, max-age=86400");
    return res.status(200).send(Buffer.from(await new Response(stream).arrayBuffer()));
  } catch (e) {
    return res.status(500).json({ error: String(e?.message ?? e) });
  }
}
