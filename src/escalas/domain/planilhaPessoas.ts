// Cadastro da equipe por planilha: como cada linha do modelo vira uma pessoa do cadastro.
// Regras de jornada e horário da academia não vão na planilha: continuam vindo do Atlas.
// Quem já está cadastrado mantém o id (e com ele cobertura, horários por dia e ausências do mês).
import { newEmployee, newIntern, SHIFT_TEMPLATES } from './defaults';
import { normalizeUnitRules } from './roster';
import { validateConfig } from './schema';
import { formatShift, isValidTime, shiftErrors, suggestShiftWithBreak } from './time';
import {
  DEPARTMENTS, DEPT_IDS, isHourlyDept, maxTeamSize, SHIFT_KIND_LABEL, TEAMS, deptName,
  type DeptId, type Employee, type ScheduleConfig, type ShiftKind, type Weekday,
} from './types';
import { isValidIsoDate } from './calendar';

export const COLUNAS = [
  'ID', 'Nome', 'Departamento', 'Turno', 'Entrada', 'Saída', 'Início do intervalo', 'Fim do intervalo', 'Horas por semana',
  'Regime', 'Dias fixos', 'Nunca trabalha em', 'Folga de preferência', 'Férias', 'Ativo',
] as const;
export type Coluna = typeof COLUNAS[number];
/** Uma linha da planilha, já em texto (horários em HH:MM). */
export type Linha = Partial<Record<Coluna, string>> & { numero: number };

export const REGIMES = ['5x2', 'Fim de semana', 'Dias fixos'] as const;
export const TURNOS = Object.values(SHIFT_KIND_LABEL);
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

const chave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const diasEmTexto = (dias: Weekday[]) => [...dias].sort((a, b) => a - b).map((d) => DIAS[d]).join(', ');
const dataBr = (iso: string) => iso.split('-').reverse().join('/');
export const feriasEmTexto = (f: Employee['vacations']) => (f ?? []).map((v) => `${dataBr(v.start)} a ${dataBr(v.end)}`).join('; ');

/** As linhas do modelo já preenchidas com quem está cadastrado. */
export function linhasDoCadastro(config: ScheduleConfig): Linha[] {
  const pessoas = DEPT_IDS.flatMap((d) => config.departments[d].employees.filter((e) => e.name.trim()).map((e) => ({ d, e })));
  return pessoas.map(({ d, e }, i) => ({
    numero: i + 2,
    ID: e.id,
    Nome: e.name,
    Departamento: deptName(d),
    Turno: isHourlyDept(d) ? '' : SHIFT_KIND_LABEL[e.kind],
    Entrada: e.shift.start,
    Saída: e.shift.end,
    'Início do intervalo': e.shift.breakStart ?? '',
    'Fim do intervalo': e.shift.breakEnd ?? '',
    'Horas por semana': String(e.weeklyContractedHours).replace('.', ','),
    Regime: e.fixedDays?.length ? 'Dias fixos' : e.weekendOnly ? 'Fim de semana' : '5x2',
    'Dias fixos': diasEmTexto(e.fixedDays ?? []),
    'Nunca trabalha em': diasEmTexto(([0, 1, 2, 3, 4, 5, 6] as Weekday[]).filter((w) => !e.availableWeekdays.includes(w))),
    'Folga de preferência': diasEmTexto(e.preferredOffWeekdays),
    Férias: feriasEmTexto(e.vacations),
    Ativo: e.active ? 'Sim' : 'Não',
  }));
}

function lerDias(texto: string): Weekday[] | null {
  const dias = new Set<Weekday>();
  for (const parte of texto.split(/[,;/]+|\se\s/).map(chave).filter(Boolean)) {
    const i = DIAS.findIndex((d) => parte.startsWith(chave(d)));
    if (i < 0) return null;
    dias.add(i as Weekday);
  }
  return [...dias].sort((a, b) => a - b);
}

function lerFerias(texto: string): { start: string; end: string }[] | null {
  const periodos: { start: string; end: string }[] = [];
  for (const parte of texto.split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s*(?:a|até|-)\s*(\d{1,2})\/(\d{1,2})\/(\d{4})$/i.exec(parte);
    if (!m) return null;
    const iso = (d: string, mes: string, a: string) => `${a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}`;
    const start = iso(m[1], m[2], m[3]), end = iso(m[4], m[5], m[6]);
    if (!isValidIsoDate(start) || !isValidIsoDate(end) || end < start) return null;
    periodos.push({ start, end });
  }
  return periodos;
}

const horaCurta = (s: string) => {
  const m = /^(\d{1,2})(?:\s*[:h]\s*(\d{2})?)?(?::00)?$/i.exec(s.trim());
  const v = m ? `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` : s.trim();
  return isValidTime(v) ? v : null;
};

