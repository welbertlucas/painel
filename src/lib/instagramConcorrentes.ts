// Marketing > Concorrência > Instagram: contas da tela (sem React). O servidor está em server/instagramConcorrentes.js. Pedido do dono, 30/11/2026.
import { type Praca, ofertasDoTexto } from "@/lib/concorrencia";
import { API_BASE, authFetch } from "@/lib/auth";

export interface PostConcorrente { codigo: string; tipo: "foto" | "video" | "carrossel"; data: string; fixado: boolean; legenda: string; curtidas: number | null; comentarios: number }
export interface PerfilConcorrente {
  usuario: string; rede: string; praca: Praca; erro?: string;
  nome?: string | null; seguidores?: number | null; seguidoresAntes?: number | null; postsTotal?: number | null; verificado?: boolean; posts?: PostConcorrente[];
}
export interface InstagramConcorrencia { em: string | null; anteriorEm: string | null; perfis: PerfilConcorrente[]; /** Perfis com foto guardada que a pessoa vê (vem mesmo antes da primeira leitura dos posts). */ fotos?: FotoDaRede[] }
export interface FotoDaRede { usuario: string; rede: string; praca: Praca }

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** O @ cuja foto representa a rede (o perfil nacional; sem ele, o primeiro da rede com foto), ou null. */
export const temFoto = (dados: InstagramConcorrencia | null | undefined, usuario: string) => (dados?.fotos ?? []).some((f) => f.usuario === usuario);
export function usuarioDaRede(dados: InstagramConcorrencia | null | undefined, rede: string): string | null {
  const daRede = (dados?.fotos ?? []).filter((p) => semAcento(p.rede) === semAcento(rede));
  return (daRede.find((p) => p.praca === "nacional") ?? daRede[0])?.usuario ?? null;
}

const fotos = new Map<string, Promise<string | null>>();
/** Foto do perfil da rede (a rota exige login: vem por fetch e vira um endereço local do navegador). Uma busca por @ por visita. */
export function fotoDaConcorrente(usuario: string): Promise<string | null> {
  if (!/^[a-z0-9._]{1,30}$/.test(usuario)) return Promise.resolve(null);
  if (!fotos.has(usuario)) {
    fotos.set(usuario, authFetch(`${API_BASE}/instagram?concorrencia=1&foto=${encodeURIComponent(usuario)}`)
      .then(async (r) => (r.ok ? URL.createObjectURL(await r.blob()) : null))
      .catch(() => null));
  }
  return fotos.get(usuario)!;
}

/** Post de oferta: tipo de oferta reconhecido, preço em reais, ou palavras de promoção (Black Friday, desconto, % OFF, matrícula, cupom...). */
const PROMOCAO = /black|blue friday|red november|cyber monday|desconto|\d+\s*%\s*off|\boff\b|promo[cç][aã]o|matr[ií]cula|gr[aá]tis|cupom|cashback|condi[cç][oõ]es especiais|r\$\s?\d/i;
export const ehPostDeOferta = (legenda: string) => {
  const t = String(legenda ?? "").normalize("NFKC");
  return PROMOCAO.test(t) || ofertasDoTexto(t).length > 0;
};

/** Links para o Instagram (só com usuário e código conferidos: nada vindo de fora entra no endereço sem conferir). */
export const linkDoPerfil = (usuario: string) => (/^[a-z0-9._]{1,30}$/.test(usuario) ? `https://www.instagram.com/${usuario}/` : null);
export const linkDoPost = (codigo: string) => (/^[A-Za-z0-9_-]{5,40}$/.test(codigo) ? `https://www.instagram.com/p/${codigo}/` : null);

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface ResumoDoPerfil {
  perfil: PerfilConcorrente; seguidores: number; variacao: number | null;
  postsPorSemana: number | null; diasDesdeUltimo: number | null; engajamento: number | null; interacoesPorPost: number | null; ofertas: number; analisados: number; ultimaOferta: PostConcorrente | null;
}
/**
 * Números de um perfil pelos posts recentes (até 12). Posts fixados no topo ficam fora da frequência (podem ser antigos).
 * Engajamento: mediana de (curtidas + comentários) ÷ seguidores, em %, só dos posts com curtidas à mostra. Interações por post: a mediana de curtidas + comentários.
 */
