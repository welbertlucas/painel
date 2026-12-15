// Jornada pela Emenda Constitucional 141/2026 (fim da 6x1), sem acordo coletivo para ampliar o dia (decisão do dono, 07/12/2026):
// até nov/2026, 8h24min e 42h; de dez/2026 a nov/2027, 8h e 42h; de dez/2027 em diante, 8h e 40h. Dados fictícios.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultScheduleConfig, jornadaDaRede, setJornadaStf, SHIFT_TEMPLATES, turnoNaJornada, DEFAULT_BREAK_RULES } from '../defaults';
import { generateSchedule } from '../generator';
import { normalizeUnitRules, rosterDiff, rosterFromConfig, settingsFromConfig } from '../roster';
import { applyGeneration, configSignature, createSchedule, normalizeSchedule } from '../scheduleOps';
import { effectiveMinutes } from '../time';
import { DEPT_IDS, type DeptId, type ScheduleConfig } from '../types';
import { configWith, FIVE, THREE } from './fixtures';

// Estes testes cobrem a regra com a chave "Jornada diária pela decisão do STF" desligada (8h por dia a partir de dez/2026).
beforeAll(() => setJornadaStf(false));
afterAll(() => setJornadaStf(true));

const JORNADA_DIAS = ['recepcao', 'apoio'] as DeptId[];

/** Escala do mês com a equipe padrão de 5 pessoas, já com as regras da rede aplicadas (como a tela faz ao abrir). */
function escala(year: number, month: number): ScheduleConfig {
  const c = configWith(year, month, { recepcao: FIVE, apoio: THREE });
  normalizeUnitRules(c);
  return c;
}