export interface Importacao {
  /** A configuração da unidade como ficará se a pessoa confirmar (nula quando há erro). */
  config: ScheduleConfig | null;
  /** Impedem a importação, com o número da linha. */
  erros: string[];
  /** O que o Atlas completou ou ajustou. */
  avisos: string[];
  /** O que ainda falta para gerar a escala com essas pessoas. */
  pendencias: string[];
  entram: string[];
  mudam: string[];
  /** Cadastrados que não estão na planilha (ficam, a menos que se peça para tirar). */
  ausentes: string[];
}

/** Junta a planilha ao cadastro. Não grava nada: devolve como ficaria. */
export function importarLinhas(atual: ScheduleConfig, linhas: Linha[], opcoes: { tirarAusentes?: boolean } = {}): Importacao {
  const r: Importacao = { config: null, erros: [], avisos: [], pendencias: [], entram: [], mudam: [], ausentes: [] };
  const c = structuredClone(atual);
  const cadastrados = DEPT_IDS.flatMap((d) => c.departments[d].employees.filter((e) => e.name.trim()).map((e) => ({ d, e })));
  const usados = new Set<string>();
  const nomes = new Set<string>();
  const novos: { d: DeptId; e: Employee }[] = [];
  const trocados = new Map<string, { d: DeptId; e: Employee }>();
  const escritos = new Map<string, string>();

  for (const linha of linhas) {
    const v = (col: Coluna) => (linha[col] ?? '').trim();
    if (COLUNAS.every((col) => col === 'ID' || !v(col))) continue;
    const erro = (msg: string) => r.erros.push(`Linha ${linha.numero}: ${msg}`);
    const antes = r.erros.length;
    const nome = v('Nome').replace(/\s+/g, ' ');
    if (nome.length < 2) { erro('falta o nome.'); continue; }
    if (nome.length > 80) { erro('nome com mais de 80 letras.'); continue; }
    if (nomes.has(chave(nome))) { erro(`${nome} aparece duas vezes.`); continue; }
    nomes.add(chave(nome));
    const dept = DEPARTMENTS.find((x) => chave(x.name) === chave(v('Departamento')))?.id;
    if (!dept) { erro(`departamento de ${nome} não reconhecido (use ${DEPARTMENTS.map((x) => x.name).join(', ')}).`); continue; }

    const achado = cadastrados.find((x) => x.e.id === v('ID') && !usados.has(x.e.id))
      ?? cadastrados.find((x) => chave(x.e.name) === chave(nome) && !usados.has(x.e.id));
    if (achado) usados.add(achado.e.id);
    const base = achado ? structuredClone(achado.e) : dept === 'estagiarios' ? newIntern() : newEmployee(dept, 'abertura');
    const e: Employee = { ...base, name: nome, dept };
    const mudouDept = !!achado && achado.d !== dept;
    if (mudouDept) e.coveredBy = [];

    let kind: ShiftKind = e.kind;
    if (v('Turno') && !isHourlyDept(dept)) {
      const k = (Object.keys(SHIFT_KIND_LABEL) as ShiftKind[]).find((x) => chave(SHIFT_KIND_LABEL[x]) === chave(v('Turno')));
      if (!k) erro(`turno de ${nome} não reconhecido (use ${TURNOS.join(', ')}).`);
      else kind = k;
    } else if (!achado && !isHourlyDept(dept)) erro(`falta o turno de ${nome}.`);
    e.kind = kind;

    const padrao = dept === 'estagiarios' ? e.shift : SHIFT_TEMPLATES[kind];
    const hora = (col: Coluna) => {
      if (!v(col)) return '';
      const h = horaCurta(v(col));
      if (h === null) erro(`"${v(col)}" não é um horário (coluna ${col}, use 06:00).`);
      return h ?? '';
    };
    const [ini, fim, pIni, pFim] = [hora('Entrada'), hora('Saída'), hora('Início do intervalo'), hora('Fim do intervalo')];
    const habitual = achado ? e.shift : padrao;
    const start = ini || habitual.start, end = fim || habitual.end;
    if (pIni || pFim) e.shift = { start, end, breakStart: pIni || null, breakEnd: pFim || null };
    else if (start === habitual.start && end === habitual.end) e.shift = { ...habitual };
    else {
      e.shift = suggestShiftWithBreak(start, end, c.labor.breakRules);
      if (r.erros.length === antes && e.shift.breakStart) r.avisos.push(`${nome}: intervalo em branco, o Atlas pôs ${e.shift.breakStart} às ${e.shift.breakEnd}.`);
    }
    if (r.erros.length === antes) for (const m of shiftErrors(e.shift, `Horário de ${nome}`)) erro(m);

    if (v('Horas por semana')) {
      const h = Number(v('Horas por semana').replace(',', '.').replace(/\s*h(oras)?$/i, ''));
      if (!Number.isFinite(h) || h < 1 || h > 60) erro(`horas por semana de ${nome} inválidas.`);
      else if (!achado || h !== e.weeklyContractedHours) { e.weeklyContractedHours = h; e.weeklyPlannedHours = h; }
    }

    const regime = v('Regime') ? REGIMES.find((x) => chave(x) === chave(v('Regime'))) : '5x2';
    const dias = (col: Coluna) => {
      const d = lerDias(v(col));
      if (d === null) erro(`dias de ${nome} não reconhecidos (coluna ${col}, use seg, ter, qua…).`);
      return d ?? [];
    };
    if (!regime) erro(`regime de ${nome} não reconhecido (use ${REGIMES.join(', ')}).`);
    else {
      const fixos = regime === 'Dias fixos' ? dias('Dias fixos') : [];
      if (regime === 'Dias fixos' && !fixos.length) erro(`${nome}: informe os dias fixos.`);
      if (regime === 'Fim de semana') e.weekendOnly = true; else delete e.weekendOnly;
      if (fixos.length) e.fixedDays = fixos; else { delete e.fixedDays; delete e.fixedShifts; }
    }
    const nunca = dias('Nunca trabalha em');
    e.availableWeekdays = ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).filter((w) => !nunca.includes(w));
    e.preferredOffWeekdays = dias('Folga de preferência');
    const ferias = lerFerias(v('Férias'));
    if (ferias === null) erro(`férias de ${nome}: use 01/12/2026 a 15/12/2026.`);
    else if (ferias.length) e.vacations = ferias; else delete e.vacations;
    const ativo = chave(v('Ativo') || 'sim');
    if (ativo !== 'sim' && ativo !== 'nao') erro(`coluna Ativo de ${nome}: use Sim ou Não.`);
    e.active = ativo !== 'nao';

    escritos.set(e.id, formatShift(e.shift));
    if (achado) trocados.set(achado.e.id, { d: dept, e });
    else { novos.push({ d: dept, e }); r.entram.push(`${nome} (${deptName(dept)})`); }
  }
  if (!trocados.size && !novos.length && !r.erros.length) r.erros.push('A planilha não tem nenhuma pessoa.');
  if (r.erros.length) return r;

  const comLinhas = new Set<DeptId>([...trocados.values(), ...novos].map((x) => x.d));
  for (const { d, e } of cadastrados) {
    if (usados.has(e.id)) continue;
    r.ausentes.push(`${e.name} (${deptName(d)})`);
  }
  for (const d of DEPT_IDS) {
    const lista: Employee[] = [];
    for (const e of atual.departments[d].employees) {
      const novo = trocados.get(e.id);
      if (novo) { if (novo.d === d) lista.push(novo.e); }
      // vagas em branco somem quando a planilha traz gente para o departamento
      else if (!e.name.trim()) { if (!comLinhas.has(d)) lista.push(structuredClone(e)); }
      else if (!(opcoes.tirarAusentes && comLinhas.has(d))) lista.push(structuredClone(e));
    }
    for (const x of trocados.values()) if (x.d === d && !lista.some((e) => e.id === x.e.id)) lista.push(x.e);
    lista.push(...novos.filter((x) => x.d === d).map((x) => x.e));
    const ids = new Set(lista.map((e) => e.id));
    for (const e of lista) if (e.coveredBy) e.coveredBy = e.coveredBy.filter((id) => ids.has(id));
    const dep = c.departments[d];
    const mexeu = comLinhas.has(d) || lista.length !== dep.employees.length;
    dep.employees = lista;
    if (mexeu && lista.length) dep.headcount = lista.length;
    if (lista.length > maxTeamSize(d)) r.erros.push(`${deptName(d)}: ${lista.length} pessoas, o máximo é ${maxTeamSize(d)}.`);
  }
  if (r.erros.length) return r;

  normalizeUnitRules(c);
  const antigos = new Map(cadastrados.map((x) => [x.e.id, x.e]));
  for (const d of DEPT_IDS) {
    for (const e of c.departments[d].employees) {
      const escrito = escritos.get(e.id);
      if (escrito && escrito !== formatShift(e.shift)) r.avisos.push(`${e.name}: o horário passa da jornada da rede e fica ${formatShift(e.shift)}.`);
      const a = antigos.get(e.id);
      if (a && JSON.stringify(ordenado(a)) !== JSON.stringify(ordenado(e))) r.mudam.push(e.name);
    }
  }
  // Como a escala vai ser criada: por coordenação (nela, Recepção e Serviços Gerais sempre entram).
  const pendencias = TEAMS.filter((t) => t.depts.some((d) => comLinhas.has(d))).flatMap((t) => {
    const daEquipe: ScheduleConfig = { ...structuredClone(c), team: t.id };
    normalizeUnitRules(daEquipe);
    return validateConfig(daEquipe).filter((i) => i.section === 'colaboradores' || i.section === 'departamentos');
  });
  r.pendencias = [...new Set(pendencias.map((i) => [i.dept ? deptName(i.dept) : null, i.where, i.message].filter(Boolean).join(': ')))];
  r.config = c;
  return r;
}

/** A pessoa com as chaves em ordem e os vazios fora, para saber se mudou de fato. */
function ordenado(e: Employee) {
  return Object.entries(e)
    .filter(([, v]) => v !== undefined && v !== false && !(Array.isArray(v) && !v.length && v !== e.availableWeekdays))
    .sort(([a], [b]) => a.localeCompare(b));
}
