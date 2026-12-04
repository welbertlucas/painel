import { dashboardData, type Safras } from "@/data/dashboardData";

/** Safras com menos alunos que isso aparecem apagadas e ficam fora das médias (poucas saídas já mudam muito a %). */
export const SAFRA_MINIMA = 30;
/** As médias de retenção usam as safras mais recentes que já chegaram ao mês de casa pedido. */
export const SAFRAS_NA_MEDIA = 12;

export interface LinhaSafra {
  mes: string;
  entraram: number;
  ativos: number[];
  /** % ainda ativos em cada mês de casa (k = 0 é o fim do mês de entrada); null sem ninguém na safra. */
  pct: (number | null)[];
}

export interface QuadroSafras { ate: string; linhas: LinhaSafra[]; unidades: number; esperadas: number }

/** Soma as safras de várias unidades (o mesmo mês de entrada se junta) e calcula a % de cada mês de casa. */
export function quadroDeSafras(fotos: Safras[], esperadas = fotos.length): QuadroSafras | null {
  if (!fotos.length) return null;
  const por = new Map<string, { entraram: number; ativos: number[] }>();
  for (const f of fotos) {
    for (const [mes, entraram, ativos] of f.linhas) {
      const l = por.get(mes) ?? { entraram: 0, ativos: [] };
      l.entraram += entraram;
      ativos.forEach((n, k) => { l.ativos[k] = (l.ativos[k] ?? 0) + n; });
      por.set(mes, l);
    }
  }
  const linhas = [...por].sort((a, b) => a[0].localeCompare(b[0])).map(([mes, l]) => ({
    mes, entraram: l.entraram, ativos: l.ativos, pct: l.ativos.map((n) => (l.entraram > 0 ? (n / l.entraram) * 100 : null)),
  }));
  return { ate: fotos.reduce((m, f) => (f.ate > m ? f.ate : m), fotos[0].ate), linhas, unidades: fotos.length, esperadas };
}

/**
 * Retenção média depois de `k` meses de casa: alunos ainda ativos ÷ alunos que entraram, somando as `SAFRAS_NA_MEDIA` safras mais
 * recentes que já chegaram a esse mês e têm pelo menos `SAFRA_MINIMA` alunos. null se nenhuma chegou.
 */
export function retencaoMedia(linhas: LinhaSafra[], k: number): { pct: number; safras: number } | null {
  const usadas = linhas.filter((l) => l.ativos[k] !== undefined && l.entraram >= SAFRA_MINIMA).slice(-SAFRAS_NA_MEDIA);
  const entraram = usadas.reduce((s, l) => s + l.entraram, 0);
  if (!entraram) return null;
  return { pct: (usadas.reduce((s, l) => s + l.ativos[k], 0) / entraram) * 100, safras: usadas.length };
}

/** Foto mais recente das safras de cada unidade (vale para qualquer mês escolhido: são sempre os meses fechados até a última carga). */
export function safrasMaisRecente(unit: string | null, nomes: string[]): QuadroSafras | null {
  const fotos: Safras[] = [];
  for (const nome of unit ? [unit] : nomes) {
    for (const d of [...dashboardData].reverse()) {
      const u = d.units.find((x) => x.name === nome);
      if (u?.safras) { fotos.push(u.safras); break; }
    }
  }
  return quadroDeSafras(fotos, unit ? 1 : nomes.length);
}