describe('Jornada da rede pela data da escala', () => {
  it('muda em dezembro de 2026 (8h por dia) e em dezembro de 2027 (40h por semana)', () => {
    expect(jornadaDaRede(2026, 11)).toEqual({ dailyNormalHours: 8.4, dailyNormalMinutes: 504, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2026, 12)).toEqual({ dailyNormalHours: 8, dailyNormalMinutes: 480, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2027, 11)).toEqual({ dailyNormalHours: 8, dailyNormalMinutes: 480, weeklyLimitHours: 42 });
    expect(jornadaDaRede(2027, 12)).toEqual({ dailyNormalHours: 8, dailyNormalMinutes: 480, weeklyLimitHours: 40 });
    expect(jornadaDaRede(2028, 1)).toEqual({ dailyNormalHours: 8, dailyNormalMinutes: 480, weeklyLimitHours: 40 });
    expect(defaultScheduleConfig(2027, 12).labor).toMatchObject({ dailyNormalHours: 8, weeklyLimitHours: 40 });
  });

  it('encurta o turno: o fechamento entra mais tarde e os outros saem mais cedo', () => {
    expect(turnoNaJornada(SHIFT_TEMPLATES.abertura, 480, DEFAULT_BREAK_RULES, 'abertura')).toMatchObject({ start: '05:00', end: '14:00' });
    expect(turnoNaJornada(SHIFT_TEMPLATES.intermediario_noite, 480, DEFAULT_BREAK_RULES, 'intermediario_noite')).toMatchObject({ start: '12:00', end: '21:00' });
    expect(turnoNaJornada(SHIFT_TEMPLATES.fechamento, 480, DEFAULT_BREAK_RULES, 'fechamento')).toMatchObject({ start: '14:00', end: '23:00' });
    for (const k of Object.keys(SHIFT_TEMPLATES) as (keyof typeof SHIFT_TEMPLATES)[])
      expect(effectiveMinutes(turnoNaJornada(SHIFT_TEMPLATES[k], 480, DEFAULT_BREAK_RULES, k))).toBe(480);
    // turno de 8h ou menos não muda
    expect(turnoNaJornada({ start: '08:00', end: '13:00', breakStart: null, breakEnd: null }, 480, DEFAULT_BREAK_RULES)).toEqual({ start: '08:00', end: '13:00', breakStart: null, breakEnd: null });
  });

  it('escalas até novembro de 2026 continuam iguais (8h24min e 42h)', () => {
    const c = configWith(2026, 11, { recepcao: FIVE, apoio: THREE });
    const antes = structuredClone(c.departments);
    normalizeUnitRules(c);
    expect(c.labor).toMatchObject({ dailyNormalHours: 8.4, weeklyLimitHours: 42 });
    for (const id of JORNADA_DIAS) {
      expect(c.departments[id].employees.map((e) => e.shift)).toEqual(antes[id].employees.map((e) => e.shift));
      expect(c.departments[id].saturdayShift).toEqual(antes[id].saturdayShift);
    }
  });

  for (const [y, m, limite] of [[2026, 12, 42], [2027, 12, 40], [2028, 1, 40]] as const) {
    it(`escala de ${String(m).padStart(2, '0')}/${y}: todo dia até 8h, toda semana até ${limite}h e sem aviso de jornada`, () => {
      const c = escala(y, m);
      expect(c.labor).toMatchObject({ dailyNormalHours: 8, weeklyLimitHours: limite });
      for (const id of DEPT_IDS.filter((d) => d !== 'estagiarios'))
        for (const e of c.departments[id].employees) {
          expect(effectiveMinutes(e.shift)).toBeLessThanOrEqual(480);
          expect(e.weeklyContractedHours).toBeLessThanOrEqual(40);
        }
      const r = generateSchedule(c);
      for (const id of JORNADA_DIAS) {
        const { resolved } = r.analysis.depts[id];
        resolved.cells.forEach((linha) => {
          for (const cel of linha) if (cel.status === 'T') expect(cel.minutes).toBeLessThanOrEqual(480);
          for (let w = 0; w < resolved.ctx.range.weeks.length; w++)
            expect(linha.slice(w * 7, w * 7 + 7).reduce((a, cel) => a + (cel.status === 'T' ? cel.minutes : 0), 0)).toBeLessThanOrEqual(limite * 60);
        });
      }
      const codes = r.analysis.alerts.map((a) => a.code);
      expect(codes).not.toContain('LIMITE_SEMANAL');
      expect(codes).not.toContain('HORAS_ADICIONAIS_DIA');
      expect(codes).not.toContain('ABERTURA_DESCOBERTA');
      expect(codes).not.toContain('FECHAMENTO_DESCOBERTO');
    });
  }

  it('escala de dez/2026 já gerada com 8h24min fica como estava; a do mês seguinte segue a regra nova', () => {
    // Escala gerada antes da mudança: jornada antiga gravada (simula o que está salvo no banco).
    const antiga = configWith(2026, 12, { recepcao: FIVE, apoio: THREE });
    Object.assign(antiga.labor, { dailyNormalHours: 8.4 });
    for (const id of JORNADA_DIAS) antiga.departments[id].employees.forEach((e, i) => { e.shift = { ...SHIFT_TEMPLATES[e.kind] }; void i; });
    const salva = applyGeneration(createSchedule(2026, 12, antiga), generateSchedule(antiga), 0);
    delete salva.config.labor.jornadaAnterior;

    const aberta = normalizeSchedule(salva);
    expect(aberta.config.labor.jornadaAnterior).toBe(true);
    normalizeUnitRules(aberta.config);
    expect(aberta.config.labor).toMatchObject({ dailyNormalHours: 8.4, weeklyLimitHours: 42 });
    expect(aberta.config.departments.recepcao.employees[0].shift).toEqual(SHIFT_TEMPLATES.abertura);

    // Escala nova a partir dela (janeiro de 2027): sem a marca, com 8h por dia.
    const nova = createSchedule(2027, 1, aberta.config);
    expect(nova.config.labor.jornadaAnterior).toBeUndefined();
    normalizeUnitRules(nova.config);
    expect(nova.config.labor.dailyNormalHours).toBe(8);
    expect(effectiveMinutes(nova.config.departments.recepcao.employees[0].shift)).toBe(480);
  });

  it('escala sem geração e escala de novembro de 2026 não recebem a marca de jornada antiga', () => {
    const rascunho = createSchedule(2026, 12, configWith(2026, 12, { recepcao: FIVE, apoio: THREE }));
    expect(normalizeSchedule(rascunho).config.labor.jornadaAnterior).toBeUndefined();
    const nov = configWith(2026, 11, { recepcao: FIVE, apoio: THREE });
    const geradaNov = applyGeneration(createSchedule(2026, 11, nov), generateSchedule(nov), 0);
    expect(normalizeSchedule(geradaNov).config.labor.jornadaAnterior).toBeUndefined();
  });

  it('escala de 2027 vinda de uma de novembro de 2026: sábado e feriado continuam cobrindo até a academia fechar', () => {
    const nov = configWith(2026, 11, { recepcao: FIVE, apoio: THREE });
    const jan = createSchedule(2027, 1, nov).config;
    normalizeUnitRules(jan);
    for (const id of JORNADA_DIAS) {
      const d = jan.departments[id];
      expect(d.saturdayShift.end).toBe(jan.operatingHours[6].end);
      expect(d.holidayShift.end).toBe(jan.holidayHours.end);
      expect(effectiveMinutes(d.saturdayShift)).toBeLessThanOrEqual(480);
      expect(effectiveMinutes(d.holidayShift)).toBeLessThanOrEqual(480);
    }
    const codes = generateSchedule(jan).analysis.alerts.map((a) => a.code);
    for (const c of ['LIMITE_SEMANAL', 'HORAS_ADICIONAIS_DIA', 'ABERTURA_DESCOBERTA', 'FECHAMENTO_DESCOBERTO']) expect(codes).not.toContain(c);
  });

  it('não mexe no que não é da regra antiga: meses até nov/2026 e turnos maiores que 8h24min feitos pelo gestor', () => {
    const longo = { start: '08:00', end: '18:00', breakStart: '12:00', breakEnd: '13:00' }; // 9h efetivas
    for (const [y, m] of [[2026, 11], [2026, 12]] as const) {
      const c = configWith(y, m, { recepcao: FIVE, apoio: THREE });
      Object.assign(c.departments.recepcao.employees[0], { shift: { ...longo }, weeklyContractedHours: 44, weeklyPlannedHours: 44 });
      normalizeUnitRules(c);
      expect(c.departments.recepcao.employees[0]).toMatchObject({ shift: longo, weeklyContractedHours: 44, weeklyPlannedHours: 44 });
    }
  });

  it('a marca de jornada antiga não deixa a escala desatualizada', () => {
    const c = configWith(2026, 12, { recepcao: FIVE, apoio: THREE });
    const antes = configSignature(c);
    c.labor.jornadaAnterior = true;
    expect(configSignature(c)).toBe(antes);
  });

  it('escala nova não aparece como diferente do cadastro só pelo corte das 8h24min', () => {
    const nov = configWith(2026, 11, { recepcao: FIVE, apoio: THREE });
    nov.team = 'administrativa';
    const cadastro = rosterFromConfig(nov), settings = settingsFromConfig(nov);
    const dez = createSchedule(2026, 12, nov).config;
    normalizeUnitRules(dez);
    expect(rosterDiff(dez, cadastro, settings)).toBeNull();
  });
});
