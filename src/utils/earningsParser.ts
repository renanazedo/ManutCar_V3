import { extractTextFromPdfFile } from './documentParser';

export type EarningPlatform = 'Uber' | '99' | 'InDrive' | 'Particular';

export interface ParsedEarningItem {
  id: string;
  date: string;
  platform: EarningPlatform;
  amount: number;
  kmDriven: number;
  notes: string;
  sourceType: 'pdf_uber_summary' | 'csv' | 'text';
}

export interface EarningsParseResult {
  items: ParsedEarningItem[];
  detectedFormat: 'pdf_uber_summary' | 'csv' | 'text' | 'unknown';
  summaryLabel: string;
}

const MONTHS_PT: Record<string, number> = {
  janeiro: 1, jan: 1,
  fevereiro: 2, fev: 2,
  marco: 3, março: 3, mar: 3,
  abril: 4, abr: 4,
  maio: 5, mai: 5,
  junho: 6, jun: 6,
  julho: 7, jul: 7,
  agosto: 8, ago: 8,
  setembro: 9, set: 9,
  outubro: 10, out: 10,
  novembro: 11, nov: 11,
  dezembro: 12, dez: 12,
};

const MONTHS_EN: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseBrazilianNumber(value: string): number {
  const cleaned = value.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function parseDateToISO(dateStr: string): string {
  const today = new Date();
  const normalized = normalizeText(dateStr);
  
  if (normalized === 'hoje') {
    return today.toISOString().split('T')[0];
  }
  if (normalized === 'ontem') {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0];
  }

  const parts = dateStr.split(/[\/\-\.]/);
  if (parts.length === 3) {
    let day = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10);
    let year = parseInt(parts[2], 10);
    
    if (year < 100) year += 2000;
    if (year < 1900 || year > 2100) year = today.getFullYear();
    if (month < 1 || month > 12) month = today.getMonth() + 1;
    if (day < 1 || day > 31) day = today.getDate();
    
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  
  return today.toISOString().split('T')[0];
}

