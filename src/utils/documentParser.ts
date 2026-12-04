import { VEHICLE_CATALOG, VehicleModel } from '@/constants/vehicleCatalog';

export interface ParsedCrlvData {
  docType: 'CRLV';
  plate?: string;
  brand?: string;
  model?: string;
  year?: number;
  fabricationYear?: number;
  renavam?: string;
  exerciseYear?: number;
  fuelType?: string;
  dueDate?: string;
  rawSummary: string;
}

export interface ParsedCnhData {
  docType: 'CNH';
  validUntil?: string;
  category?: string;
  hasEar: boolean;
  rawSummary: string;
}

export type ParsedDocumentResult = ParsedCrlvData | ParsedCnhData | null;

function normalizeText(text: string): string {
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractStringsFromPdfContent(content: string): string[] {
  const strings: string[] = [];
  
  let inBtEt = false;
  let buffer = '';
  
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1] || '';
    
    if (char === 'B' && nextChar === 'T') {
      inBtEt = true;
      buffer = '';
      i++;
      continue;
    }
    
    if (char === 'E' && nextChar === 'T') {
      inBtEt = false;
      i++;
      continue;
    }
    
    if (!inBtEt) continue;
    
    if (char === '(') {
      let str = '';
      let depth = 1;
      let j = i + 1;
      while (j < content.length && depth > 0) {
        const c = content[j];
        if (c === '(') depth++;
        else if (c === ')') depth--;
        if (depth > 0) str += c;
        j++;
      }
      if (str) strings.push(str);
      i = j - 1;
      continue;
    }
    
    if (char === '<') {
      let hex = '';
      let j = i + 1;
      while (j < content.length && content[j] !== '>') {
        hex += content[j];
        j++;
      }
      if (hex) {
        try {
          const bytes = new Uint8Array(hex.match(/.{1,2}/g)?.map(b => parseInt(b, 16)) || []);
          if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
            const decoded = new TextDecoder('utf-16be').decode(bytes);
            if (decoded.trim()) strings.push(decoded);
          } else {
            const decoded = new TextDecoder('latin1').decode(bytes);
            if (decoded.trim()) strings.push(decoded);
          }
        } catch {
          try {
            const bytes = new Uint8Array(hex.match(/.{1,2}/g)?.map(b => parseInt(b, 16)) || []);
            const decoded = new TextDecoder('latin1').decode(bytes);
            if (decoded.trim()) strings.push(decoded);
          } catch {}
        }
      }
      i = j;
      continue;
    }
    
    if (/[TJ\*'"]/.test(char)) {
      buffer += ' ';
    }
  }
  
  return strings;
}

async function inflateSafe(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (bytes.length < 2 || bytes[0] !== 0x78) {
    return null;
  }

  const tryDecompress = async (format: 'deflate' | 'deflate-raw'): Promise<Uint8Array | null> => {
    try {
      const stream = new DecompressionStream(format);
      const writer = stream.writable.getWriter();
      await writer.write(bytes);
      await writer.close();
      const reader = stream.readable.getReader();
      const chunks: Uint8Array[] = [];
      let done = false;
      
      const readWithTimeout = async (): Promise<Uint8Array | null> => {
        const timeoutPromise = new Promise<null>((_, reject) => {
          setTimeout(() => reject(new Error('timeout')), 800);
        });
        
        try {
          while (!done) {
            const readResult = await Promise.race([
              reader.read(),
              timeoutPromise
            ]);
            
            if (readResult === null) {
              break;
            }
            
            const { value, done: readerDone } = readResult;
            done = readerDone;
            if (value) chunks.push(value);
          }
          
          const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
          const result = new Uint8Array(totalLength);
          let offset = 0;
          for (const chunk of chunks) {
            result.set(chunk, offset);
            offset += chunk.length;
          }
          return result;
        } catch {
          try {
            reader.cancel().catch(() => {});
          } catch {}
          return null;
        }
      };
      
      return await readWithTimeout();
    } catch {
      return null;
    }
  };

  const result = await tryDecompress('deflate');
  if (result) return result;
  return tryDecompress('deflate-raw');
}

function extractBfcharMap(content: string): Map<string, string> {
  const map = new Map<string, string>();
  const bfcharRegex = /beginbfchar\s+([\s\S]*?)\s+endbfchar/gi;
  let match;
  while ((match = bfcharRegex.exec(content)) !== null) {
    const lines = match[1].trim().split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const parts = trimmed.match(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/);
      if (parts) {
        const src = parts[1].toUpperCase();
        const dst = parts[2].toUpperCase();
        map.set(src, dst);
      }
    }
  }
  return map;
}

