// Modalidades procuradas na cidade (Estudos de ponto): junta os termos por modalidade, compara com a oferta das concorrentes da área e
// marca as oportunidades (sem React). Os termos são os de server/modalidadesCidade.js (TERMOS); o teste confere que batem.

export interface RespostaModalidades {
  cidade?: string; uf?: string; em: string | null; moradores?: number | null;
  termos: Record<string, { buscas: number; tendencia: "subindo" | "estável" | "caindo" | null }>;
  estado?: "rodando" | "pronta" | "falhou" | "adiada" | "nao-reconhecida"; busca?: string;
  adiada?: boolean; tentarEm?: string; semSaldo?: boolean; renovaEm?: string | null; semCidade?: boolean; naoReconhecida?: boolean;
}
/** `servico`: o id da modalidade nas concorrentes (ROTULO_SERVICO); null no Hyrox, cuja oferta vem do buscador oficial (src/lib/hyroxAcademias.ts). */
export const MODALIDADES: { id: string; rotulo: string; termos: string[]; servico: string | null; aviso?: string }[] = [
  { id: "lutas", rotulo: "Lutas", termos: ["muay thai", "jiu jitsu", "boxe", "aula de luta"], servico: "lutas", aviso: "inclui quem procura escola de luta" },
  { id: "pilates", rotulo: "Pilates", termos: ["pilates", "aula de pilates", "studio de pilates"], servico: "pilates" },
  { id: "cross", rotulo: "Cross", termos: ["crossfit", "cross training"], servico: "cross" },
  { id: "natacao", rotulo: "Natação / hidroginástica", termos: ["natação", "aula de natação", "hidroginástica"], servico: "natacao", aviso: "depende de piscina; inclui escola de natação infantil" },
  { id: "bike", rotulo: "Bike / spinning", termos: ["spinning", "aula de spinning", "bike indoor"], servico: "bike" },
  { id: "danca", rotulo: "Dança", termos: ["aula de dança", "zumba", "fitdance", "ritmos"], servico: "danca" },
  { id: "hyrox", rotulo: "Hyrox", termos: ["hyrox", "treino hyrox", "academia hyrox"], servico: null, aviso: "oferta: concorrentes que são academias parceiras oficiais do Hyrox" },
  { id: "yoga", rotulo: "Yoga", termos: ["yoga", "aula de yoga"], servico: "yoga" },
  { id: "funcional", rotulo: "Funcional", termos: ["treino funcional", "funcional"], servico: "funcional" },
  { id: "coletivas", rotulo: "Aulas coletivas / ginástica", termos: ["aulas coletivas", "ginástica"], servico: "coletivas" },
];
export const TERMOS_REFERENCIA = ["academia", "musculação", "academia 24 horas"];
/**
 * Oportunidade comparando as modalidades entre si (ajuste do dono, 29/11/2026; o limite fixo de 15% marcava quase todas, porque nem toda
 * academia mostra as modalidades): conta quantas buscas por mês há para cada concorrente que oferece (n + 1, para não dividir por zero) e marca
 * as que ficam em pelo menos o DOBRO da mediana das modalidades da área, desde que tenham procura que importe.
 */
export const VEZES_A_MEDIANA = 2;
export const PROCURA_MINIMA = 500;
/** Somando as modalidades, menos que isto por mês: volumes baixos demais para uma leitura firme. */
export const VOLUME_BAIXO = 500;
/** "Em alta" só com volume que importe (ginástica, 320 buscas subindo, é mais ginástica artística que aula de academia). */
export const EM_ALTA_MINIMO = 500;

export interface LinhaModalidade {
  id: string; rotulo: string; buscas: number; porMil: number | null; tendencia: "subindo" | "estável" | "caindo" | null;
  oferta: { n: number; de: number } | null; oportunidade: boolean; emAlta: boolean; aviso?: string;
}

