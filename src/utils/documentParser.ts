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
  hasEar: boolean | null;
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

function extractCurrentPlate(normalized: string): string | undefined {
  const plateValue = normalized.match(
    /\bPLACA\b(?:\s*\/?\s*EXERCICIO\b)?\s*:?\s*([A-Z0-9-]{7,8})\b/,
  )?.[1];
  if (!plateValue) return undefined;

  const cleanPlate = plateValue.replace(/-/g, '');
  if (/^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(cleanPlate) ||
      /^[A-Z]{3}[0-9]{4}$/.test(cleanPlate)) {
    return cleanPlate;
  }
  return undefined;
}

function extractExerciseYear(normalized: string): number | undefined {
  const yearMatch = normalized.match(
    /\bEXERCICIO\b(?:\s*\/?\s*PLACA\b)?\s*[:.]?\s*(?:[A-Z]{3}(?:[0-9][A-Z][0-9]{2}|-?[0-9]{4})\s+)?(20[2-3]\d)\b/,
  );
  return yearMatch ? parseInt(yearMatch[1], 10) : undefined;
}

function extractYearPair(normalized: string): { fabricationYear?: number; modelYear?: number } {
  const yearPair = normalized.match(
    /\bANO\s+(?:DE\s+)?FABRICAC(?:AO|\.?)\s*\/\s*MODELO\b\s*[:.]?\s*(19\d{2}|20[0-3]\d)\s*[\/\s-]+\s*(19\d{2}|20[0-3]\d)\b/,
  ) ?? normalized.match(
    /\bANO\s+(?:DE\s+)?FABRICAC(?:AO|\.?)\b[\s\S]{0,80}\bANO\s+MODELO\b[\s\S]{0,40}?\b(19\d{2}|20[0-3]\d)\b\s*[\/\s-]+\s*\b(19\d{2}|20[0-3]\d)\b/,
  ) ?? normalized.match(
    /\bANO\s+(?:DE\s+)?FABRICAC(?:AO|\.?)\s*[:.]?\s*(19\d{2}|20[0-3]\d)\b[\s\S]{0,40}\bANO\s+MODELO\s*[:.]?\s*(19\d{2}|20[0-3]\d)\b/,
  );
  if (!yearPair) return {};

  const fabricationYear = parseInt(yearPair[1], 10);
  const modelYear = parseInt(yearPair[2], 10);
  if (modelYear < fabricationYear || modelYear - fabricationYear > 2) return {};
  return { fabricationYear, modelYear };
}

function extractRenavam(normalized: string): string | undefined {
  return normalized.match(/\bRENAVAM\b\s*[:.]?\s*(\d{9,11})\b/)?.[1];
}

function parseMarcaModelo(text: string): { brand?: string; model?: string } | null {
  const fieldLabel = '(?:COR(?:\\s+PREDOMINANTE)?|ANO(?:\\s+(?:DE\\s+)?FABRICAC[AÃ]O|\\s+MODELO)?|PLACA|CHASSI|RENAVAM|COMBUST[IÍ]VEL|ESP[EÉ]CIE|CATEGORIA|EXERC[IÍ]CIO|C[ÓO]DIGO|OBSERVA[CÇ][AÃ]O(?:\\s+DO\\s+VE[IÍ]CULO)?|NOME|CPF|UF|MUNIC[IÍ]PIO|CRV|EIXOS|POT[EÊ]NCIA|CILINDRADA|TIPO)';
  const labeledValue = text.match(new RegExp(
    `\\bMARCA\\s*\\/\\s*MODELO(?:\\s*\\/\\s*VERS[AÃ]O)?\\b\\s*:?\\s*([\\p{L}\\d][\\p{L}\\d\\s/().-]*?)(?=\\s+${fieldLabel}\\b\\s*:?|$)`,
    'iu',
  ));
  const value = labeledValue?.[1]?.trim() ?? text.trim();
  if (!value) return null;

  const brands = VEHICLE_CATALOG
    .map(item => item.brand)
    .sort((a, b) => b.length - a.length);
  for (const brand of brands) {
    const brandPattern = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const match = value.match(new RegExp(
      `^\\s*(${brandPattern})\\s*(?:\\/\\s*|\\s+-\\s+|-)\\s*(.+?)\\s*$`,
      'iu',
    ));
    if (match) {
      return { brand: match[1].trim(), model: match[2].trim() };
    }
  }

  if (labeledValue) {
    const separatorMatch = value.match(/^(.+?)\s*(\/|\s+-\s+|-)\s*(.+)$/);
    if (separatorMatch) {
      return { brand: separatorMatch[1].trim(), model: separatorMatch[3].trim() };
    }
  }

  return null;
}

