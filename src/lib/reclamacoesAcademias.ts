// O que os alunos reclamam das concorrentes (Estudos de ponto): quem entra no top 10 e o resumo da área (sem React). Pedido do dono, 29/11/2026.
// Os temas são os de server/reclamacoesAcademias.js (TEMAS); o teste confere que batem.

export interface ResumoReclamacoes {
  nota: number | null; total: number; lidas: number; reclamacoes: number; classificadas: number;
  temas: Record<string, number>; manutencao: Record<string, number>;
  /** A academia não tem nenhuma avaliação no Google (academia nova): fica fora da conta da área. */
  semAvaliacoes?: boolean;
}
export interface RespostaReclamacoes {
  porId: Record<string, ResumoReclamacoes | null>; faltam: number; busca?: string; estado?: "rodando" | "pronta" | "falhou"; semSaldo?: boolean; renovaEm?: string | null; semChave?: boolean;
}

export const MAX_RECLAMACOES = 10;
export const ROTULO_TEMA: Record<string, string> = {
  lotacao: "Lotação", aparelhos: "Aparelhos", limpeza: "Limpeza e vestiário", atendimento: "Atendimento", calor: "Calor / ar-condicionado",
  cobranca: "Preço e cobrança", estacionamento: "Estacionamento", aulas: "Aulas coletivas", acesso: "Catraca, app e Wi-Fi",
  horario: "Horário de funcionamento", seguranca: "Segurança",
};

/** Academias que não disputam o mesmo aluno de uma World Gym (estúdio, box, escola de luta, natação...), pelo nome. */
const ESPECIALIZADA = /pilates|crossfit|\bcross\b|\bcf\b|\bbox\b|jiu|muay|\bluta|\bboxe|kickbox|karat|jud[oô]|taekwon|capoeira|nata[cç][aã]o|aqu[aá]tic|swim|yoga|ioga|dan[cç]a|ballet|bal[eé]|studio|est[uú]dio|personal|funcional|\bct\b|centro de treinamento|escola|fisioterap|reabilita|hidro/i;

/**
 * Top 10 das reclamações (regra do dono, 29/11/2026): as academias de rede primeiro (as mais próximas, se passar de 10); completa com as
 * academias de musculação mais próximas, sem as especializadas. O número de avaliações não entra: não mede o tamanho da academia.
 */
export function alvoDasReclamacoes(lugares: { id?: string; nome: string; rede: string | null; km: number }[]) {
  const validos = lugares.filter((l) => l.id && l.rede !== "World Gym").sort((a, b) => a.km - b.km);
  const rede = validos.filter((l) => l.rede);
  const outras = validos.filter((l) => !l.rede && !ESPECIALIZADA.test(l.nome));
  return [...rede, ...outras].slice(0, MAX_RECLAMACOES);
}

/** Soma da área: quantas reclamações por tema, do mais citado para o menos, com a parte das reclamações classificadas. */
export function temasDaArea(resumos: (ResumoReclamacoes | null | undefined)[]) {
  const ok = resumos.filter((r): r is ResumoReclamacoes => !!r && !r.semAvaliacoes);
  const classificadas = ok.reduce((a, r) => a + r.classificadas, 0);
  const temas = Object.keys(ROTULO_TEMA).map((id) => {
    const n = ok.reduce((a, r) => a + (r.temas?.[id] ?? 0), 0);
    return { id, rotulo: ROTULO_TEMA[id], n, parte: classificadas ? Math.round((n / classificadas) * 100) : 0 };
  }).filter((t) => t.n > 0).sort((a, b) => b.n - a.n);
  return { academias: ok.length, reclamacoes: ok.reduce((a, r) => a + r.reclamacoes, 0), classificadas, temas };
}

/** Os temas mais citados de uma academia, em texto curto ("lotação (4), aparelhos (2)"). */
export const temasDaAcademia = (r: ResumoReclamacoes, max = 3) =>
  Object.entries(r.temas ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, max).map(([id, n]) => `${(ROTULO_TEMA[id] ?? id).toLowerCase()} (${n})`).join(", ");
/** O que a coluna "Principais queixas" mostra: os temas, ou por que não há (sem reclamação com texto / reclamações fora da lista de temas). */
export const queixasDaAcademia = (r: ResumoReclamacoes) =>
  r.semAvaliacoes ? "sem avaliações no Google" : !r.reclamacoes ? "nenhuma reclamação com texto nos últimos 24 meses" : temasDaAcademia(r) || "reclamações sobre outros assuntos";

const lista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** Frase da área para a tela e o PDF. */
export function leituraDasReclamacoes(area: ReturnType<typeof temasDaArea>) {
  if (!area.academias) return "";
  if (!area.classificadas) return `Nas ${area.academias} concorrentes consultadas não há reclamação com texto nos últimos 24 meses (notas de 1 a 3).`;
  const topo = area.temas.slice(0, 3).map((t) => `${t.rotulo.toLowerCase()} (${t.parte}%)`);
  return `Nas ${area.academias} concorrentes consultadas, ${area.classificadas} reclamações dos últimos 24 meses (notas de 1 a 3 com texto). As queixas mais comuns: ${lista(topo)}. Cada reclamação pode tocar em mais de um tema.`;
}
export const NOTA_RECLAMACOES = "Avaliações do Google das concorrentes do top 10 (academias de rede primeiro, depois as academias de musculação mais próximas), as 15 piores de cada uma, só dos últimos 24 meses. Cada reclamação (nota 1 a 3 com texto) é separada por tema pelo Jev; só as contagens ficam guardadas, nunca o texto nem quem escreveu. Fonte: Google Maps, lido pela Apify.";
