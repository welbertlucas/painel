// Chave da rede "Jornada diária pela decisão do STF" (plenário de 15/12/2026, voto do min. Flávio Dino), instrumento coletivo do DF
// e exceção das 8 folgas. Dados fictícios.
import { afterEach, describe, expect, it } from 'vitest';
import { compensacaoDoDF, instrumentoVigente } from '../convencao';
import { defaultScheduleConfig, FUNDAMENTO_JORNADA_STF, jornadaDaRede, jornadaStfAtiva, setJornadaStf } from '../defaults';
import { generateSchedule } from '../generator';
import { normalizeUnitRules } from '../roster';
import { analyzeSchedule } from '../analyze';
import { buildRange } from '../calendar';
import { normalizeSchedule, createSchedule } from '../scheduleOps';
import type { InstrumentoColetivo } from '../types';
import { configWith, FIVE, THREE } from './fixtures';

afterEach(() => setJornadaStf(true));

const DF: InstrumentoColetivo = { registro: 'DF000203/2026', vigenteDesde: '2026-12-01', uf: 'DF' };

describe('Jornada pela decisão do STF', () => {
  it('vem ligada: dez/2026 a nov/2027 com 8h24min e 42h; a virada para 40h em dez/2027 não muda', () => {
    expect(jornadaStfAtiva()).toBe(true);
    expect(jornadaDaRede(2026, 11)).toEqual({ dailyNormalHours: 8.4, dailyNormalMinutes: 504, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2026, 12)).toEqual({ dailyNormalHours: 8.4, dailyNormalMinutes: 504, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2027, 11)).toEqual({ dailyNormalHours: 8.4, dailyNormalMinutes: 504, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2027, 12)).toEqual({ dailyNormalHours: 8, dailyNormalMinutes: 480, weeklyLimitHours: 40 });
    expect(defaultScheduleConfig(2026, 12).labor).toMatchObject({ dailyNormalHours: 8.4, weeklyLimitHours: 42 });
  });

  it('desligada, mantém as 8h por dia', () => {
    setJornadaStf(false);
    expect(jornadaDaRede(2026, 12)).toEqual({ dailyNormalHours: 8, dailyNormalMinutes: 480, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2026, 11).dailyNormalHours).toBe(8.4);
  });

  it('guarda o fundamento em texto, sem data final', () => {
    expect(FUNDAMENTO_JORNADA_STF).toMatch(/STF/);
    expect(FUNDAMENTO_JORNADA_STF).toMatch(/Flávio Dino/);
    expect(FUNDAMENTO_JORNADA_STF).toMatch(/15\/12\/2026/);
  });

  it('ligada, não muda a jornada contratada de ninguém (42h continuam 42h)', () => {
    const c = configWith(2026, 12, { recepcao: FIVE, apoio: THREE });
    const antes = (['recepcao', 'apoio'] as const).flatMap((id) => c.departments[id].employees.map((e) => e.weeklyContractedHours));
    normalizeUnitRules(c);
    const depois = (['recepcao', 'apoio'] as const).flatMap((id) => c.departments[id].employees.map((e) => e.weeklyContractedHours));
    expect(depois).toEqual(antes);
    expect(depois.every((h) => h === 42)).toBe(true);
  });

  it('escala de dezembro salva com 8h abre com a regra da rede e a semana segue em 42h', () => {
    setJornadaStf(false);
    const s = createSchedule(2026, 12);
    const salva = JSON.parse(JSON.stringify(s));
    setJornadaStf(true);
    const aberta = normalizeSchedule(salva);
    normalizeUnitRules(aberta.config);
    expect(aberta.config.labor).toMatchObject({ dailyNormalHours: 8.4, weeklyLimitHours: 42 });
  });
});

