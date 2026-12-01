export interface ParsedCsvRow {
  type: 'fuel' | 'maintenance' | 'earning';
  date: number;
  odometer?: number;
  kmDriven?: number;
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

/**
 * RFC 4180 compliant CSV line parser.
 * Handles quoted fields, escaped quotes (""), delimiters inside quotes, and CRLF.
 */
function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  let i = 0;

  while (i < line.length) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // Escaped quote
        current += '"';
        i += 2;
        continue;
      }
      // Toggle quote state
      inQuotes = !inQuotes;
      i++;
      continue;
    }

    if (char === delimiter && !inQuotes) {
      // Field separator
      result.push(current);
      current = '';
      i++;
      continue;
    }

    // Handle CRLF or LF as line ending (should not occur mid-line in valid CSV, but be safe)
    if ((char === '\r' && nextChar === '\n') || char === '\n') {
      if (!inQuotes) break;
    }

    current += char;
    i++;
  }

  result.push(current);
  return result;
}

export function getCsvTemplateContent(currentOdometer?: number): string {
  const header = 'tipo;data;hodometro;km_rodados;litros;valor;categoria_combustivel;descricao_posto';
  
  // Use provided currentOdometer or default to 0
  const base = currentOdometer && currentOdometer > 0 ? currentOdometer : 0;
  const today = new Date();
  const dateStr = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  
  const examples = [
    `ABASTECIMENTO;${dateStr};${base};;38,5;225,50;Gasolina;Posto Shell Centro`,
    `MANUTENCAO;${dateStr};${base + 150};;;180,00;Oleo;Troca de oleo e filtro`,
    `GANHO;${dateStr};;180;;340,00;Uber;Turno manha e tarde`,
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

  // Parse header with RFC-compliant parser
  const rawHeaders = parseCsvLine(headerLine, delimiter).map(h => h.trim());
  const headers = rawHeaders.map(normalizeHeader);

  // Find column indices for new format
  const tipoIdx = headers.indexOf('tipo');
  const dataIdx = headers.indexOf('data');
  const hodometroIdx = headers.indexOf('hodometro');
  const kmRodadosIdx = headers.indexOf('km_rodados');
  const litrosIdx = headers.indexOf('litros');
  const valorIdx = headers.indexOf('valor');
  const categoriaCombustivelIdx = headers.indexOf('categoria_combustivel');
  const descricaoPostoIdx = headers.indexOf('descricao_posto');

  // Backward compatibility: old format used single "km" column
  const kmIdx = headers.indexOf('km');

  const hasNewFormat = hodometroIdx !== -1 || kmRodadosIdx !== -1;
  const hasOldFormat = kmIdx !== -1;

  if (tipoIdx === -1 || dataIdx === -1 || valorIdx === -1) {
    errors.push('Cabeçalho inválido: colunas obrigatórias ausentes (tipo, data, valor)');
    return { validRows, errors };
  }

  for (let i = 1; i < lines.length; i++) {
    const lineNumber = i + 1;
    const line = lines[i];

    if (line.trim() === '') continue;

    // Parse line with RFC-compliant parser
    const columns = parseCsvLine(line, delimiter).map(c => c.trim());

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

    // Parse odometer (hodometro) and kmDriven (km_rodados) with backward compatibility
    let odometer: number | null = null;
    let kmDriven: number | null = null;

    if (hasNewFormat) {
      if (hodometroIdx !== -1) {
        odometer = parseBrazilianNumber(columns[hodometroIdx]);
      }
      if (kmRodadosIdx !== -1) {
        kmDriven = parseBrazilianNumber(columns[kmRodadosIdx]);
      }
    } else if (hasOldFormat) {
      // Backward compatibility: single "km" column
      const kmValue = parseBrazilianNumber(columns[kmIdx]);
      if (kmValue !== null && kmValue >= 0) {
        if (type === 'earning') {
          kmDriven = kmValue;
        } else {
          odometer = kmValue;
        }
      }
    }

    if (odometer !== null && odometer < 0) {
      errors.push(`Linha ${lineNumber}: hodômetro inválido`);
      continue;
    }
    if (kmDriven !== null && kmDriven < 0) {
      errors.push(`Linha ${lineNumber}: km rodados inválido`);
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
      if (kmDriven !== null) row.kmDriven = kmDriven;
      if (odometer !== null) row.odometer = odometer; // Optional: some users may track odometer for earnings too
    }

    validRows.push(row);
  }

  return { validRows, errors };
}
