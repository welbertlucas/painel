// Cadastro da unidade, guardado uma vez e lido por todas as escalas:
// - por equipe (administrativa / técnica): as pessoas de cada departamento e as regras do departamento
//   (sábado, domingo, feriado, turnos de fim de semana, cobertura, simultâneos);
// - por unidade: o horário de funcionamento (e de feriado) e as regras de jornada da rede.
// - por unidade também: os feriados estaduais e municipais (entram sozinhos em cada escala).
// O que é só do mês fica na escala: feriados nacionais e avulsos, dias sem folga, compensação de feriado, datas indisponíveis
// e os "ajustes só deste mês" (overrides).
import {
  DEPARTMENTS, DEPT_IDS, isHourlyDept, teamDepts, type BreakRule, type DayHours, type DeptConfig, type DeptId, type Employee, type Headcount, type LaborParams, type LocalHoliday, type ScheduleConfig, type Shift, type Team,
} from './types';
import { buildRange } from './calendar';
import { compensacaoDoDF } from './convencao';
import { JORNADA_ANTIGA, jornadaDaEscala, turnoNaJornada } from './defaults';
import { effectiveMinutes, shiftWithin } from './time';
import { mergeLocalHolidays } from './holidays';

/** Regras do departamento (tudo do departamento menos as pessoas e a inclusão na escala do mês). */
export type DeptRules = Omit<DeptConfig, 'id' | 'enabled' | 'headcount' | 'employees' | 'maxSimultaneous'>;

export interface RosterDept {
  headcount: Headcount;
  employees: Employee[];
  rules?: DeptRules;
}

export interface UnitRoster {
  departments: Partial<Record<DeptId, RosterDept>>;
}


/** Regras de jornada da rede: tudo menos o que é do gestor no mês (compensação de feriado, vigência e a confirmação de validação). */
export type UnitLabor = Omit<LaborParams, 'holidayWorkCompensation' | 'holidayCountsAsRest' | 'jornadaAnterior' | 'effectiveFrom' | 'validatedByLegal'>;

export interface UnitSettings {
  operatingHours: DayHours[];
  holidayHours: { start: string; end: string };
  /** Ausente: a unidade ainda não tem regras de jornada definidas pela rede. */
  labor?: UnitLabor | null;
  /** Feriados estaduais e municipais da unidade. */
  localHolidays?: LocalHoliday[];
}

/** JSON com as chaves em ordem (o banco não guarda a ordem das chaves). */
export function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}
const igualJson = (a: unknown, b: unknown) => stableStringify(a) === stableStringify(b);

const semDatasDoMes = (e: Employee): Employee => ({ ...structuredClone(e), unavailableDates: [] });

/** Cadastros antigos ainda guardam o máximo simultâneo: ele é ignorado. */
const semMax = (r: DeptRules & { maxSimultaneous?: number }): DeptRules => { const { maxSimultaneous: _m, ...x } = r; return x; };

export function deptRules(d: DeptConfig): DeptRules {
  const { id: _id, enabled: _en, headcount: _hc, employees: _emps, maxSimultaneous: _max, ...rules } = structuredClone(d);
  return rules;
}

function laborDaRede(l: LaborParams): UnitLabor {
  const { holidayWorkCompensation: _h, holidayCountsAsRest: _c, jornadaAnterior: _j, effectiveFrom: _e, validatedByLegal: _v, ...rest } = structuredClone(l);
  return rest;
}

/** Cadastro a partir de uma escala (só os departamentos da equipe da escala). */
export function rosterFromConfig(config: ScheduleConfig): UnitRoster {
  const departments: UnitRoster['departments'] = {};
  for (const id of teamDepts(config)) {
    const d = config.departments[id];
    departments[id] = { headcount: d.headcount, employees: d.employees.map(semDatasDoMes), rules: deptRules(d) };
  }
  return { departments };
}

export function settingsFromConfig(config: ScheduleConfig, withLabor = true): UnitSettings {
  return {
    operatingHours: structuredClone(config.operatingHours),
    holidayHours: { ...config.holidayHours },
    localHolidays: structuredClone(config.localHolidays ?? []),
    ...(withLabor ? { labor: laborDaRede(config.labor) } : {}),
  };
}

