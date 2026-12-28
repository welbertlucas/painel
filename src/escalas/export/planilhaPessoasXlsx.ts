// Modelo de Excel do cadastro da equipe e a leitura dele. A biblioteca (ExcelJS) é carregada só na hora.
import { COLUNAS, REGIMES, TURNOS, type Coluna, type Linha } from '../domain/planilhaPessoas';
import { DEPARTMENTS } from '../domain/types';

/** Linhas com listas de escolha no modelo (a rede tem no máximo 30 pessoas por unidade). */
const LINHAS = 60;
const LARGURA: Partial<Record<Coluna, number>> = { Nome: 32, Departamento: 17, Turno: 20, Férias: 30, 'Nunca trabalha em': 20, 'Folga de preferência': 20, 'Dias fixos': 18 };

async function excel() {
  const mod = await import('exceljs');
  return (mod as unknown as { default?: typeof mod }).default ?? mod;
}

export async function montarModelo(linhas: Linha[], unidade: string): Promise<ArrayBuffer> {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Gerador de Escalas World Gym';
  const ws = wb.addWorksheet('Pessoas', { views: [{ state: 'frozen', xSplit: 2, ySplit: 1 }] });
  ws.columns = COLUNAS.map((c) => ({ header: c, width: LARGURA[c] ?? 14, hidden: c === 'ID', style: { numFmt: '@' } }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC41230' } };
  linhas.forEach((l, i) => COLUNAS.forEach((c, col) => { if (l[c]) ws.getCell(i + 2, col + 1).value = l[c]!; }));
  const listas: Partial<Record<Coluna, readonly string[]>> = {
    Departamento: DEPARTMENTS.map((d) => d.name), Turno: TURNOS, Regime: REGIMES, Ativo: ['Sim', 'Não'],
  };
  for (const [coluna, opcoes] of Object.entries(listas)) {
    const col = COLUNAS.indexOf(coluna as Coluna) + 1;
    for (let n = 2; n <= Math.max(LINHAS, linhas.length + 10); n++)
      ws.getCell(n, col).dataValidation = { type: 'list', allowBlank: true, showErrorMessage: true, formulae: [`"${opcoes!.join(',')}"`] };
  }
  const ajuda = wb.addWorksheet('Como preencher');
  ajuda.getColumn(1).width = 100;
  [
    `Equipe da unidade${unidade ? ` ${unidade}` : ''}: uma linha por pessoa na aba Pessoas. Depois suba o arquivo no Atlas.`,
    'Nome, Departamento e Turno são obrigatórios para quem é novo. Professores e Estagiários não têm turno.',
    'Horários no formato 06:00. Intervalo em branco: o Atlas sugere. Entrada e saída em branco: vale o horário padrão do turno.',
    'Regime: 5x2, Fim de semana ou Dias fixos. Em Dias fixos, preencha a coluna Dias fixos (ex.: seg, qua, sex).',
    'Dias da semana: dom, seg, ter, qua, qui, sex, sáb, separados por vírgula.',
    'Férias: 01/12/2026 a 15/12/2026. Mais de um período, separe com ponto e vírgula.',
    'Horário da academia e regras de jornada não vão na planilha: continuam os do Atlas.',
    'Apagar uma linha não tira a pessoa do cadastro, a menos que você marque essa opção ao subir.',
    'O arquivo tem nomes de colaboradores: guarde e compartilhe com cuidado.',
  ].forEach((t, i) => { const cel = ajuda.getCell(i + 1, 1); cel.value = t; cel.alignment = { wrapText: true, vertical: 'top' }; });
  return await wb.xlsx.writeBuffer() as ArrayBuffer;
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** A célula como texto. Horário digitado no Excel chega como data ou fração do dia. */
export function textoDaCelula(valor: unknown, coluna: Coluna): string {
  const horario = coluna === 'Entrada' || coluna === 'Saída' || coluna.includes('intervalo');
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) {
    return horario
      ? `${doisDigitos(valor.getUTCHours())}:${doisDigitos(valor.getUTCMinutes())}`
      : `${doisDigitos(valor.getUTCDate())}/${doisDigitos(valor.getUTCMonth() + 1)}/${valor.getUTCFullYear()}`;
  }
  if (typeof valor === 'number') {
    if (!horario) return String(valor).replace('.', ',');
    const min = Math.round((valor % 1) * 1440);
    return valor < 1 ? `${doisDigitos(Math.floor(min / 60))}:${doisDigitos(min % 60)}` : String(valor);
  }
  if (typeof valor === 'object') {
    const o = valor as { richText?: { text: string }[]; result?: unknown; text?: unknown };
    if (o.richText) return o.richText.map((t) => t.text).join('').trim();
    if ('result' in o) return textoDaCelula(o.result, coluna);
    return o.text === undefined ? '' : textoDaCelula(o.text, coluna);
  }
  return String(valor).trim();
}

export async function lerPlanilha(arquivo: ArrayBuffer): Promise<Linha[]> {
  const ExcelJS = await excel();
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(arquivo);
  } catch {
    throw new Error('Não consegui abrir o arquivo. Use o modelo do Atlas, salvo em .xlsx.');
  }
  const ws = wb.getWorksheet('Pessoas') ?? wb.worksheets[0];
  const colunas = new Map<number, Coluna>();
  ws?.getRow(1).eachCell((cel, n) => {
    const nome = COLUNAS.find((c) => c.toLowerCase() === textoDaCelula(cel.value, 'Nome').toLowerCase());
    if (nome) colunas.set(n, nome);
  });
  const achadas = new Set(colunas.values());
  if (!achadas.has('Nome') || !achadas.has('Departamento')) throw new Error('A planilha não tem as colunas do modelo. Baixe o modelo do Atlas e preencha nele.');
  const linhas: Linha[] = [];
  ws!.eachRow((row, numero) => {
    if (numero === 1 || numero > 500) return;
    const linha: Linha = { numero };
    for (const [n, coluna] of colunas) linha[coluna] = textoDaCelula(row.getCell(n).value, coluna);
    linhas.push(linha);
  });
  return linhas;
}