function getLastDayOfMonth(year: number, month: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function extractPeriodEndDate(text: string): string {
  const normalized = normalizeText(text);
  
  const periodPatterns = [
    /(\d{1,2})\s*[-a]\s*(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/,
    /(\d{1,2})\s*[-a]\s*(\d{1,2})\s+([a-z]+)\s+(\d{4})/,
    /periodo\s*:?\s*(\d{1,2})\s*[-a]\s*(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/,
    /periodo\s*:?\s*(\d{1,2})\s*[-a]\s*(\d{1,2})\s+([a-z]+)\s+(\d{4})/,
    /resumo\s+fiscal\s*[-:]\s*(\d{1,2})\s*[-a]\s*(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})/,
    /resumo\s+fiscal\s*[-:]\s*(\d{1,2})\s*[-a]\s*(\d{1,2})\s+([a-z]+)\s+(\d{4})/,
  ];
  
  for (const pattern of periodPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      const endDay = parseInt(match[2], 10);
      const monthStr = match[3];
      const year = parseInt(match[4], 10);
      
      const month = MONTHS_PT[monthStr] || MONTHS_EN[monthStr];
      if (month && year >= 2020 && year <= 2030) {
        return getLastDayOfMonth(year, month);
      }
    }
  }
  
  const today = new Date();
  return today.toISOString().split('T')[0];
}

function extractValueByLabels(text: string, labels: string[]): number {
  const normalized = normalizeText(text);
  
  for (const label of labels) {
    const normLabel = normalizeText(label);
    const patterns = [
      new RegExp(`${normLabel}\\s*:?\\s*r?\\$?\\s*([\\d.,]+)`, 'i'),
      new RegExp(`${normLabel}\\s*r?\\$?\\s*([\\d.,]+)`, 'i'),
      new RegExp(`${normLabel}[\\s\\S]{0,50}?r?\\$?\\s*([\\d.,]+)`, 'i'),
    ];
    
    for (const pattern of patterns) {
      const match = normalized.match(pattern);
      if (match) {
        return parseBrazilianNumber(match[1]);
      }
    }
  }
  
  return 0;
}

function extractKmByLabels(text: string, labels: string[]): number {
  const normalized = normalizeText(text);
  
  for (const label of labels) {
    const normLabel = normalizeText(label);
    const patterns = [
      new RegExp(`${normLabel}\\s*:?\\s*([\\d.,]+)`, 'i'),
      new RegExp(`${normLabel}\\s*([\\d.,]+)`, 'i'),
    ];
    
    for (const pattern of patterns) {
      const match = normalized.match(pattern);
      if (match) {
        const value = parseBrazilianNumber(match[1]);
        if (value > 0) return value;
      }
    }
  }
  
  return 0;
}

function extractIntByLabels(text: string, labels: string[]): number {
  const value = extractValueByLabels(text, labels);
  return Math.round(value);
}

function extractNumberBeforeLabel(text: string, label: string): number {
  const normLabel = normalizeText(label);
  const lines = text.split(/\r?\n/).map(line => normalizeText(line));

  const parseLeadingValue = (value: string): number => {
    const match = value.match(/^\s*(?:(?:percorridos?|rodados?)\s*[:\-]?\s*)?(?:km\s*)?(\d[\d.,]*)/i);
    return match ? parseBrazilianNumber(match[1]) : 0;
  };
  const parseTrailingValue = (value: string): number => {
    const match = value.match(/(\d[\d.,]*)\s*(?:(?:km|quilometros)\s*)?$/i);
    if (!match) return 0;
    const precedingText = value.slice(0, match.index).trim();
    if (precedingText && !/^(?:km|quilometros)$/i.test(precedingText)) return 0;
    return parseBrazilianNumber(match[1]);
  };
  const isStandaloneValue = (value: string): boolean =>
    /^(?:km\s*)?\d[\d.,]*(?:\s*(?:km|quilometros))?$/i.test(value.trim());
  const findNearbyStandaloneValue = (startIndex: number, step: 1 | -1): number => {
    for (let distance = 1; distance <= 3; distance++) {
      const line = lines[startIndex + distance * step];
      if (line === undefined) return 0;
      if (!line) {
        if (step === 1) continue;
        return 0;
      }
      if (!isStandaloneValue(line)) return 0;

      const value = step === 1 ? parseLeadingValue(line) : parseTrailingValue(line);
      return value > 0 ? value : 0;
    }
    return 0;
  };

  for (let i = 0; i < lines.length; i++) {
    const labelIndex = lines[i].indexOf(normLabel);
    if (labelIndex === -1) continue;

    const afterLabel = lines[i].slice(labelIndex + normLabel.length);
    const afterValue = parseLeadingValue(afterLabel);
    if (afterValue > 0) return afterValue;

    const beforeValue = parseTrailingValue(lines[i].slice(0, labelIndex));
    if (beforeValue > 0) return beforeValue;

    const nextValue = findNearbyStandaloneValue(i, 1);
    if (nextValue > 0) return nextValue;

    const previousValue = findNearbyStandaloneValue(i, -1);
    if (previousValue > 0) return previousValue;
  }

  return 0;
}

function buildUberSummaryNotes(data: {
  trips?: number;
  gross?: number;
  fees?: number;
  promos?: number;
  tolls?: number;
  tips?: number;
  periodLabel: string;
}): string {
  const parts: string[] = [`Resumo Fiscal Uber ${data.periodLabel}`];
  
  if (data.trips !== undefined) parts.push(`${data.trips} viagens`);
  if (data.gross !== undefined) parts.push(`Bruto R$ ${data.gross.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  if (data.fees !== undefined) parts.push(`Taxas R$ ${data.fees.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  if (data.promos !== undefined) parts.push(`Promos R$ ${data.promos.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  if (data.tolls !== undefined) parts.push(`Pedagios R$ ${data.tolls.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  if (data.tips !== undefined) parts.push(`Extras R$ ${data.tips.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`);
  
  return parts.join(' | ');
}

function parseUberFiscalSummary(rawText: string): EarningsParseResult {
  const normalized = normalizeText(rawText);
  const periodEndDate = extractPeriodEndDate(rawText);
  const periodLabel = periodEndDate.slice(0, 7).replace('-', '/');
  
  const isUberOfficial = normalized.includes('uber do brasil') || 
    normalized.includes('resumo fiscal') ||
    normalized.includes('valor liquido do repasse');
  
  const netAmount = extractValueByLabels(rawText, [
    'valor liquido do repasse de ganhos',
    'ganhos liquidos totais',
    'valor liquido do repasse',
    'seu repasse',
    'liquido',
    'valor do repasse',
    'repasse liquido',
  ]);
  
  const grossAmount = extractValueByLabels(rawText, [
    'ganhos brutos totais',
    'ganhos brutos',
    'bruto total',
    'valor bruto',
  ]);
  
  const kmDriven = extractNumberBeforeLabel(rawText, 'total de quilometros');
  
  const trips = extractIntByLabels(rawText, [
    'viagens e pedidos',
    'viagens',
    'corridas',
    'total de viagens',
    'quantidade de viagens',
  ]);
  
  const fees = extractValueByLabels(rawText, [
    'taxas e despesas',
    'taxas',
    'despesas',
    'taxa uber',
  ]);
  
  const promos = extractValueByLabels(rawText, [
    'promocoes',
    'promocoes e bonus',
    'bonus',
  ]);
  
  const tolls = extractValueByLabels(rawText, [
    'pedagios',
    'pedagio',
  ]);
  
  const tips = extractValueByLabels(rawText, [
    'extras e gorjetas',
    'extras',
    'gorjetas',
    'gorjetas e extras',
  ]);
  
  const notes = buildUberSummaryNotes({
    trips: trips || undefined,
    gross: grossAmount || undefined,
    fees: fees || undefined,
    promos: promos || undefined,
    tolls: tolls || undefined,
    tips: tips || undefined,
    periodLabel,
  });
  
  const item: ParsedEarningItem = {
    id: `uber_fiscal_${periodEndDate.replace(/-/g, '')}`,
    date: periodEndDate,
    platform: 'Uber',
    amount: netAmount > 0 ? netAmount : 0,
    kmDriven: kmDriven > 0 ? kmDriven : 0,
    notes,
    sourceType: 'pdf_uber_summary',
  };
  
  return {
    items: netAmount > 0 ? [item] : [],
    detectedFormat: 'pdf_uber_summary',
    summaryLabel: `Resumo Fiscal Uber ${periodLabel}`,
  };
}

function detectCsvDelimiter(headerLine: string): ';' | ',' {
  const semiColonCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  return semiColonCount >= commaCount ? ';' : ',';
}

function parseCsvLine(line: string, delimiter: ';' | ','): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  result.push(current.trim());
  return result;
}

function findColumnIndex(headers: string[], keywords: string[]): number {
  const normalizedHeaders = headers.map(h => normalizeText(h));
  
  for (const keyword of keywords) {
    const normKeyword = normalizeText(keyword);
    const index = normalizedHeaders.findIndex(h => h.includes(normKeyword));
    if (index !== -1) return index;
  }
  
  return -1;
}

function parseCsvEarnings(rawText: string, groupByDay: boolean): EarningsParseResult {
  const lines = rawText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length < 2) {
    return { items: [], detectedFormat: 'unknown', summaryLabel: 'CSV vazio' };
  }
  
  const delimiter = detectCsvDelimiter(lines[0]);
  const headers = parseCsvLine(lines[0], delimiter);
  
  const dateCol = findColumnIndex(headers, ['data', 'date', 'dia']);
  const amountCol = findColumnIndex(headers, ['liquido', 'ganho', 'valor', 'amount', 'fare', 'total', 'repasse', 'net']);
  const kmCol = findColumnIndex(headers, ['km', 'quilometro', 'distancia', 'distance', 'meters', 'm']);
  const platformCol = findColumnIndex(headers, ['plataforma', 'platform', 'app', 'empresa']);
  const tripsCol = findColumnIndex(headers, ['viagens', 'corridas', 'trips', 'rides', 'quantidade']);
  
  if (dateCol === -1 || amountCol === -1) {
    return { items: [], detectedFormat: 'unknown', summaryLabel: 'CSV sem colunas essenciais' };
  }
  
  const items: ParsedEarningItem[] = [];
  const dailyMap = new Map<string, { amount: number; km: number; trips: number; platform: EarningPlatform }>();
  
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i], delimiter);
    if (cols.length <= Math.max(dateCol, amountCol, kmCol, platformCol, tripsCol)) continue;
    
    const dateStr = cols[dateCol] || '';
    const date = parseDateToISO(dateStr);
    
    let amount = parseBrazilianNumber(cols[amountCol] || '0');
    if (amount <= 0) continue;
    
    let km = 0;
    if (kmCol !== -1 && cols[kmCol]) {
      const kmValue = parseBrazilianNumber(cols[kmCol]);
      const header = headers[kmCol]?.toLowerCase() || '';
      if (header.includes('m') && !header.includes('km') && kmValue > 1000) {
        km = kmValue / 1000;
      } else {
        km = kmValue;
      }
    }
    
    let platform: EarningPlatform = 'Uber';
    if (platformCol !== -1 && cols[platformCol]) {
      const plat = normalizeText(cols[platformCol]);
      if (plat.includes('99') || plat.includes('ninetynine')) platform = '99';
      else if (plat.includes('indrive') || plat.includes('in drive')) platform = 'InDrive';
      else if (plat.includes('particular') || plat.includes('entrega')) platform = 'Particular';
    } else if (rawText.toLowerCase().includes('99') || rawText.toLowerCase().includes('99pop')) {
      platform = '99';
    }
    
    const trips = tripsCol !== -1 && cols[tripsCol] ? parseInt(cols[tripsCol], 10) || 1 : 1;
    
    if (groupByDay) {
      const key = `${date}|${platform}`;
      const existing = dailyMap.get(key) || { amount: 0, km: 0, trips: 0, platform };
      existing.amount += amount;
      existing.km += km;
      existing.trips += trips;
      dailyMap.set(key, existing);
    } else {
      items.push({
        id: `csv_${date}_${platform}_${i}`,
        date,
        platform,
        amount,
        kmDriven: km,
        notes: `Importado CSV ${platform}: 1 corrida`,
        sourceType: 'csv',
      });
    }
  }
  
  if (groupByDay) {
    for (const [key, data] of dailyMap.entries()) {
      const [date, platform] = key.split('|') as [string, EarningPlatform];
      items.push({
        id: `csv_daily_${date}_${platform}`,
        date,
        platform,
        amount: data.amount,
        kmDriven: data.km,
        notes: `Importado CSV ${platform}: ${data.trips} corridas`,
        sourceType: 'csv',
      });
    }
  }
  
  const platforms = [...new Set(items.map(i => i.platform))].join(', ');
  return {
    items,
    detectedFormat: 'csv',
    summaryLabel: `Importacao CSV (${platforms}) - ${items.length} registro(s)`,
  };
}