function applyBfcharMap(hex: string, map: Map<string, string>): string {
  const bytes = hex.match(/.{1,2}/g) || [];
  let result = '';
  for (const byte of bytes) {
    const upper = byte.toUpperCase();
    if (map.has(upper)) {
      const mapped = map.get(upper)!;
      const mappedBytes = mapped.match(/.{1,2}/g) || [];
      for (const mb of mappedBytes) {
        result += String.fromCharCode(parseInt(mb, 16));
      }
    } else {
      result += String.fromCharCode(parseInt(byte, 16));
    }
  }
  return result;
}

function hasImageFilter(dictText: string): boolean {
  const imageFilters = ['/DCTDecode', '/JPXDecode', '/CCITTFaxDecode', '/JBIG2Decode'];
  return imageFilters.some(filter => dictText.includes(filter));
}

function hasFlateDecode(dictText: string): boolean {
  return dictText.includes('/FlateDecode') || dictText.includes('/Fl');
}

async function extractTextFromPdfBytesNative(bytes: Uint8Array): Promise<string> {
  const content = new TextDecoder('latin1').decode(bytes);
  const allStrings: string[] = [];
  
  const bfcharMap = extractBfcharMap(content);
  
  const streamRegex = /stream\s+([\s\S]*?)\s+endstream/g;
  let match;
  
  while ((match = streamRegex.exec(content)) !== null) {
    const streamContent = match[1];
    const streamStart = match.index;
    const dictStart = Math.max(0, streamStart - 400);
    const dictText = content.slice(dictStart, streamStart);
    
    if (hasImageFilter(dictText)) {
      continue;
    }
    
    const streamBytes = new TextEncoder().encode(streamContent);
    let textContent = '';
    
    if (hasFlateDecode(dictText)) {
      const decompressed = await inflateSafe(streamBytes);
      if (decompressed) {
        textContent = new TextDecoder('latin1').decode(decompressed);
      } else {
        textContent = streamContent;
      }
    } else {
      textContent = streamContent;
    }
    
    const strings = extractStringsFromPdfContent(textContent);
    allStrings.push(...strings);
  }
  
  const directStrings = extractStringsFromPdfContent(content);
  allStrings.push(...directStrings);
  
  const fullText = allStrings.join(' ').replace(/\s+/g, ' ').trim();
  
  const readableChars = (fullText.match(/[A-Za-z0-9]/g) || []).length;
  if (readableChars < 20) {
    return '';
  }
  
  return fullText;
}

export async function extractTextFromPdfFile(file: File): Promise<string> {
  const processingPromise = (async () => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      return await extractTextFromPdfBytesNative(bytes);
    } catch {
      return '';
    }
  })();

  const timeoutPromise = new Promise<string>((resolve) => {
    setTimeout(() => resolve(''), 3000);
  });

  return Promise.race([processingPromise, timeoutPromise]);
}

function detectDocumentType(normalized: string): 'CNH' | 'CRLV' | null {
  const cnhKeywords = [
    'CARTEIRA NACIONAL DE HABILITACAO',
    'CNH',
    'CATEGORIA',
    'VALIDADE',
    'PRIMEIRA HABILITACAO',
    'REGISTRO'
  ];
  
  const crlvKeywords = [
    'CERTIFICADO DE REGISTRO E LICENCIAMENTO',
    'CRLV',
    'RENAVAM',
    'PLACA',
    'EXERCICIO',
    'CHASSI'
  ];
  
  let cnhScore = 0;
  let crlvScore = 0;
  
  for (const kw of cnhKeywords) {
    if (normalized.includes(kw)) cnhScore++;
  }
  
  for (const kw of crlvKeywords) {
    if (normalized.includes(kw)) crlvScore++;
  }
  
  if (cnhScore > crlvScore && cnhScore > 0) return 'CNH';
  if (crlvScore > cnhScore && crlvScore > 0) return 'CRLV';
  return null;
}

function extractPlate(normalized: string): string | undefined {
  const mercosulMatch = normalized.match(/[A-Z]{3}[0-9][A-Z][0-9]{2}/);
  if (mercosulMatch) return mercosulMatch[0];
  
  const oldMatch = normalized.match(/[A-Z]{3}-?[0-9]{4}/);
  if (oldMatch) return oldMatch[0].replace('-', '');
  
  return undefined;
}

function extractRenavam(normalized: string): string | undefined {
  const match = normalized.match(/RENAVAM\s*:?\s*(\d{11})/);
  if (match) return match[1];
  
  const nearRenavam = normalized.match(/RENAVAM.{0,20}(\d{11})/);
  if (nearRenavam) return nearRenavam[1];
  
  return undefined;
}

function extractExerciseYear(normalized: string): number | undefined {
  const match = normalized.match(/EXERCICIO\s*:?\s*(20[2-3]\d)/);
  if (match) return parseInt(match[1], 10);
  
  const nearExercise = normalized.match(/EXERCICIO.{0,10}(20[2-3]\d)/);
  if (nearExercise) return parseInt(nearExercise[1], 10);
  
  return undefined;
}