/**
 * Tabela das modalidades, da mais procurada para a menos. `oferta`: quantas concorrentes consultadas oferecem cada modalidade (resumoServicos);
 * null quando os horários e serviços da área ainda não foram buscados.
 */
export function tabelaDeModalidades(r: Pick<RespostaModalidades, "termos" | "moradores">, oferta: { consultadas: number; porServico: Record<string, number> } | null,
  /** Concorrentes da área que são parceiras do Hyrox (ofertaHyrox); null quando o buscador do Hyrox ainda não foi lido. */ hyrox: { n: number; de: number } | null = null): LinhaModalidade[] {
  const linhas = MODALIDADES.map((m) => {
    const ts = m.termos.map((t) => r.termos[t]).filter(Boolean);
    const buscas = ts.reduce((a, t) => a + t.buscas, 0);
    // tendência: a do termo mais buscado da modalidade
    const principal = ts.reduce<(typeof ts)[number] | null>((a, t) => (!a || t.buscas > a.buscas ? t : a), null);
    return {
      id: m.id, rotulo: m.rotulo, buscas, porMil: r.moradores ? Math.round((buscas / r.moradores) * 1000 * 10) / 10 : null, tendencia: principal?.buscas ? principal.tendencia : null,
      oferta: m.id === "hyrox" ? (hyrox && hyrox.de > 0 ? { n: hyrox.n, de: hyrox.de } : null)
        : m.servico && oferta && oferta.consultadas > 0 ? { n: oferta.porServico[m.servico] ?? 0, de: oferta.consultadas } : null,
      oportunidade: false, emAlta: false, ...(m.aviso ? { aviso: m.aviso } : {}),
    };
  }).sort((a, b) => b.buscas - a.buscas);
  // a mediana sai das modalidades medidas nos serviços das concorrentes; o Hyrox (outra fonte) só é comparado com ela
  const razoes = linhas.filter((l) => l.oferta && l.id !== "hyrox").map((l) => procuraPorConcorrente(l)).sort((a, b) => a - b);
  const mediana = razoes.length ? (razoes.length % 2 ? razoes[(razoes.length - 1) / 2] : (razoes[razoes.length / 2 - 1] + razoes[razoes.length / 2]) / 2) : null;
  linhas.forEach((l) => {
    l.oportunidade = mediana != null && !!l.oferta && l.buscas >= PROCURA_MINIMA && procuraPorConcorrente(l) >= VEZES_A_MEDIANA * mediana;
    l.emAlta = l.tendencia === "subindo" && l.buscas >= EM_ALTA_MINIMO;
  });
  return linhas;
}

/** Buscas por mês para cada concorrente da área que oferece a modalidade (+1 no divisor: nenhuma oferecendo não divide por zero). */
export const procuraPorConcorrente = (l: Pick<LinhaModalidade, "buscas" | "oferta">) => (l.oferta ? l.buscas / (l.oferta.n + 1) : 0);