function detectPlatformFromText(text: string, preferredPlatform?: 'Auto' | 'Uber' | '99'): EarningPlatform {
  if (preferredPlatform && preferredPlatform !== 'Auto') return preferredPlatform;
  
  const normalized = normalizeText(text);
  if (normalized.includes('99') || normalized.includes('99pop') || normalized.includes('99 motorista')) {
    return '99';
  }
  if (normalized.includes('indrive') || normalized.includes('in drive')) {
    return 'InDrive';
  }
  if (normalized.includes('particular') || normalized.includes('entrega') || normalized.includes('delivery')) {
    return 'Particular';
  }
  return 'Uber';
}

function parseDailySummaryText(rawText: string, preferredPlatform?: 'Auto' | 'Uber' | '99'): EarningsParseResult {
  const platform = detectPlatformFromText(rawText, preferredPlatform);
  const normalized = normalizeText(rawText);
  const today = new Date().toISOString().split('T')[0];
  
  const items: ParsedEarningItem[] = [];
  
  const datePatterns = [
    /(\d{1,2}\/\d{1,2}\/\d{4})/g,
    /(\d{1,2}\/\d{1,2})/g,
    /(hoje|ontem)/gi,
  ];
  
  const dateMatches: { date: string; index: number }[] = [];
  for (const pattern of datePatterns) {
    let match;
    while ((match = pattern.exec(rawText)) !== null) {
      dateMatches.push({ date: match[1], index: match.index });
    }
  }
  
  dateMatches.sort((a, b) => a.index - b.index);
  
  const uniqueDates = [...new Map(dateMatches.map(d => [d.date, d])).values()];
  
  if (uniqueDates.length === 0) {
    const amount = extractValueByLabels(rawText, ['total', 'ganho', 'valor', 'liquido', 'repasse']);
    const km = extractKmByLabels(rawText, ['km', 'quilometros', 'distancia']);
    const trips = extractIntByLabels(rawText, ['viagens', 'corridas']);
    
    if (amount > 0) {
      items.push({
        id: `text_${today}_${platform}`,
        date: today,
        platform,
        amount,
        kmDriven: km,
        notes: `Resumo ${platform}: ${trips > 0 ? `${trips} viagens` : '1 dia'}`,
        sourceType: 'text',
      });
    }
  } else {
    for (let i = 0; i < uniqueDates.length; i++) {
      const current = uniqueDates[i];
      const next = uniqueDates[i + 1];
      const startIdx = current.index;
      const endIdx = next ? next.index : rawText.length;
      const block = rawText.slice(startIdx, endIdx);
      
      const date = parseDateToISO(current.date);
      const amount = extractValueByLabels(block, ['total', 'ganho', 'valor', 'liquido', 'repasse', 'r$']);
      const km = extractKmByLabels(block, ['km', 'quilometros', 'distancia']);
      const trips = extractIntByLabels(block, ['viagens', 'corridas']);
      
      if (amount > 0) {
        items.push({
          id: `text_${date}_${platform}_${i}`,
          date,
          platform,
          amount,
          kmDriven: km,
          notes: `Resumo ${platform} ${date}: ${trips > 0 ? `${trips} viagens` : '1 dia'}`,
          sourceType: 'text',
        });
      }
    }
  }
  
  return {
    items,
    detectedFormat: 'text',
    summaryLabel: `Resumo colado ${platform} - ${items.length} dia(s)`,
  };
}