/** Coloca o cadastro na escala: pessoas sempre; regras do departamento só sem ajuste do mês. */
export function applyRoster(config: ScheduleConfig, roster: UnitRoster): ScheduleConfig {
  const c = structuredClone(config);
  for (const id of teamDepts(c)) {
    const r = roster.departments[id];
    if (!r) continue;
    const antes = new Map(c.departments[id].employees.map((e) => [e.id, e]));
    if (r.rules && !c.overrides?.deptRules) Object.assign(c.departments[id], semMax(structuredClone(r.rules)));
    c.departments[id].headcount = r.headcount;
    c.departments[id].employees = r.employees.map((e) => ({ ...structuredClone(e), unavailableDates: antes.get(e.id)?.unavailableDates ?? [] }));
  }
  return c;
}

/** Coloca o funcionamento e as regras de jornada da unidade na escala (o horário só sem ajuste do mês). */
export function applySettings(config: ScheduleConfig, s: UnitSettings): ScheduleConfig {
  const c = structuredClone(config);
  if (!c.overrides?.hours) {
    c.operatingHours = structuredClone(s.operatingHours);
    c.holidayHours = { ...s.holidayHours };
  }
  if (s.labor) {
    const { validatedByLegal: _v, ...regras } = structuredClone(s.labor) as UnitLabor & { validatedByLegal?: boolean };
    c.labor = { ...c.labor, ...regras };
    if (!regras.instrumentoColetivo) delete c.labor.instrumentoColetivo;
  }
  c.localHolidays = structuredClone(s.localHolidays ?? []);
  c.holidays = mergeLocalHolidays(c.holidays, c.localHolidays, buildRange(c.year, c.month).dates);
  return c;
}

export interface RosterDiff {
  added: string[];
  removed: string[];
  changed: string[];
  /** Outras diferenças: horário de funcionamento, regras de jornada, regras de um departamento. */
  other: string[];
}

const nome = (e: Employee) => e.name.trim() || 'sem nome';
const deptNome = (id: DeptId) => DEPARTMENTS.find((x) => x.id === id)?.name ?? id;

/** Diferenças entre a escala e o cadastro da unidade; null quando são iguais. */
export function rosterDiff(config: ScheduleConfig, cadastro: UnitRoster | null, settings?: UnitSettings | null): RosterDiff | null {
  const diff: RosterDiff = { added: [], removed: [], changed: [], other: [] };
  // Os dois lados na jornada do mês: a diferença só pelo corte das 8h24min não conta.
  const roster = cadastro ? cadastroNaJornada(config, cadastro) : null;
  const escala = structuredClone(config);
  ajustarTurnosAJornada(escala, jornadaDaEscala(escala).dailyNormalMinutes);
  for (const id of roster ? teamDepts(escala) : []) {
    const r = roster!.departments[id];
    if (!r) continue;
    const daEscala = escala.departments[id].employees;
    const doCadastro = new Map(r.employees.map((e) => [e.id, e]));
    for (const e of daEscala) {
      const c = doCadastro.get(e.id);
      if (!c) diff.removed.push(nome(e));
      else if (!igualJson(semDatasDoMes(e), semDatasDoMes(c))) diff.changed.push(nome(c));
    }
    const ids = new Set(daEscala.map((e) => e.id));
    for (const e of r.employees) if (!ids.has(e.id)) diff.added.push(nome(e));
    const pessoas = diff.added.length + diff.removed.length + diff.changed.length;
    if (!pessoas && daEscala.map((e) => e.id).join() !== r.employees.map((e) => e.id).join()) diff.other.push(`ordem de ${deptNome(id)}`);
    if (!pessoas && r.headcount !== escala.departments[id].headcount) diff.other.push(`quantidade de pessoas em ${deptNome(id)}`);
    if (r.rules && !config.overrides?.deptRules && !igualJson(semMax(r.rules), deptRules(escala.departments[id]))) diff.other.push(`regras de ${deptNome(id)}`);
  }
  if (settings) {
    if (!config.overrides?.hours && (!igualJson(settings.operatingHours, config.operatingHours) || !igualJson(settings.holidayHours, config.holidayHours)))
      diff.other.push('horário de funcionamento');
    if (settings.labor) {
      // Jornada diária e limite semanal são da rede pelo mês da escala: não contam como diferença do cadastro.
      const { validatedByLegal: _v, dailyNormalHours: _d, weeklyLimitHours: _w, ...regras } = settings.labor as UnitLabor & { validatedByLegal?: boolean };
      const { dailyNormalHours: _d2, weeklyLimitHours: _w2, ...daEscala } = laborDaRede(config.labor);
      if (!igualJson(regras, daEscala)) diff.other.push('regras de jornada');
    }
    const locais = settings.localHolidays ?? [];
    if (!igualJson(locais, config.localHolidays ?? []) || !igualJson(mergeLocalHolidays(config.holidays, locais, buildRange(config.year, config.month).dates), config.holidays))
      diff.other.push('feriados estaduais e municipais');
  }
  return diff.added.length || diff.removed.length || diff.changed.length || diff.other.length ? diff : null;
}