function normalizeVehicleValue(value: string): string {
  return normalizeText(value)
    .replace(/[/-]+/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function matchVehicleFromCatalog(brandHint?: string, modelHint?: string): { brand: string; model: string } | null {
  const allModels: Array<{ brand: string; model: VehicleModel }> = [];

  for (const brandData of VEHICLE_CATALOG) {
    for (const model of brandData.models) {
      allModels.push({ brand: brandData.brand, model });
    }
  }

  const normBrandHint = brandHint ? normalizeVehicleValue(brandHint) : '';
  const normModelHint = modelHint ? normalizeVehicleValue(modelHint) : '';
  if (!normModelHint) return null;

  const brandModels = normBrandHint
    ? allModels.filter(item => normalizeVehicleValue(item.brand) === normBrandHint)
    : allModels;
  if (brandModels.length === 0) return null;

  const exactMatches = brandModels.filter(item =>
    normalizeVehicleValue(item.model.name) === normModelHint
  );
  if (exactMatches.length === 1) {
    return { brand: exactMatches[0].brand, model: exactMatches[0].model.name };
  }
  if (exactMatches.length > 1) return null;

  const containsWholeValue = (text: string, value: string) =>
    ` ${text} `.includes(` ${value} `);
  const partialMatches = brandModels.filter(item => {
    const candidate = normalizeVehicleValue(item.model.name);
    const candidateLetters = candidate.replace(/[^A-Z]/g, '').length;
    if (candidateLetters < 5) return false;
    return containsWholeValue(normModelHint, candidate) ||
      containsWholeValue(candidate, normModelHint);
  });
  if (partialMatches.length === 1) {
    return { brand: partialMatches[0].brand, model: partialMatches[0].model.name };
  }

  return null;
}

function extractFuelType(normalized: string): string | undefined {
  const fuelValue = normalized.match(/\bCOMBUSTIVEL\b\s*[:.]?\s*([A-Z/ ]{1,32})/)?.[1]?.trim();
  if (!fuelValue) return undefined;

  const fuelMap: Record<string, string> = {
    'ALCOOL/GASOLINA': 'Flex',
    'GASOLINA/ALCOOL': 'Flex',
    'FLEX': 'Flex',
    'GASOLINA': 'Gasolina',
    'ETANOL': 'Etanol',
    'ALCOOL': 'Etanol',
    'DIESEL': 'Diesel',
    'GNV': 'GNV',
    'GAS NATURAL': 'GNV',
    'ELETRICO': 'Eletrico',
    'ELETRICA': 'Eletrico',
    'HIBRIDO': 'Flex',
    'HIBRIDA': 'Flex'
  };
  
  for (const [key, value] of Object.entries(fuelMap)) {
    if (fuelValue.includes(key)) return value;
  }
  
  return undefined;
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
  
  const lastDay = new Date(exerciseYear, month, 0).getDate();
  return `${String(lastDay).padStart(2, '0')}/${String(month).padStart(2, '0')}/${exerciseYear}`;
}

function extractCrlvData(normalized: string, rawText: string): ParsedCrlvData {
  const plate = extractCurrentPlate(normalized);
  const exerciseYear = extractExerciseYear(normalized);
  const yearPair = extractYearPair(normalized);
  const renavam = extractRenavam(normalized);
  const fuelType = extractFuelType(normalized);
  
  let brand: string | undefined;
  let model: string | undefined;
  
  const marcaModelo = parseMarcaModelo(rawText);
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
  
  const dueDate = plate && exerciseYear !== undefined
    ? estimateDueDate(plate, exerciseYear)
    : undefined;
  
  const parts: string[] = [];
  if (plate) parts.push(`Placa ${plate}`);
  if (renavam) parts.push(`Renavam ${renavam}`);
  if (yearPair.fabricationYear !== undefined) parts.push(`Fabricacao ${yearPair.fabricationYear}`);
  if (yearPair.modelYear !== undefined) parts.push(`Modelo ${yearPair.modelYear}`);
  if (exerciseYear !== undefined) parts.push(`Exercicio ${exerciseYear}`);
  if (fuelType) parts.push(`Combustivel ${fuelType}`);
  const vehicleName = [brand, model].filter(Boolean).join(' ');
  if (vehicleName) parts.push(`Marca/Modelo ${vehicleName}`);
  if (dueDate) parts.push(`Vencimento estimado ${dueDate}`);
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

const CNH_CATEGORIES = ['AB', 'AC', 'AD', 'AE', 'A', 'B', 'C', 'D', 'E'];
const CNH_CATEGORY_PATTERN = '(AB|AC|AD|AE|A|B|C|D|E)';

function formatStrictDate(year: number, month: number, day: number): string | undefined {
  if (!Number.isInteger(year) || year < 1 || year > 9999 ||
      !Number.isInteger(month) || month < 1 || month > 12 ||
      !Number.isInteger(day) || day < 1 || day > 31) {
    return undefined;
  }

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) {
    return undefined;
  }

  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
}

function extractMrzValidity(rawText: string): string | undefined {
  const compactMrz = rawText.toUpperCase().replace(/[^A-Z0-9<]/g, '');
  const mrzMatch = compactMrz.match(/\d{6}[0-9X][MF<](\d{6})[0-9X]BRA/);
  if (!mrzMatch) return undefined;

  const dateStr = mrzMatch[1];
  return formatStrictDate(
    2000 + parseInt(dateStr.slice(0, 2), 10),
    parseInt(dateStr.slice(2, 4), 10),
    parseInt(dateStr.slice(4, 6), 10),
  );
}

function extractValidityFromOcrText(ocrText: string): string | undefined {
  const dateRegex = /(\d{2})[/. -](\d{2})[/. -](\d{4})/g;
  const dates = new Set<string>();
  let match;

  while ((match = dateRegex.exec(ocrText)) !== null) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    const value = formatStrictDate(year, month, day);
    if (value) dates.add(value);
  }

  return dates.size === 1 ? [...dates][0] : undefined;
}

function extractCnhCategory(normalized: string): string | undefined {
  const categoryLabel = new RegExp(
    `(?:CATEGORIA|CAT(?:\\.?\\s*HAB)?\\.?|HAB\\.?)\\s*[:.]?\\s*${CNH_CATEGORY_PATTERN}\\b`,
  );
  const match = normalized.match(categoryLabel);
  return match && CNH_CATEGORIES.includes(match[1]) ? match[1] : undefined;
}

function extractLabeledValidity(text: string): string | undefined {
  const lines = text.split(/\r?\n/).map(line => normalizeText(line));

  for (let i = 0; i < lines.length; i++) {
    const validityIndex = lines[i].indexOf('VALIDADE');
    if (validityIndex === -1) continue;

    const sameLine = lines[i].slice(validityIndex + 'VALIDADE'.length);
    const emissionIndex = sameLine.indexOf('EMISSAO');
    const validityValue = emissionIndex === -1 ? sameLine : sameLine.slice(0, emissionIndex);
    const sameLineDate = validityValue.match(/\b(\d{2})[/. -](\d{2})[/. -](\d{4})\b/);
    if (sameLineDate) {
      const date = formatStrictDate(
        Number(sameLineDate[3]),
        Number(sameLineDate[2]),
        Number(sameLineDate[1]),
      );
      if (date) return date;
    }

    for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
      if (/\b(?:EMISSAO|1A\s+HABILITACAO|PRIMEIRA\s+HABILITACAO)\b/.test(lines[j])) break;
      const dateMatch = lines[j].match(/\b(\d{2})[/. -](\d{2})[/. -](\d{4})\b/);
      if (!dateMatch) continue;
      const date = formatStrictDate(
        Number(dateMatch[3]),
        Number(dateMatch[2]),
        Number(dateMatch[1]),
      );
      if (date) return date;
    }
  }

  return undefined;
}

