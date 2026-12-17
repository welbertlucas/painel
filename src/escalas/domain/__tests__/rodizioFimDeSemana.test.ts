import { describe, expect, it } from 'vitest';
import { generateSchedule } from '../generator';
import type { ShiftKind } from '../types';
import { configWith, FIVE, THREE } from './fixtures';

// Equipes INVENTADAS.
const QUATRO: ShiftKind[] = ['abertura', 'intermediario', 'fechamento', 'fechamento'];

/** Sábados e domingos trabalhados no mês por cada pessoa da recepção. */
function diasDeFimDeSemana(kinds: ShiftKind[], mes: number) {
  const r = generateSchedule(configWith(2027, mes, { recepcao: kinds, apoio: FIVE.slice(0, 4) }));
  const dias = kinds.map((_, i) => Object.entries(r.cells[`recepcao-${i + 1}`])
    .filter(([d, c]) => Number(d.slice(5, 7)) === mes && [0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()) && c.status === 'T').length);
  return { dias, criticos: r.analysis.counts.critico };
}

describe('rodízio de fim de semana', () => {
  // Antes do rodízio, estas equipes davam 1/2/3/2 e 2/4/2: o mesmo turno trabalhava bem menos fins de semana.
  it.each([['4 pessoas', QUATRO], ['3 pessoas', THREE]] as const)('%s: a diferença entre quem mais e quem menos trabalha é de no máximo 1 dia', (_n, kinds) => {
    for (const mes of [2, 3, 4]) {
      const { dias, criticos } = diasDeFimDeSemana([...kinds], mes);
      expect(Math.max(...dias) - Math.min(...dias), `mês ${mes}: ${dias.join('/')}`).toBeLessThanOrEqual(1);
      expect(criticos).toBe(0);
    }
  });

  it('não cria conflito obrigatório a mais que o peso antigo', () => {
    const config = configWith(2027, 2, { recepcao: ['abertura', 'fechamento'], apoio: FIVE });
    expect(generateSchedule(config).analysis.counts.critico).toBeLessThanOrEqual(generateSchedule(config, { weekendWeight: 3 }).analysis.counts.critico);
  });
});