const num = (x: number) => x.toLocaleString("pt-BR");
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** Frases de leitura da tabela (tela e PDF). */
export function leituraDeModalidades(r: Pick<RespostaModalidades, "cidade" | "em" | "termos" | "moradores">, linhas: LinhaModalidade[]): string[] {
  const total = linhas.reduce((a, l) => a + l.buscas, 0);
  const data = r.em ? new Date(r.em).toLocaleDateString("pt-BR") : "";
  const t: string[] = [];
  const topo = linhas.filter((l) => l.buscas > 0).slice(0, 3).map((l) => `${l.rotulo.toLowerCase()} (${num(l.buscas)})`);
  t.push(`Em ${r.cidade}, as modalidades mais buscadas no Google por mês são ${lista(topo)}${r.termos.academia ? `; a palavra "academia" tem ${num(r.termos.academia.buscas)} buscas por mês` : ""} (média dos últimos 12 meses, busca de ${data}).`);
  const op = linhas.filter((l) => l.oportunidade);
  // "buscas por mês para cada concorrente que oferece" aparece uma vez só; com mais de uma modalidade, cada número vem com o nome dela
  const nenhuma = (l: LinhaModalidade) => (l.oferta!.n === 0 ? ", nenhuma oferece" : "");
  if (op.length === 1) t.push(`Oportunidade: ${op[0].rotulo.toLowerCase()} tem muita procura para pouca oferta: ${num(Math.round(procuraPorConcorrente(op[0])))} buscas por mês para cada concorrente que oferece${op[0].oferta!.n === 0 ? " (nenhuma oferece)" : ""}, pelo menos o dobro do comum entre as modalidades da área.`);
  else if (op.length) t.push(`Oportunidade: ${lista(op.map((l) => l.rotulo.toLowerCase()))} têm muita procura para pouca oferta, pelo menos o dobro do comum entre as modalidades da área. Buscas por mês para cada concorrente que oferece: ${lista(op.map((l) => `${num(Math.round(procuraPorConcorrente(l)))} em ${l.rotulo.toLowerCase()}${nenhuma(l)}`))}.`);
  const alta = linhas.filter((l) => l.emAlta);
  if (alta.length) t.push(`Em alta: ${lista(alta.map((l) => l.rotulo.toLowerCase()))} (procura subindo no último ano).`);
  if (total < VOLUME_BAIXO) t.push(`Os volumes desta cidade são baixos (${num(total)} buscas por mês somando as modalidades) e o Google arredonda números pequenos: a leitura serve só como indicação.`);
  return t;
}
export const NOTA_MODALIDADES = "Buscas por mês no Google da cidade inteira (o Google não divulga por bairro), somando os jeitos de buscar de cada modalidade; mostram interesse, não matrícula garantida. \"Oferta\" é o que foi encontrado nas concorrentes mais próximas (nome, site e Google): nem toda academia mostra as modalidades, então pouca oferta quer dizer pouca oferta encontrada. \"Oportunidade\": pelo menos 500 buscas por mês e, para cada concorrente que oferece, o dobro ou mais de buscas do que o comum entre as modalidades da área. Fonte: Planejador de Palavras-chave do Google Ads, lido pela Apify; moradores: Censo 2022 (IBGE).";

/** Aviso da busca adiada (limite do robô: 1 cidade nova por dia, que vira às 00:00 UTC = 21h de Brasília). Pedido do dono, 29/11/2026.
 *  `liberada` diz se o horário já passou (aí a tela mostra o botão "Buscar agora"). */
export function avisoDaAdiada(cidade: string | undefined, tentarEm: string | undefined, agora = Date.now()) {
  const onde = cidade ? ` de ${cidade}` : "";
  const t = tentarEm ? Date.parse(tentarEm) : NaN;
  if (!Number.isFinite(t)) return { texto: `A busca das modalidades${onde} fica para amanhã: o plano gratuito da Apify faz uma cidade nova por dia.`, liberada: false };
  if (agora >= t) return { texto: `A busca das modalidades${onde} já pode ser feita: o limite de uma cidade nova por dia do plano gratuito da Apify foi renovado.`, liberada: true };
  const fuso = { timeZone: "America/Sao_Paulo" } as const;
  const dia = (ms: number) => new Date(ms).toLocaleDateString("pt-BR", fuso);
  const hora = Number(new Date(t).toLocaleString("en-US", { ...fuso, hour: "numeric", hourCycle: "h23" }));
  const quando = dia(t) === dia(agora) ? "hoje" : dia(t) === dia(agora + 864e5) ? "amanhã" : `em ${dia(t)}`;
  return { texto: `A busca das modalidades${onde} libera ${quando} às ${hora}h: o plano gratuito da Apify faz uma cidade nova por dia. Depois desse horário, use o botão abaixo ou abra o estudo de novo.`, liberada: false };
}