function extractCategoryFromOcrText(ocrText: string): string | undefined {
  const normalized = normalizeText(ocrText);
  const category = extractCnhCategory(normalized);
  if (category) return category;

  const lines = ocrText.split(/\r?\n/).map(line => normalizeText(line));
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('VALIDADE')) continue;
    for (let j = i; j < Math.min(i + 4, lines.length); j++) {
      const lineMatch = lines[j].match(new RegExp(`\\b${CNH_CATEGORY_PATTERN}\\b`));
      if (lineMatch && CNH_CATEGORIES.includes(lineMatch[1])) return lineMatch[1];
    }
  }

  return undefined;
}

function extractEarStatus(text: string): boolean | null {
  const normalized = normalizeText(text);
  if (/\b(?:NAO EXERCE|NAO POSSUI|SEM)\s+(?:A\s+)?EAR\b/.test(normalized) ||
      /\bEAR\s*[:\-]?\s*(?:NAO|N)\b/.test(normalized) ||
      /\bNAO EXERCE ATIVIDADE REMUNERADA\b/.test(normalized)) {
    return false;
  }
  if (/\bEAR\b/.test(normalized) ||
      normalized.includes('EXERCE ATIVIDADE REMUNERADA') ||
      normalized.includes('ATIVIDADE REMUNERADA')) {
    return true;
  }
  return null;
}