/** Frase curta com as diferenças ("Ana entrou; Bruno saiu; mudanças em Carla; horário de funcionamento"). */
export function describeDiff(d: RosterDiff): string {
  const lista = (xs: string[]) => (xs.length <= 3 ? xs.join(', ') : `${xs.slice(0, 3).join(', ')} e mais ${xs.length - 3}`);
  const partes: string[] = [];
  if (d.added.length) partes.push(`${lista(d.added)} ${d.added.length === 1 ? 'entrou' : 'entraram'}`);
  if (d.removed.length) partes.push(`${lista(d.removed)} ${d.removed.length === 1 ? 'saiu' : 'saíram'}`);
  if (d.changed.length) partes.push(`mudanças em ${lista(d.changed)}`);
  if (d.other.length) partes.push(`mudou: ${d.other.join(', ')}`);
  return partes.join('; ');
}

/**
 * Quem entra na escala, sem opção manual: na escala de uma equipe, Recepção e Serviços Gerais sempre entram;
 * Professores e Estagiários entram quando têm ao menos uma pessoa com nome (a unidade sem estagiários
 * simplesmente não os cadastra). Em escalas antigas, sem equipe, vale "tem alguém com nome".
 * Muda a configuração recebida; devolve true se algo mudou.
 */
export function autoIncludeDepts(c: ScheduleConfig): boolean {
  let mudou = false;
  for (const id of teamDepts(c)) {
    const d = c.departments[id];
    const temNome = d.employees.some((e) => e.name.trim().length >= 2);
    const entra = c.team && !isHourlyDept(id) ? true : temNome;
    if ((d.enabled !== false) !== entra) {
      d.enabled = entra;
      mudou = true;
    }
  }
  return mudou;
}

/**
 * Regras automáticas do cadastro: quem entra na escala (autoIncludeDepts) e sem limite de pessoas ao mesmo
 * tempo (o "máximo simultâneo" saiu do sistema: vale o tamanho da equipe). Devolve true se algo mudou.
 */
export function normalizeUnitRules(c: ScheduleConfig): boolean {
  let mudou = autoIncludeDepts(c);
  // Jornada da rede pelo mês da escala (Emenda 141/2026): limite semanal e jornada diária.
  const jornada = jornadaDaEscala(c);
  if (c.labor.weeklyLimitHours !== jornada.weeklyLimitHours) {
    c.labor.weeklyLimitHours = jornada.weeklyLimitHours;
    mudou = true;
  }
  if (c.labor.dailyNormalHours !== jornada.dailyNormalHours) {
    c.labor.dailyNormalHours = jornada.dailyNormalHours;
    mudou = true;
  }
  // Compensação entre dias sem acordo individual: só com a convenção do DF completa e vigente (Goiás fica fora).
  const compensa = compensacaoDoDF(c.labor.instrumentoColetivo, c.year, c.month);
  if (c.labor.compensationAllowed !== compensa) {
    c.labor.compensationAllowed = compensa;
    mudou = true;
  }
  if (ajustarTurnosAJornada(c, jornada.dailyNormalMinutes)) mudou = true;
  for (const id of DEPT_IDS) {
    const d = c.departments[id];
    const semLimite = Math.max(1, d.employees.length);
    if (d.maxSimultaneous !== semLimite) {
      d.maxSimultaneous = semLimite;
      mudou = true;
    }
  }
  return mudou;
}

/**
 * Turnos e horas semanais da jornada antiga (8h24min, 42h) ficam dentro da jornada do mês (decisão do dono, 07/12/2026:
 * encurtar sozinho). Só o excesso da regra antiga é cortado: turno que o gestor fez maior que 8h24min de propósito fica como
 * está (aparece o aviso de horas adicionais), e nada muda nas escalas com a jornada antiga.
 * Vale para quem tem jornada da rede (Recepção, Serviços Gerais e Professores); estagiários seguem a Lei do Estágio.
 * Horários ajustados à mão numa célula da escala não mudam.
 */
