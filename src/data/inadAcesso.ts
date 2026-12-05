import type { InadAcesso, MonthData } from "@/data/dashboardData";

/** Os 3 grupos do cartão, pelas faixas do último acesso (as do "Último check-in"): [primeira faixa, última faixa]. */
export const GRUPOS_INAD = [
  { rotulo: "Ainda vem", detalhe: "última visita há até 15 dias", acao: "cobrar no balcão, na próxima visita", faixas: [0, 1] },
  { rotulo: "Sumindo", detalhe: "de 16 a 60 dias sem vir", acao: "ligar ou mandar mensagem, com convite para voltar", faixas: [2, 3] },
  { rotulo: "Parou", detalhe: "mais de 60 dias sem vir ou nunca veio", acao: "negociar antes que vire cancelamento", faixas: [4, 5] },
] as const;

export const somaGrupo = (faixas: number[], g: (typeof GRUPOS_INAD)[number]) => faixas.slice(g.faixas[0], g.faixas[1] + 1).reduce((n, v) => n + (v ?? 0), 0);

export interface QuadroInadAcesso {
  /** Dia da foto mais recente entre as unidades somadas. */
  em: string;
  faixas: number[];
  fora: number;
  unidades: { name: string; faixas: number[] }[];
  esperadas: number;
}

/** Soma as fotos das unidades do mês (a unidade escolhida ou todas as que o usuário vê). */
export function quadroInadAcesso(md: MonthData | undefined, unit: string | null): QuadroInadAcesso | null {
  if (!md) return null;
  const alvo = unit ? md.units.filter((u) => u.name === unit) : md.units;
  const com = alvo.filter((u): u is typeof u & { inadAcesso: InadAcesso } => !!u.inadAcesso);
  if (!com.length) return null;
  return {
    em: com.reduce((m, u) => (u.inadAcesso.em > m ? u.inadAcesso.em : m), ""),
    faixas: [0, 1, 2, 3, 4, 5].map((i) => com.reduce((n, u) => n + (u.inadAcesso.faixas[i] ?? 0), 0)),
    fora: com.reduce((n, u) => n + (u.inadAcesso.fora ?? 0), 0),
    unidades: com.map((u) => ({ name: u.name, faixas: u.inadAcesso.faixas })),
    esperadas: alvo.length,
  };
}
