export interface ParsedCsvRow {
  type: 'fuel' | 'maintenance' | 'earning';
  date: number;
  odometer?: number;
  liters?: number;
  totalCost?: number;
  fuelType?: string;
  stationName?: string;
  category?: string;
  description?: string;
  grossAmount?: number;
  tripsCount?: number;
}

export interface CsvImportResult {
  validRows: ParsedCsvRow[];
  errors: string[];
}

function removeAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function normalizeHeader(header: string): string {
  return removeAccents(header.toLowerCase().trim().replace(/\s+/g, '_'));
}

function parseBrazilianNumber(value: string): number | null {
  if (!value || value.trim() === '') return null;
  const cleaned = value.trim().replace(/\./g, '').replace(',', '.');
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? null : parsed;
}

function parseDateToTimestamp(dateStr: string): number | null {
  if (!dateStr || dateStr.trim() === '') return null;
  const trimmed = dateStr.trim();

  // Try DD/MM/YYYY
  const ddMmYyyy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddMmYyyy) {
    const day = parseInt(ddMmYyyy[1], 10);
    const month = parseInt(ddMmYyyy[2], 10) - 1;
    const year = parseInt(ddMmYyyy[3], 10);
    const date = new Date(year, month, day, 12, 0, 0);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) {
      return date.getTime();
    }
    return null;
  }

  // Try YYYY-MM-DD
  const yyyyMmDd = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (yyyyMmDd) {
    const year = parseInt(yyyyMmDd[1], 10);
    const month = parseInt(yyyyMmDd[2], 10) - 1;
    const day = parseInt(yyyyMmDd[3], 10);
    const date = new Date(year, month, day, 12, 0, 0);
    if (date.getFullYear() === year && date.getMonth() === month && date.getDate() === day) {
      return date.getTime();
    }
    return null;
  }

  return null;
}

function normalizeType(rawType: string): 'fuel' | 'maintenance' | 'earning' | null {
  const normalized = removeAccents(rawType.toLowerCase().trim());
  if (normalized === 'abastecimento' || normalized === 'fuel') return 'fuel';
  if (normalized === 'manutencao' || normalized === 'maintenance') return 'maintenance';
  if (normalized === 'ganho' || normalized === 'earning') return 'earning';
  return null;
}

export function getCsvTemplateContent(baseOdometer?: number): string {
  const header = 'tipo;data;km;litros;valor;categoria_combustivel;descricao_posto';
  
  // Use provided baseOdometer or default to 0
  const base = baseOdometer && baseOdometer > 0 ? baseOdometer : 0;
  const today = new Date();
  const dateStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const dateStr2 = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const dateStr3 = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  
  const examples = [
    `ABASTECIMENTO;${dateStr};${base};38,5;225,50;Gasolina;Posto Shell Centro`,
    `MANUTENCAO;${dateStr2};${base + 150};;180,00;Oleo;Troca de oleo e filtro`,
    `GANHO;${dateStr3};${base + 300};;340,00;Uber;Turno manha e tarde`,
  ];
  return [header, ...examples].join('\n');
}

export function parseManutCarCsv(rawText: string): CsvImportResult {
  const validRows: ParsedCsvRow[] = [];
  const errors: string[] = [];

  if (!rawText || rawText.trim() === '') {
    errors.push('Arquivo vazio');
    return { validRows, errors };
  }

  const lines = rawText.trim().split(/\r?\n/);
  if (lines.length < 2) {
    errors.push('CSV deve conter cabeçalho e pelo menos uma linha de dados');
    return { validRows, errors };
  }

  // Detect delimiter from header
  const headerLine = lines[0];
  const delimiter = headerLine.includes(';') ? ';' : ',';

  const rawHeaders = headerLine.split(delimiter).map(h => h.trim());
  const headers = rawHeaders.map(normalizeHeader);

  // Find column indices
  const tipoIdx = headers.indexOf('tipo');
  const dataIdx = headers.indexOf('data');
  const kmIdx = headers.indexOf('km');
  const litrosIdx = headers.indexOf('litros');
  const valorIdx = headers.indexOf('valor');
  const categoriaCombustivelIdx = headers.indexOf('categoria_combustivel');
  const descricaoPostoIdx = headers.indexOf('descricao_posto');

  if (tipoIdx === -1 || dataIdx === -1 || valorIdx === -1) {
    errors.push('Cabeçalho inválido: colunas obrigatórias ausentes (tipo, data, valor)');
    return { validRows, errors };
  }

  for (let i = 1; i < lines.length; i++) {
    const lineNumber = i + 1;
    const line = lines[i].trim();

    if (line === '') continue;

    const columns = line.split(delimiter).map(c => c.trim());

    if (columns.length < headers.length) {
      errors.push(`Linha ${lineNumber}: número de colunas inválido`);
      continue;
    }

    const tipoRaw = columns[tipoIdx];
    const dataRaw = columns[dataIdx];
    const valorRaw = columns[valorIdx];

    const type = normalizeType(tipoRaw);
    if (!type) {
      errors.push(`Linha ${lineNumber}: tipo inválido "${tipoRaw}"`);
      continue;
    }

    const date = parseDateToTimestamp(dataRaw);
    if (date === null) {
      errors.push(`Linha ${lineNumber}: data inválida "${dataRaw}"`);
      continue;
    }

    const totalCost = parseBrazilianNumber(valorRaw);
    if (totalCost === null || totalCost <= 0) {
      errors.push(`Linha ${lineNumber}: valor inválido "${valorRaw}"`);
      continue;
    }

    const odometer = kmIdx !== -1 ? parseBrazilianNumber(columns[kmIdx]) : null;
    if (odometer !== null && odometer < 0) {
      errors.push(`Linha ${lineNumber}: km inválido`);
      continue;
    }

    const row: ParsedCsvRow = {
      type,
      date,
      totalCost,
    };

    if (type === 'fuel') {
      const liters = litrosIdx !== -1 ? parseBrazilianNumber(columns[litrosIdx]) : null;
      if (liters !== null && liters < 0) {
        errors.push(`Linha ${lineNumber}: litros inválido`);
        continue;
      }
      row.liters = liters ?? undefined;
      row.fuelType = categoriaCombustivelIdx !== -1 && columns[categoriaCombustivelIdx]
        ? columns[categoriaCombustivelIdx]
        : 'Gasolina';
      row.stationName = descricaoPostoIdx !== -1 ? columns[descricaoPostoIdx] : undefined;
      if (odometer !== null) row.odometer = odometer;
    } else if (type === 'maintenance') {
      row.category = categoriaCombustivelIdx !== -1 && columns[categoriaCombustivelIdx]
        ? columns[categoriaCombustivelIdx]
        : 'Revisao';
      row.description = descricaoPostoIdx !== -1 ? columns[descricaoPostoIdx] : undefined;
      if (odometer !== null) row.odometer = odometer;
    } else if (type === 'earning') {
      row.grossAmount = totalCost;
      row.description = descricaoPostoIdx !== -1 ? columns[descricaoPostoIdx] : undefined;
      if (odometer !== null) row.odometer = odometer;
    }

    validRows.push(row);
  }

  return { validRows, errors };
}
