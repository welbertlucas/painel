// Aluguéis próximos do ponto (Estudos de ponto): filtro da área de 10 min e ranking (sem React).
// Os anúncios vêm da cidade inteira (server/aluguelImoveis.js); aqui ficam só os de dentro da área, em ordem do que mais serve para a World Gym.

export interface ImovelAluguel {
  id: string; tipo: string; area: number; aluguel: number; condominio: number | null;
  bairro: string | null; rua: string | null; c: [number, number] | null; url: string | null;
}
export interface RespostaAluguel {
  cidade?: string; uf?: string; em: string | null; imoveis: ImovelAluguel[]; total: number; /** Algum tipo de imóvel ficou sem busca (falha ou limite do mês). */ incompleta?: boolean;
  estado?: "rodando" | "pronta" | "falhou"; busca?: string; semSaldo?: boolean; renovaEm?: string | null; semCidade?: boolean;
}
export interface ImovelNoRanking extends ImovelAluguel { porM2: number; km: number; tamanhoCerto: boolean }

/** Menor imóvel que serve (decisão do dono, 28/11/2026); o mesmo do servidor. */
export const AREA_MINIMA_ALUGUEL = 800;
/** Tamanho "certo": até 30% para mais ou para menos do imóvel estudado. */
export const FOLGA_TAMANHO = 0.3;
/** A partir de quantos imóveis a faixa de aluguel por m² da área aparece. */
export const MIN_PARA_FAIXA = 8;
/** Quantos imóveis entram na página do PDF. */
export const MAX_NO_PDF = 15;

const kmEntre = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

/**
 * Ranking dos imóveis de dentro da área: primeiro os de tamanho certo (até 30% do m² do imóvel estudado), e em cada grupo o menor aluguel por m².
 * Os sem localização no mapa não entram (não dá para saber se estão na área): `semLocal` conta quantos.
 */
export function rankingDeImoveis(imoveis: ImovelAluguel[], { c, m2, dentro }: { c: [number, number]; m2: number; dentro: (lat: number, lng: number) => boolean }) {
  const semLocal = imoveis.filter((i) => !i.c).length;
  const naArea: ImovelNoRanking[] = imoveis
    .filter((i): i is ImovelAluguel & { c: [number, number] } => !!i.c && dentro(i.c[0], i.c[1]))
    .map((i) => ({ ...i, porM2: i.aluguel / i.area, km: Math.round(kmEntre(c, i.c) * 10) / 10, tamanhoCerto: m2 > 0 && Math.abs(i.area - m2) <= FOLGA_TAMANHO * m2 }));
  naArea.sort((a, b) => Number(b.tamanhoCerto) - Number(a.tamanhoCerto) || a.porM2 - b.porM2 || a.km - b.km);
  return { itens: naArea, semLocal };
}

const quartil = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b), pos = (s.length - 1) * q, i = Math.floor(pos);
  return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (pos - i);
};
/** Faixa do aluguel pedido por m² na área (metade do meio dos anúncios); só com MIN_PARA_FAIXA imóveis ou mais. */
export function faixaDeAluguel(itens: { porM2: number }[]): { de: number; ate: number; mediana: number; n: number } | null {
  if (itens.length < MIN_PARA_FAIXA) return null;
  const xs = itens.map((i) => i.porM2);
  return { de: quartil(xs, 0.25), ate: quartil(xs, 0.75), mediana: quartil(xs, 0.5), n: xs.length };
}

const reaisM2 = (x: number) => `R$ ${x.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");

/** Frase de resumo da seção (tela e PDF). */
export function resumoDoAluguel(r: Pick<RespostaAluguel, "cidade" | "em" | "semCidade" | "incompleta">, itens: ImovelNoRanking[], semLocal: number, aluguelDoEstudoM2: number | null, rotuloImovel = "o imóvel estudado pede"): string {
  if (r.semCidade) return "Não deu para saber a cidade do ponto, então a busca de imóveis não foi feita.";
  const fonte = `anunciado no ZAP Imóveis / Viva Real nesta área (busca de ${data(r.em)} em ${r.cidade})`;
  const parcial = r.incompleta ? " A busca ficou incompleta (algum tipo de imóvel não foi consultado) e será refeita na próxima vez que o estudo for aberto por quem faz estudos." : "";
  if (!itens.length) return `Nenhum imóvel comercial de ${AREA_MINIMA_ALUGUEL} m² ou mais ${fonte}. Não quer dizer que não exista: em cidades menores, imóvel grande costuma ser alugado por imobiliária local ou placa na rua.${parcial}`;
  const certos = itens.filter((i) => i.tamanhoCerto).length;
  const f = faixaDeAluguel(itens);
  return `${itens.length} ${itens.length === 1 ? "imóvel comercial" : "imóveis comerciais"} de ${AREA_MINIMA_ALUGUEL} m² ou mais ${itens.length === 1 ? "anunciado" : "anunciados"} para alugar no ZAP Imóveis / Viva Real dentro da área (busca de ${data(r.em)} em ${r.cidade})`
    + `${certos ? `, ${certos} com tamanho perto do imóvel estudado` : ""}.`
    + (f ? ` Na área, o aluguel pedido vai de ${reaisM2(f.de)} a ${reaisM2(f.ate)} por m² (metade do meio dos anúncios)${aluguelDoEstudoM2 ? `; ${rotuloImovel} ${reaisM2(aluguelDoEstudoM2)}` : ""}.` : "")
    + (semLocal ? ` ${semLocal} ${semLocal === 1 ? "anúncio da cidade veio" : "anúncios da cidade vieram"} sem localização e ${semLocal === 1 ? "ficou" : "ficaram"} de fora.` : "") + parcial;
}