function formatCnhSummary(category?: string, hasEar: boolean | null = null): string {
  const catLabel = category ? `Cat. ${category}` : 'Categoria nao identificada';
  const earLabel = hasEar === true
    ? 'EAR: Ativo'
    : hasEar === false
      ? 'Sem EAR (atencao para app)'
      : 'EAR: Nao identificado';
  return `CNH ${catLabel} | ${earLabel}`;
}

async function extractTextFromCnhImage(file: File): Promise<string> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return '';

  let loadingTask: any;
  let pdf: any;
  let page: any;
  let canvas: HTMLCanvasElement | undefined;
  let worker: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | undefined;

  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');
    const pdfjs = (pdfjsLib as any).getDocument ? pdfjsLib : (pdfjsLib as any).default;
    if (pdfjs.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
    }

    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false,
      useSystemFonts: true,
    });
    pdf = await loadingTask.promise;
    page = await pdf.getPage(1);

    const viewport = page.getViewport({ scale: 2.5 });
    canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext('2d');
    if (!context) return '';

    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;

    const { createWorker } = await import('tesseract.js');
    const assetRoot = `${window.location.origin}/tesseract`;
    worker = await createWorker('por', undefined, {
      workerPath: `${assetRoot}/worker.min.js`,
      corePath: `${assetRoot}/core`,
      langPath: `${assetRoot}/lang-data/por/4.0.0_best_int`,
      workerBlobURL: false,
      gzip: true,
      cacheMethod: 'none',
    });
    return (await worker.recognize(canvas)).data.text;
  } catch (error) {
    console.warn('CNH OCR failed; continuing without OCR results.', error);
    return '';
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch (error) {
        console.warn('Could not terminate the CNH OCR worker.', error);
      }
    }
    try {
      page?.cleanup?.();
    } catch (error) {
      console.warn('Could not clean up the CNH PDF page.', error);
    }
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    try {
      if (pdf) {
        await pdf.destroy();
      } else if (loadingTask) {
        await loadingTask.destroy();
      }
    } catch (error) {
      console.warn('Could not clean up the CNH PDF resources.', error);
    }
  }
}

function extractCnhData(normalized: string, rawText: string): ParsedCnhData {
  const validUntil = extractLabeledValidity(rawText) ?? extractMrzValidity(rawText);
  const category = extractCnhCategory(normalized);
  const hasEar = extractEarStatus(rawText);

  return {
    docType: 'CNH',
    validUntil,
    category,
    hasEar,
    rawSummary: formatCnhSummary(category, hasEar),
  };
}

