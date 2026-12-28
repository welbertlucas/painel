import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { importarLinhas, linhasDoCadastro, type Linha } from '../planilhaPessoas';
import { lerPlanilha, montarModelo } from '../../export/planilhaPessoasXlsx';
import { defaultScheduleConfig } from '../defaults';
import { normalizeUnitRules } from '../roster';

// Nomes inventados.
const base = () => {
  const c = defaultScheduleConfig(2027, 1);
  c.departments.recepcao.employees.forEach((e, i) => { e.name = `Pessoa Teste ${i + 1}`; });
  normalizeUnitRules(c);
  return c;
};
const nova = (extra: Partial<Linha>): Linha => ({ numero: 20, Nome: 'Nova Fictícia', Departamento: 'Recepção', Turno: 'Abertura', ...extra });

describe('equipe por planilha', () => {
  it('o modelo baixado e subido sem mexer não muda nada', async () => {
    const c = base();
    c.departments.recepcao.employees[0].vacations = [{ start: '2027-01-04', end: '2027-01-18' }];
    c.departments.recepcao.employees[1].coveredBy = [c.departments.recepcao.employees[0].id];
    const r = importarLinhas(c, await lerPlanilha(await montarModelo(linhasDoCadastro(c), 'Unidade Teste')));
    expect(r.erros).toEqual([]);
    expect(r.entram).toEqual([]);
    expect(r.mudam).toEqual([]);
    expect(r.ausentes).toEqual([]);
    expect(r.config!.departments.recepcao.employees).toEqual(c.departments.recepcao.employees);
  });

  it('lê horário digitado como hora do Excel', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Pessoas');
    ws.addRow(['Nome', 'Departamento', 'Turno', 'Entrada', 'Saída']);
    ws.addRow(['Nova Fictícia', 'Recepção', 'Abertura', new Date(Date.UTC(1899, 11, 30, 6, 30)), 0.625]);
    const [linha] = await lerPlanilha(await wb.xlsx.writeBuffer() as ArrayBuffer);
    expect([linha.Entrada, linha.Saída]).toEqual(['06:30', '15:00']);
  });

  it('pessoa nova entra com intervalo sugerido; quem já existe mantém o id', () => {
    const c = base();
    const [primeira] = linhasDoCadastro(c);
    const r = importarLinhas(c, [{ ...primeira, ID: '', 'Folga de preferência': 'dom' }, nova({ Entrada: '6h', Saída: '14:00' })]);
    expect(r.erros).toEqual([]);
    expect(r.entram).toEqual(['Nova Fictícia (Recepção)']);
    expect(r.mudam).toEqual(['Pessoa Teste 1']);
    const emps = r.config!.departments.recepcao.employees;
    expect(emps[0].id).toBe(c.departments.recepcao.employees[0].id);
    expect(emps.at(-1)!.shift.start).toBe('06:00');
    expect(emps.at(-1)!.shift.breakStart).not.toBeNull();
    expect(r.config!.departments.recepcao.headcount).toBe(emps.length);
    expect(r.config!.labor).toEqual(c.labor);
    expect(r.pendencias.some((p) => p.startsWith('Serviços Gerais'))).toBe(true); // ainda sem nomes
  });

  it('quem não está na planilha só sai se pedir, e só dos departamentos que ela traz', () => {
    const c = base();
    c.departments.apoio.employees[0].name = 'Outra Fictícia';
    const linhas = linhasDoCadastro(c).filter((l) => l.Departamento === 'Recepção').slice(0, 3);
    const fica = importarLinhas(c, linhas);
    expect(fica.config!.departments.recepcao.employees).toHaveLength(c.departments.recepcao.employees.length);
    expect(fica.ausentes.length).toBeGreaterThan(0);
    const sai = importarLinhas(c, linhas, { tirarAusentes: true });
    expect(sai.config!.departments.recepcao.employees).toHaveLength(3);
    expect(sai.config!.departments.apoio.employees.some((e) => e.name === 'Outra Fictícia')).toBe(true);
  });

  it('erro diz a linha e nada é gravado', () => {
    const r = importarLinhas(base(), [nova({ Departamento: 'Cozinha' }), nova({ numero: 21, Nome: 'Segunda Fictícia', Entrada: 'cedo' })]);
    expect(r.config).toBeNull();
    expect(r.erros[0]).toContain('Linha 20');
    expect(r.erros[1]).toContain('não é um horário');
  });
});