function extractYearPair(normalized: string): { fabricationYear?: number; modelYear?: number } {
  const yearPairMatch = normalized.match(/\b(19[9]\d|20[0-2]\d)\s+(19[9]\d|20[0-2]\d)\b/);
  if (yearPairMatch) {
    const first = parseInt(yearPairMatch[1], 10);
    const second = parseInt(yearPairMatch[2], 10);
    if (second >= first && second - first <= 2) {
      return { fabricationYear: first, modelYear: second };
    }
  }
  return {};
}

function extractSingleYear(normalized: string): number | undefined {
  const patterns = [
    /ANO\s*(?:MODELO|FABRICACAO)\s*:?\s*(19[9]\d|20[0-2]\d)/,
    /(?:MODELO|FABRICACAO)\s*:?\s*(19[9]\d|20[0-2]\d)/,
    /\b(19[9]\d|20[0-2]\d)\b/
  ];
  
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match) {
      const year = parseInt(match[1], 10);
      if (year >= 1990 && year <= 2030) return year;
    }
  }
  
  return undefined;
}

function extractFuelType(normalized: string): string | undefined {
  const fuelMap: Record<string, string> = {
    'GASOLINA': 'Gasolina',
    'ETANOL': 'Etanol',
    'ALCOOL': 'Etanol',
    'ALCOOL/GASOLINA': 'Flex',
    'GASOLINA/ALCOOL': 'Flex',
    'FLEX': 'Flex',
    'DIESEL': 'Diesel',
    'GNV': 'GNV',
    'GAS NATURAL': 'GNV',
    'ELETRICO': 'Eletrico',
    'ELETRICA': 'Eletrico',
    'HIBRIDO': 'Flex',
    'HIBRIDA': 'Flex'
  };
  
  for (const [key, value] of Object.entries(fuelMap)) {
    if (normalized.includes(key)) return value;
  }
  
  return undefined;
}

function matchVehicleFromCatalog(brandHint?: string, modelHint?: string): { brand: string; model: string } | null {
  const allModels: Array<{ brand: string; model: VehicleModel }> = [];
  
  for (const brandData of VEHICLE_CATALOG) {
    for (const model of brandData.models) {
      allModels.push({ brand: brandData.brand, model });
    }
  }
  
  if (brandHint) {
    const brandMatch = allModels.find(m => 
      normalizeText(m.brand).includes(normalizeText(brandHint))
    );
    if (brandMatch) {
      if (modelHint) {
        const modelMatch = allModels
          .filter(m => m.brand === brandMatch.brand)
          .find(m => normalizeText(m.model.name).includes(normalizeText(modelHint)));
        if (modelMatch) return { brand: modelMatch.brand, model: modelMatch.model.name };
      }
      return { brand: brandMatch.brand, model: brandMatch.model.name };
    }
  }
  
  if (modelHint) {
    const modelMatch = allModels.find(m => 
      normalizeText(m.model.name).includes(normalizeText(modelHint))
    );
    if (modelMatch) return { brand: modelMatch.brand, model: modelMatch.model.name };
  }
  
  return null;
}

function parseMarcaModelo(text: string): { brand?: string; model?: string } | null {
  const marcaModeloMatch = text.match(/MARCA\s*\/\s*MODELO\s*:?\s*([A-Z0-9\s\/\-\.]+)/i);
  if (!marcaModeloMatch) return null;
  
  const value = marcaModeloMatch[1].trim();
  const parts = value.split('/').map(p => p.trim()).filter(p => p);
  if (parts.length >= 2) {
    return { brand: parts[0], model: parts.slice(1).join(' ') };
  }
  return null;
}

function estimateDueDate(plate: string, exerciseYear: number): string | undefined {
  const lastDigit = plate.replace(/\D/g, '').slice(-1);
  if (!lastDigit) return undefined;
  
  const digit = parseInt(lastDigit, 10);
  let month: number;
  
  if (digit === 1 || digit === 2) month = 7;
  else if (digit === 3 || digit === 4) month = 8;
  else if (digit === 5 || digit === 6) month = 9;
  else if (digit === 7 || digit === 8) month = 10;
  else month = 11;
  
  const lastDay = new Date(exerciseYear, month + 1, 0).getDate();
  return `${String(lastDay).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${exerciseYear}`;
}

