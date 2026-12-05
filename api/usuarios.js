// Gestão de acessos: o dono e quem ele liberou (Master com "gerencia acessos"; ver conferirAtor em server/acesso.js).
// GET  /api/usuarios            -> { usuarios, unidades, legado }   (legado: true = ainda sem nenhum usuário, só a senha única)
// GET  /api/usuarios?registro=1 -> { registro: [...] }              (entradas e tentativas erradas, mais novas primeiro)
// GET  /api/usuarios?atividade=1 -> { atividade: [...] }           (telas abertas e exportações dos últimos 3 dias, mais novas primeiro; só o dono)
// GET  /api/usuarios?online=1    -> { online: [...], janelaMin }   (quem abriu ou trocou de tela nos últimos 15 minutos; só o dono)
// POST /api/usuarios { acao: "primeiro-dono" | "criar" | "atualizar" | "redefinir", ... }
//   criar/redefinir -> { usuario, senhaProvisoria, email: { enviado, para, erro? } }
import { cors, exigirLogin } from "./_auth.js";
import {
  listarUsuarios, criarDono, criarUsuario, atualizarUsuario, redefinirSenha, lerRegistro, lerAtividade, quemEstaOnline, JANELA_ONLINE_MIN, publico, UNIDADES_DA_REDE, ErroAcesso,
} from "../server/acesso.js";
import { enviarAcesso } from "../server/boasVindas.js";

const doCorpo = (req) => (typeof req.body === "string" ? safeJson(req.body) : req.body ?? {});

export default async function handler(req, res) {
  cors(req, res);
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  const sessao = await exigirLogin(req, res);
  if (!sessao) return;
  const ehDono = sessao.papel === "dono";
  if (!ehDono && !sessao.gerenciaAcessos) return res.status(403).json({ error: "sem permissão" });
  const ator = ehDono ? null : sessao;

  try {
    if (req.method === "GET") {
      if (req.query?.atividade) {
        if (!ehDono) return res.status(403).json({ error: "só o dono vê a atividade" });
        return res.status(200).json({ atividade: await lerAtividade() });
      }
      if (req.query?.online) {
        if (!ehDono) return res.status(403).json({ error: "só o dono vê quem está online" });
        return res.status(200).json({ online: await quemEstaOnline(), janelaMin: JANELA_ONLINE_MIN });
      }
      if (req.query?.registro) return res.status(200).json({ registro: await lerRegistro() });
      const lista = await listarUsuarios();
      return res.status(200).json({ usuarios: lista.map(publico), unidades: UNIDADES_DA_REDE, legado: lista.length === 0 });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });

    const { acao, ...campos } = doCorpo(req);
    if (acao === "primeiro-dono") {
      if (!ehDono) return res.status(403).json({ error: "sem permissão" });
      if (sessao.id === "aberto") return res.status(409).json({ error: "Configure a senha do servidor antes de criar o dono." });
      return res.status(200).json({ usuario: await criarDono(campos) });
    }
    if (sessao.legado) return res.status(409).json({ error: "Crie primeiro a sua conta de dono." });
    // Criar e "Nova senha" também mandam a senha por e-mail (Zoho). Se o e-mail falhar, a senha continua na tela.
    if (acao === "criar" || acao === "redefinir") {
      const r = acao === "criar" ? await criarUsuario(campos, ator) : await redefinirSenha(campos.id, ator);
      const email = await enviarAcesso(r.usuario, r.senhaProvisoria, { novo: acao === "criar" });
      return res.status(200).json({ ...r, email });
    }
    if (acao === "atualizar") {
      const { id, ...resto } = campos;
      return res.status(200).json({ usuario: await atualizarUsuario(id, resto, ator) });
    }
    return res.status(400).json({ error: "ação desconhecida" });
  } catch (e) {
    if (e instanceof ErroAcesso) return res.status(e.status).json({ error: e.message });
    return res.status(500).json({ error: "não consegui concluir agora" });
  }
}

function safeJson(s) {
  try { return JSON.parse(s) ?? {}; } catch { return {}; }
}