export function parseEarningsText(
  rawText: string,
  preferredPlatform?: 'Auto' | 'Uber' | '99',
  groupCsvByDay: boolean = true
): EarningsParseResult {
  if (!rawText || rawText.trim().length < 10) {
    return { items: [], detectedFormat: 'unknown', summaryLabel: 'Texto vazio' };
  }
  
  const normalized = normalizeText(rawText);
  
  const isUberFiscal = normalized.includes('uber do brasil') || 
    normalized.includes('resumo fiscal') || 
    (normalized.includes('ganhos brutos') && (normalized.includes('repasse') || normalized.includes('total de quilometros')));
  
  if (isUberFiscal) {
    return parseUberFiscalSummary(rawText);
  }
  
  const lines = rawText.split('\n').filter(l => l.trim().length > 0);
  if (lines.length >= 2) {
    const firstLine = lines[0];
    const hasDelimiter = firstLine.includes(';') || firstLine.includes(',');
    const headerKeywords = ['data', 'date', 'ganho', 'valor', 'liquido', 'amount', 'fare', 'total', 'repasse'];
    const hasHeaderKeywords = headerKeywords.some(kw => normalizeText(firstLine).includes(kw));
    
    if (hasDelimiter && hasHeaderKeywords) {
      return parseCsvEarnings(rawText, groupCsvByDay);
    }
  }
  
  return parseDailySummaryText(rawText, preferredPlatform);
}

export async function parseEarningsPdfFile(file: File): Promise<EarningsParseResult> {
  try {
    const text = await extractTextFromPdfFile(file);
    return parseEarningsText(text, 'Uber', true);
  } catch (error) {
    console.error('Erro ao processar PDF de ganhos:', error);
    return { items: [], detectedFormat: 'unknown', summaryLabel: 'Erro ao ler PDF' };
  }
}