function extractCrlvData(normalized: string, rawText: string): ParsedCrlvData {
  const plate = extractPlate(normalized);
  const renavam = extractRenavam(normalized);
  const exerciseYear = extractExerciseYear(normalized) || new Date().getFullYear();
  const yearPair = extractYearPair(normalized);
  const fuelType = extractFuelType(normalized);
  
  let brand: string | undefined;
  let model: string | undefined;
  
  const marcaModelo = parseMarcaModelo(normalized);
  if (marcaModelo) {
    const catalogMatch = matchVehicleFromCatalog(marcaModelo.brand, marcaModelo.model);
    if (catalogMatch) {
      brand = catalogMatch.brand;
      model = catalogMatch.model;
    } else {
      brand = marcaModelo.brand;
      model = marcaModelo.model;
    }
  } else {
    const brandMatch = normalized.match(/MARCA\s*:?\s*([A-Z\s]+)/);
    const modelMatch = normalized.match(/(?:MODELO|VEICULO)\s*:?\s*([A-Z0-9\s]+)/);
    
    const catalogMatch = matchVehicleFromCatalog(
      brandMatch?.[1]?.trim(),
      modelMatch?.[1]?.trim()
    );
    
    if (catalogMatch) {
      brand = catalogMatch.brand;
      model = catalogMatch.model;
    } else {
      brand = brandMatch?.[1]?.trim();
      model = modelMatch?.[1]?.trim();
    }
  }
  
  const dueDate = plate ? estimateDueDate(plate, exerciseYear) : undefined;
  
  const parts: string[] = [];
  if (plate) parts.push(`Placa ${plate}`);
  if (renavam) parts.push(`Renavam ${renavam}`);
  parts.push(`Exercicio ${exerciseYear}`);
  const rawSummary = parts.join(' | ');
  
  return {
    docType: 'CRLV',
    plate,
    brand,
    model,
    year: yearPair.modelYear,
    fabricationYear: yearPair.fabricationYear,
    renavam,
    exerciseYear,
    fuelType,
    dueDate,
    rawSummary
  };
}

function extractMrzValidity(rawText: string): string | undefined {
  const mrzMatch = rawText.match(/\d{6}[0-9X][MF<](\d{6})[0-9X]BRA/);
  if (mrzMatch) {
    const dateStr = mrzMatch[1];
    const year = parseInt(dateStr.slice(0, 2), 10) + 2000;
    const month = parseInt(dateStr.slice(2, 4), 10);
    const day = parseInt(dateStr.slice(4, 6), 10);
    
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
  }
  return undefined;
}

function extractCnhData(normalized: string, rawText: string): ParsedCnhData {
  let validUntil = extractMrzValidity(rawText);
  
  if (!validUntil) {
    const validityMatch = normalized.match(/VALIDADE\s*:?\s*(\d{2}\/\d{2}\/\d{4})/);
    if (validityMatch) {
      validUntil = validityMatch[1];
    } else {
      const dateMatches = rawText.match(/\d{2}\/\d{2}\/\d{4}/g);
      if (dateMatches) {
        const futureDates = dateMatches
          .map(d => new Date(d.split('/').reverse().join('-')))
          .filter(d => !isNaN(d.getTime()) && d > new Date())
          .sort((a, b) => b.getTime() - a.getTime());
        if (futureDates.length > 0) {
          const d = futureDates[0];
          validUntil = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
        }
      }
    }
  }
  
  let category: string | undefined;
  const catMatch = normalized.match(/(?:CAT|CATEGORIA|CAT\. HAB\.)\s*:?\s*([ABDE]{1,2})/);
  if (catMatch) {
    category = catMatch[1];
  }
  
  const hasEar = normalized.includes('EAR') || normalized.includes('EXERCE ATIVIDADE REMUNERADA');
  
  const catLabel = category ? `Cat. ${category}` : 'Categoria nao identificada';
  const earLabel = hasEar ? 'EAR: Ativo' : 'Sem EAR (atencao para app)';
  const rawSummary = `CNH ${catLabel} | ${earLabel}`;
  
  return {
    docType: 'CNH',
    validUntil,
    category,
    hasEar,
    rawSummary
  };
}

export async function parseVehicleOrDriverDocumentFromFile(file: File): Promise<ParsedDocumentResult> {
  try {
    const text = await extractTextFromPdfFile(file);
    if (!text || text.trim().length < 20) return null;
    
    const normalized = normalizeText(text);
    const docType = detectDocumentType(normalized);
    
    if (docType === 'CNH') {
      return extractCnhData(normalized, text);
    }
    
    if (docType === 'CRLV') {
      return extractCrlvData(normalized, text);
    }
    
    return null;
  } catch {
    return null;
  }
}

export function parseVehicleOrDriverDocument(rawText: string): ParsedDocumentResult {
  if (!rawText || rawText.trim().length < 20) return null;
  
  const normalized = normalizeText(rawText);
  const docType = detectDocumentType(normalized);
  
  if (docType === 'CNH') {
    return extractCnhData(normalized, rawText);
  }
  
  if (docType === 'CRLV') {
    return extractCrlvData(normalized, rawText);
  }
  
  return null;
}