const DEPTS_DA_JORNADA = DEPT_IDS.filter((id) => id !== 'estagiarios');
const TURNOS_DO_DEPTO = ['saturdayShift', 'saturdayShift2', 'sundayShift', 'holidayShift'] as const;
const precisaCortar = (t: Shift, max: number) => { const ef = effectiveMinutes(t); return ef > max && ef <= JORNADA_ANTIGA.dailyNormalMinutes; };

/** Pessoa na jornada do mês: o fechamento entra mais tarde, os outros saem mais cedo; 42h contratadas viram as horas da semana. */
export function pessoaNaJornada(e: Employee, max: number, regras: BreakRule[], semana: number): Employee {
  const n = { ...e };
  if (precisaCortar(e.shift, max)) n.shift = turnoNaJornada(e.shift, max, regras, e.kind);
  if (e.weeklyPlannedHours > semana && e.weeklyPlannedHours <= JORNADA_ANTIGA.weeklyLimitHours) n.weeklyPlannedHours = semana;
  if (e.weeklyContractedHours > semana && e.weeklyContractedHours <= JORNADA_ANTIGA.weeklyLimitHours) n.weeklyContractedHours = semana;
  return n;
}
/** Turnos de sábado, domingo e feriado na jornada do mês: mantêm a janela (a academia continua coberta até fechar) e ganham intervalo maior. */
export function regrasNaJornada<T extends Partial<Pick<DeptConfig, typeof TURNOS_DO_DEPTO[number]>>>(d: T, max: number, regras: BreakRule[]): T {
  const n = { ...d };
  for (const campo of TURNOS_DO_DEPTO) {
    const t = d[campo];
    if (t && precisaCortar(t, max)) n[campo] = shiftWithin(t.start, t.end, max, regras);
  }
  return n;
}

export function ajustarTurnosAJornada(c: ScheduleConfig, maxMinutos: number): boolean {
  if (maxMinutos >= JORNADA_ANTIGA.dailyNormalMinutes) return false;
  let mudou = false;
  const regras = c.labor.breakRules;
  const semana = (maxMinutos * c.labor.workDaysPerWeek) / 60;
  for (const id of DEPTS_DA_JORNADA) {
    const d = c.departments[id];
    if (!d) continue;
    const n = regrasNaJornada(d, maxMinutos, regras);
    const pessoas = d.employees.map((e) => pessoaNaJornada(e, maxMinutos, regras, semana));
    if (!igualJson(n, d) || !igualJson(pessoas, d.employees)) { c.departments[id] = { ...n, employees: pessoas }; mudou = true; }
  }
  return mudou;
}

/** Cadastro visto na jornada do mês da escala, para comparar com ela sem acusar diferença só pelo corte das 8h24min. */
function cadastroNaJornada(config: ScheduleConfig, roster: UnitRoster): UnitRoster {
  const max = jornadaDaEscala(config).dailyNormalMinutes;
  if (max >= JORNADA_ANTIGA.dailyNormalMinutes) return roster;
  const regras = config.labor.breakRules, semana = (max * config.labor.workDaysPerWeek) / 60;
  const departments: UnitRoster['departments'] = {};
  for (const [id, r] of Object.entries(roster.departments) as [DeptId, RosterDept | undefined][]) {
    if (!r) continue;
    departments[id] = id === 'estagiarios' ? r : {
      ...r,
      employees: r.employees.map((e) => pessoaNaJornada(e, max, regras, semana)),
      ...(r.rules ? { rules: regrasNaJornada(r.rules, max, regras) } : {}),
    };
  }
  return { ...roster, departments };
}

const TEAMS_IDS: Team[] = ['administrativa', 'tecnica'];

/** Configuração da unidade inteira (os quatro departamentos) a partir dos cadastros das duas equipes. */
export function unitConfig(base: ScheduleConfig, rosters: Partial<Record<Team, UnitRoster | null>>, settings?: UnitSettings | null): ScheduleConfig {
  let c = structuredClone(base);
  delete c.overrides;
  for (const t of TEAMS_IDS) {
    const r = rosters[t];
    if (r) c = applyRoster({ ...c, team: t }, r);
  }
  delete c.team;
  if (settings) c = applySettings(c, settings);
  return c;
}

/** Separa a configuração da unidade inteira nos cadastros de cada equipe. */
export function rostersFromUnitConfig(c: ScheduleConfig): Record<Team, UnitRoster> {
  return {
    administrativa: rosterFromConfig({ ...c, team: 'administrativa' }),
    tecnica: rosterFromConfig({ ...c, team: 'tecnica' }),
  };
}