function detectDocumentType(normalized: string): 'CNH' | 'CRLV' | null {
  const cnhTitle = /\bCARTEIRA\s+NACIONAL\s+DE\s+HABILITACAO\b/.test(normalized);
  const crlvTitle = /\bCERTIFICADO\s+DE\s+REGISTRO\s+E\s+LICENCIAMENTO(?:\s+DE\s+VEICULO)?(?:\s*[-–—]\s*DIGITAL|\s+EM\s+MEIO\s+DIGITAL)?\b/.test(normalized);

  if (cnhTitle && crlvTitle) return null;
  if (cnhTitle) return 'CNH';
  if (crlvTitle) return 'CRLV';

  const compactText = normalized.replace(/\s+/g, '');
  const cnhEvidence: Array<[RegExp, number]> = [
    [/\bCNH(?:\s*DIGITAL)?\b/, 8],
    [/\bSENATRAN\b/, 4],
    [/\bASSINADOR\s+SERPRO\b/, 4],
    [/\bPRIMEIRA\s+HABILITACAO\b/, 3],
    [/\bCATEGORIA\b/, 2],
    [/\bHABILITACAO\b/, 2],
    [/\bVALIDADE\b/, 1],
    [/\bREGISTRO\b/, 1],
  ];
  const crlvEvidence: Array<[RegExp, number]> = [
    [/\bCRLV(?:\s*[- ]?\s*E)?\b/, 8],
    [/\bRENAVAM\b/, 4],
    [/\bCHASSI\b/, 3],
    [/\bPLACA\b/, 2],
    [/\bMARCA\s*\/\s*MODELO\b/, 2],
    [/\bEXERCICIO\b/, 1],
  ];

  const scoreEvidence = (evidence: Array<[RegExp, number]>, text: string) =>
    evidence.reduce((score, [pattern, weight]) => score + (pattern.test(text) ? weight : 0), 0);

  const cnhMrzScore = /\d{6}[0-9X][MF<]\d{6}[0-9X]BRA/.test(compactText) ? 8 : 0;
  const cnhScore = scoreEvidence(cnhEvidence, normalized) + cnhMrzScore;
  const crlvScore = scoreEvidence(crlvEvidence, normalized);
  const minimumScore = 6;
  const minimumLead = 2;

  if (cnhScore >= minimumScore && cnhScore - crlvScore >= minimumLead) return 'CNH';
  if (crlvScore >= minimumScore && crlvScore - cnhScore >= minimumLead) return 'CRLV';
  return null;
}

interface PositionedPdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function reconstructPdfText(items: readonly PositionedPdfTextItem[]): string {
  const sortedItems = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Array<{ y: number; items: PositionedPdfTextItem[] }> = [];
  const lineTolerance = 3;

  for (const item of sortedItems) {
    const line = lines[lines.length - 1];
    if (!line || Math.abs(line.y - item.y) > lineTolerance) {
      lines.push({ y: item.y, items: [item] });
    } else {
      line.items.push(item);
      line.y = (line.y * (line.items.length - 1) + item.y) / line.items.length;
    }
  }

  const outputLines: string[] = [];
  for (const line of lines) {
    let segment = '';
    let previousItem: PositionedPdfTextItem | undefined;

    for (const item of line.items.sort((a, b) => a.x - b.x)) {
      const gap = previousItem
        ? item.x - (previousItem.x + previousItem.width)
        : 0;
      const columnGap = previousItem
        ? Math.max(28, Math.max(previousItem.height, item.height) * 3)
        : 0;

      if (segment && gap > columnGap) {
        outputLines.push(segment.trim());
        segment = '';
      } else if (segment && gap > 0.5 && !/\s$/.test(segment)) {
        segment += ' ';
      } else if (segment && gap >= -1 &&
          /[A-Z0-9:]$/i.test(segment) && /^[A-Z0-9]/i.test(item.str)) {
        segment += ' ';
      }

      segment += item.str;
      previousItem = item;
    }

    if (segment.trim()) outputLines.push(segment.trim());
  }

  return outputLines.join('\n');
}

async function extractTextFromPdfWithPdfJs(file: File): Promise<string> {
  if (typeof window === 'undefined') return '';

  let loadingTask: any;
  let pdf: any;
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');

    const pdfjs = (pdfjsLib as any).getDocument ? pdfjsLib : (pdfjsLib as any).default;

    if (pdfjs.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
    }

    const arrayBuffer = await file.arrayBuffer();
    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(arrayBuffer),
      isEvalSupported: false,
      useSystemFonts: true
    });

    pdf = await loadingTask.promise;
    let fullText = '';

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      try {
        const textContent = await page.getTextContent();
        const positionedItems: PositionedPdfTextItem[] = [];
        for (const item of textContent.items) {
          if (!('str' in item) || typeof item.str !== 'string' || !item.str.trim()) continue;

          const transform = item.transform;
          positionedItems.push({
            str: item.str.trim(),
            x: Number.isFinite(transform?.[4]) ? transform[4] : 0,
            y: Number.isFinite(transform?.[5]) ? transform[5] : 0,
            width: Number.isFinite(item.width) ? item.width : 0,
            height: Number.isFinite(item.height) ? item.height : 0,
          });
        }

        const pageText = reconstructPdfText(positionedItems);
        if (pageText) fullText += `${pageText}\n`;
      } finally {
        page.cleanup?.();
      }
    }

    return fullText.trim();
  } catch (error) {
    console.warn('Could not extract PDF text; continuing with fallback parsing.', error);
    return '';
  } finally {
    try {
      if (pdf) {
        await pdf.destroy();
      } else if (loadingTask) {
        await loadingTask.destroy();
      }
    } catch (error) {
      console.warn('Could not clean up PDF text extraction resources.', error);
    }
  }
}