describe('Instrumento coletivo', () => {
  it('só vale completo e vigente no mês', () => {
    expect(instrumentoVigente(DF, 2026, 12)).toBe(true);
    expect(instrumentoVigente({ ...DF, registro: ' ' }, 2026, 12)).toBe(false);
    expect(instrumentoVigente({ ...DF, uf: '' }, 2026, 12)).toBe(false);
    expect(instrumentoVigente({ ...DF, vigenteDesde: '2027-01-01' }, 2026, 12)).toBe(false);
    expect(instrumentoVigente({ ...DF, vigenteAte: '2026-11-30' }, 2026, 12)).toBe(false);
    expect(instrumentoVigente(undefined, 2026, 12)).toBe(false);
  });

  it('compensação sem acordo individual só no DF: Goiás fica fora', () => {
    expect(compensacaoDoDF(DF, 2026, 12)).toBe(true);
    expect(compensacaoDoDF({ ...DF, uf: 'go' }, 2026, 12)).toBe(false);
    expect(compensacaoDoDF({ ...DF, registro: '' }, 2026, 12)).toBe(false);
  });

  it('normalizar liga e desliga compensationAllowed conforme o instrumento', () => {
    const c = configWith(2026, 12, { recepcao: FIVE, apoio: THREE });
    normalizeUnitRules(c);
    expect(c.labor.compensationAllowed).toBe(false);
    c.labor.instrumentoColetivo = { ...DF };
    normalizeUnitRules(c);
    expect(c.labor.compensationAllowed).toBe(true);
    c.labor.instrumentoColetivo = { ...DF, uf: 'GO' };
    normalizeUnitRules(c);
    expect(c.labor.compensationAllowed).toBe(false);
  });

  it('com a convenção do DF, dia de até 10h e semana de até 42h viram informação, não atenção', () => {
    const c = configWith(2026, 12, { recepcao: FIVE, apoio: THREE });
    normalizeUnitRules(c);
    c.labor.instrumentoColetivo = { ...DF };
    normalizeUnitRules(c);
    const comTurnoLongo = structuredClone(c);
    const turno = comTurnoLongo.departments.recepcao.employees[0].shift;
    turno.end = '15:30';
    const alertas = generateSchedule(comTurnoLongo).analysis.alerts.filter((a) => a.code === 'HORAS_ADICIONAIS_DIA');
    expect(alertas.length).toBeGreaterThan(0);
    expect(alertas.every((a) => a.severity === 'info')).toBe(true);
  });
});

describe('Exceção das 8 folgas no mês', () => {
  /** Escala gerada e uma semana completa do primeiro colaborador da recepção com só 1 folga (as outras seguem como estavam). */
  function comUmaFolgaA_Menos(instrumento: InstrumentoColetivo | undefined) {
    const c = configWith(2026, 12, { recepcao: FIVE, apoio: THREE });
    if (instrumento) c.labor.instrumentoColetivo = { ...instrumento };
    normalizeUnitRules(c);
    const g = generateSchedule(c);
    const cells = structuredClone(g.cells!);
    // Alguém com 9 folgas ou mais no mês (para sobrarem 8), numa semana com 2 folgas e sem feriado. Quem e quando dependem do rodízio.
    const folgas = (id: string, dias: string[]) => dias.filter((d) => cells[id][d].status === 'F');
    const [emp, folga] = c.departments.recepcao.employees
      .filter((e) => folgas(e.id, Object.keys(cells[e.id]).filter((d) => d.startsWith('2026-12'))).length >= 9) // só as do mês contam
      .flatMap((e) => buildRange(2026, 12).weeks
        .filter((w) => !w.partial && folgas(e.id, w.dates).length === 2 && w.dates.every((d) => cells[e.id][d].status !== 'FE'))
        .map((w) => [e.id, folgas(e.id, w.dates)[0]]))[0];
    cells[emp][folga] = { ...cells[emp][folga], status: 'T', source: 'manual' };
    const total = Object.values(cells[emp]).filter((x) => x.status === 'F').length;
    return { c, cells, total };
  }

  it('sem instrumento coletivo, semana com 1 folga continua sendo erro crítico', () => {
    const { c, cells } = comUmaFolgaA_Menos(undefined);
    const codes = analyzeSchedule(c, cells).alerts.map((a) => a.code);
    expect(codes).toContain('MODELO_5X2');
    expect(codes).not.toContain('FOLGAS_AGRUPADAS');
  });

  it('com instrumento e 8 folgas ou mais no mês, vira aviso explicando a exceção', () => {
    const { c, cells, total } = comUmaFolgaA_Menos(DF);
    const alertas = analyzeSchedule(c, cells).alerts;
    expect(total).toBeGreaterThanOrEqual(8);
    const a = alertas.find((x) => x.code === 'FOLGAS_AGRUPADAS');
    expect(a?.severity).toBe('atencao');
    expect(a?.message).toContain('DF000203/2026');
    expect(a?.message).toContain('cláusulas terceira e quarta');
    expect(a?.suggestion).toMatch(/limite de 42h na semana continua valendo/);
    expect(alertas.map((x) => x.code)).not.toContain('MODELO_5X2');
  });
});
