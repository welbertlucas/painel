// O que cada nível enxerga. Tudo é decidido AQUI, no servidor: esconder só na tela não protegeria nada,
// porque quem abre o navegador por dentro veria a resposta completa.
//
// Nível "unidades": as unidades dele vêm completas; as outras viram "Unidade 07" (só os números do benchmark).
// O rótulo depende só do nome e de um segredo do servidor, então é o mesmo na planilha, no EVO e nas metas.
import { createHmac } from "node:crypto";
import { UNIT_NAMES } from "./units.js";

const NOMES = Object.values(UNIT_NAMES);
const TOTAIS = new Set(["TOTAL", "REDE"]);

export const veTudo = (sessao) => sessao.papel !== "unidades";
export const propria = (sessao, nome) => (sessao.unidades ?? []).includes(String(nome ?? "").trim());
const ehTotal = (nome) => TOTAIS.has(String(nome ?? "").trim().toUpperCase());

const chaveAnon = () => process.env.SESSAO_SEGREDO || process.env.DASHBOARD_PASSWORD || "";
const hash = (chave, nome) => createHmac("sha256", chave).update(`anon|${nome}`).digest("hex");

let ordemMemo = null;
function ordem() {
  const chave = chaveAnon();
  if (ordemMemo?.chave === chave) return ordemMemo.lista;
  // A numeração segue a ordem de um hash com segredo: não revela a ordem alfabética nem a do cadastro.
  const lista = [...NOMES].sort((a, b) => hash(chave, a).localeCompare(hash(chave, b)));
  ordemMemo = { chave, lista };
  return lista;
}

/** "Unidade 07": nome escondido de uma unidade. */
export function rotulo(nome) {
  const n = String(nome ?? "").trim();
  const i = ordem().indexOf(n);
  if (i >= 0) return `Unidade ${String(i + 1).padStart(2, "0")}`;
  return `Unidade ${hash(chaveAnon(), n).slice(0, 4).toUpperCase()}`; // nome fora da tabela: código curto
}

// Campos que identificam a unidade sem usar o nome: número no EVO, nome original, coordenadas e bairros dos alunos; e nomes de funcionários (consultores e vendedores).
const IDENTIFICAM = new Set(["idBranch", "evoName", "latitude", "longitude", "local", "bairros", "semBairro", "bairrosInativos", "semBairroInativos", "consultores", "vendedores", "descontoVendedores"]);

/** Unidade de outra pessoa: só números, com o nome trocado. Qualquer texto solto sai (podia ser o nome verdadeiro). */
export function esconderUnidade(u) {
  const saida = {};
  for (const [k, v] of Object.entries(u)) {
    if (IDENTIFICAM.has(k) || typeof v === "string") continue;
    saida[k] = v;
  }
  saida.name = rotulo(u.name);
  return saida;
}

/**
 * A taxa de cartão (o que o EVO registra por cobrança paga) é só do dono: os outros níveis recebem só quantas cobranças cada gateway teve
 * (a taxa e a cobertura dela saem da resposta, não só da tela).
 */
export function semTaxasDeCartao(mes) {
  if (!mes?.units?.some((u) => u.gatewaysDet)) return mes;
  return {
    ...mes,
    units: mes.units.map((u) => (u.gatewaysDet ? { ...u, gatewaysDet: Object.fromEntries(Object.entries(u.gatewaysDet).map(([g, d]) => [g, [d[0], 0]])) } : u)),
  };
}

/** Um mês do EVO: sem as taxas de cartão (só o dono as vê); para o nível unidades, as da pessoa completas e as outras escondidas. */
export function filtrarMes(mes, sessao) {
  if (!mes) return mes;
  const m = sessao.papel === "dono" ? mes : semTaxasDeCartao(mes);
  if (veTudo(sessao)) return m;
  return { ...m, units: (m.units ?? []).map((u) => (propria(sessao, u.name) ? u : esconderUnidade(u))) };
}

export const filtrarMeses = (meses, sessao) => (sessao.papel === "dono" ? meses : meses.map((m) => filtrarMes(m, sessao)));

const indiceDaColuna = (cabecalho, ...nomes) => cabecalho.findIndex((c) => nomes.includes(String(c ?? "").trim().toLowerCase()));

/** Linhas da planilha principal (cabeçalho + dados): troca o nome das unidades de outras pessoas. */
export function filtrarLinhasPlanilha(linhas, sessao) {
  if (veTudo(sessao) || linhas.length < 2) return linhas;
  const i = indiceDaColuna(linhas[0], "unidade");
  if (i < 0) return [linhas[0]]; // formato desconhecido: não arrisca mostrar nada
  return [linhas[0], ...linhas.slice(1).map((l) => {
    const nome = l[i];
    if (!nome || ehTotal(nome) || propria(sessao, nome)) return l;
    const c = [...l];
    c[i] = rotulo(nome);
    return c;
  })];
}

/** Aba Metas: só as metas da rede e das unidades da pessoa. */
export function filtrarLinhasMetas(linhas, sessao) {
  if (veTudo(sessao) || linhas.length < 2) return linhas;
  const i = indiceDaColuna(linhas[0], "unidade");
  if (i < 0) return [linhas[0]];
  return [linhas[0], ...linhas.slice(1).filter((l) => ehTotal(l[i]) || propria(sessao, l[i]))];
}

/** Campanhas (Meta): só as das unidades da pessoa; sem as da rede toda e sem os erros (citam contas). Vale também para os meses. */
export function filtrarCampanhas(foto, sessao) {
  if (veTudo(sessao) || !foto) return foto;
  const meses = Object.fromEntries(Object.entries(foto.meses ?? {}).map(([ym, m]) => [ym, {
    ...m, erros: [], unidades: Object.fromEntries(Object.entries(m.unidades ?? {}).filter(([u]) => propria(sessao, u))),
    ...(m.campanhas ? { campanhas: m.campanhas.filter((c) => c.unidade && propria(sessao, c.unidade)) } : {}),
  }]));
  const sua = (c) => c.unidade && propria(sessao, c.unidade);
  const soDele = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([u]) => propria(sessao, u)));
  const calor = foto.calor ? { ...foto.calor, unidades: soDele(foto.calor.unidades), ...(foto.calor.totais ? { totais: soDele(foto.calor.totais) } : {}) } : undefined;
  return { ...foto, campanhas: (foto.campanhas ?? []).filter(sua), ...(foto.anuncios ? { anuncios: foto.anuncios.filter(sua) } : {}), ...(calor ? { calor } : {}), erros: [], meses };
}

/** Influenciadores: dono e Master veem todos; o nível "unidades" vê (e cadastra) só os contratos da sua unidade (os da rede toda ficam de fora). */
export function filtrarInfluenciadores(lista, sessao) {
  if (veTudo(sessao)) return lista;
  return (lista ?? []).filter((x) => x.unidade && propria(sessao, x.unidade));
}

/** Instagram: o nível "unidades" vê só as contas das suas unidades (sem a conta da marca, como a Institucional). */
export function filtrarInstagram(dados, sessao) {
  if (veTudo(sessao) || !dados) return dados;
  const sua = (x) => x.unidade && propria(sessao, x.unidade);
  const contas = (dados.contas ?? []).filter(sua);
  const usuarios = new Set(contas.map((c) => c.usuario));
  return {
    ...dados,
    contas,
    seguidores: Object.fromEntries(Object.entries(dados.seguidores ?? {}).filter(([u]) => usuarios.has(u))),
    posts: (dados.posts ?? []).filter(sua),
    stories: (dados.stories ?? []).filter(sua),
    erros: [],
  };
}