export function resumoDoPerfil(p: PerfilConcorrente, agora: number): ResumoDoPerfil {
  const posts = (p.posts ?? []).slice().sort((a, b) => b.data.localeCompare(a.data));
  const seguidores = p.seguidores ?? 0;
  const datas = posts.filter((x) => !x.fixado).map((x) => Date.parse(x.data)).filter(Number.isFinite);
  const maisAntigo = datas.length ? Math.min(...datas) : null, maisNovo = posts.length ? Math.max(...posts.map((x) => Date.parse(x.data))) : null;
  const dias = maisAntigo != null ? Math.max((agora - maisAntigo) / 864e5, 1) : null;
  const ofertas = posts.filter((x) => ehPostDeOferta(x.legenda));
  return {
    perfil: p, seguidores,
    variacao: p.seguidoresAntes != null && p.seguidores != null ? p.seguidores - p.seguidoresAntes : null,
    postsPorSemana: dias != null && datas.length >= 2 ? (datas.length / dias) * 7 : null,
    diasDesdeUltimo: maisNovo != null ? Math.max(0, Math.floor((agora - maisNovo) / 864e5)) : null,
    interacoesPorPost: mediana(posts.filter((x) => x.curtidas != null).map((x) => x.curtidas! + x.comentarios)),
    engajamento: seguidores > 0 ? mediana(posts.filter((x) => x.curtidas != null).map((x) => ((x.curtidas! + x.comentarios) / seguidores) * 100)) : null,
    ofertas: ofertas.length, analisados: posts.length, ultimaOferta: ofertas[0] ?? null,
  };
}

export type OrdemInstagram = "seguidores" | "engajamento" | "frequencia" | "ofertas";
export const ROTULO_ORDEM_INSTAGRAM: Record<OrdemInstagram, string> = { seguidores: "Seguidores", engajamento: "Engajamento", frequencia: "Posts por semana", ofertas: "Posts de oferta" };
export function ordenarResumos(rs: ResumoDoPerfil[], ordem: OrdemInstagram): ResumoDoPerfil[] {
  const valor = (r: ResumoDoPerfil) => ({ seguidores: r.seguidores, engajamento: r.engajamento ?? -1, frequencia: r.postsPorSemana ?? -1, ofertas: r.analisados ? r.ofertas / r.analisados : -1 })[ordem];
  return rs.slice().sort((a, b) => valor(b) - valor(a) || b.seguidores - a.seguidores);
}

/** Filtro da tela: com uma praça escolhida, só os perfis dela (os nacionais ficam fora, igual aos anúncios). */
export const filtrarPerfis = (perfis: PerfilConcorrente[], praca: Praca | null) => perfis.filter((p) => !praca || p.praca === praca);

/** Ofertas mais recentes no Instagram: a última de cada perfil, das mais novas para as mais antigas, só dos últimos `dias`. */
export function ofertasRecentes(rs: ResumoDoPerfil[], agora: number, n = 6, dias = 14) {
  return rs.filter((r) => r.ultimaOferta && agora - Date.parse(r.ultimaOferta.data) <= dias * 864e5)
    .map((r) => ({ perfil: r.perfil, post: r.ultimaOferta! }))
    .sort((a, b) => b.post.data.localeCompare(a.post.data)).slice(0, n);
}

export const numeroCurto = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi` : n >= 1e4 ? `${Math.round(n / 1e3).toLocaleString("pt-BR")} mil` : n.toLocaleString("pt-BR");
export const porcento = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`);