async function extractQrCodeFromPdf(file: File): Promise<string> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return '';

  const barcodeWindow = window as Window & {
    BarcodeDetector?: new (options: { formats: string[] }) => {
      detect(source: HTMLCanvasElement): Promise<Array<{ rawValue?: string }>>;
    };
  };
  const BarcodeDetectorConstructor = barcodeWindow.BarcodeDetector;
  if (typeof BarcodeDetectorConstructor !== 'function') return '';

  let loadingTask: any;
  let pdf: any;
  let page: any;
  let canvas: HTMLCanvasElement | undefined;
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');
    const pdfjs = (pdfjsLib as any).getDocument ? pdfjsLib : (pdfjsLib as any).default;
    
    if (pdfjs.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
    }
    
    const arrayBuffer = await file.arrayBuffer();
    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(arrayBuffer),
      isEvalSupported: false,
      useSystemFonts: true
    });
    
    pdf = await loadingTask.promise;
    page = await pdf.getPage(1);
    
    const viewport = page.getViewport({ scale: 2.0 });
    const canvasWidth = Math.ceil(viewport.width);
    const canvasHeight = Math.ceil(viewport.height);
    if (!Number.isSafeInteger(canvasWidth) || !Number.isSafeInteger(canvasHeight) ||
        canvasWidth <= 0 || canvasHeight <= 0 || canvasWidth > 32767 ||
        canvasHeight > 32767 || canvasWidth * canvasHeight > 20_000_000) {
      return '';
    }

    canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const context = canvas.getContext('2d');
    
    if (!context) return '';
    
    await page.render({
      canvasContext: context,
      viewport,
    }).promise;
    
    const barcodeDetector = new BarcodeDetectorConstructor({ formats: ['qr_code'] });
    const barcodes = await barcodeDetector.detect(canvas);
    
    if (barcodes.length > 0 && barcodes[0].rawValue) {
      return barcodes[0].rawValue;
    }
    
    return '';
  } catch {
    console.warn('Could not extract QR code from PDF; continuing without QR data.');
    return '';
  } finally {
    try {
      page?.cleanup?.();
    } catch (error) {
      console.warn('Could not clean up the PDF QR page.', error);
    }
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    try {
      if (pdf) {
        await pdf.destroy();
      } else if (loadingTask) {
        await loadingTask.destroy();
      }
    } catch (error) {
      console.warn('Could not clean up PDF QR resources.', error);
    }
  }
}

export async function extractTextFromPdfFile(file: File): Promise<string> {
  const processingPromise = (async () => {
    try {
      let text = await extractTextFromPdfWithPdfJs(file);
      
      if (text.length < 25) {
        const qrText = await extractQrCodeFromPdf(file);
        if (qrText) {
          text += '\n' + qrText;
        }
      }
      
      return text;
    } catch {
      return '';
    }
  })();

  const timeoutPromise = new Promise<string>((resolve) => {
    setTimeout(() => resolve(''), 5000);
  });

  return Promise.race([processingPromise, timeoutPromise]);
}

export async function parseVehicleOrDriverDocumentFromFile(file: File): Promise<ParsedDocumentResult> {
  try {
    const text = await extractTextFromPdfFile(file);
    const normalized = normalizeText(text);
    let docType = detectDocumentType(normalized);
    let ocrText = '';

    if (docType !== 'CRLV' || !extractCurrentPlate(normalized)) {
      ocrText = await extractTextFromCnhImage(file);
      if (!docType) {
        docType = detectDocumentType(normalizeText(ocrText));
      }
    }
    
    if (docType === 'CNH') {
      const cnhData = extractCnhData(normalized, text);
      cnhData.validUntil ??= extractLabeledValidity(ocrText) ??
        extractMrzValidity(ocrText) ??
        extractValidityFromOcrText(ocrText);
      cnhData.category ??= extractCategoryFromOcrText(ocrText);
      cnhData.hasEar ??= extractEarStatus(ocrText);
      cnhData.rawSummary = formatCnhSummary(cnhData.category, cnhData.hasEar);
      return cnhData;
    }
    
    if (docType === 'CRLV') {
      const combinedText = ocrText ? `${text}\n${ocrText}` : text;
      return extractCrlvData(normalizeText(combinedText), combinedText);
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
