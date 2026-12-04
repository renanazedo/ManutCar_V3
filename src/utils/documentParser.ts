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

async function extractTextFromPdfWithPdfJs(file: File): Promise<string> {
  if (typeof window === 'undefined') return '';
  
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');
    
    const pdfjs = (pdfjsLib as any).getDocument ? pdfjsLib : (pdfjsLib as any).default;
    
    if (pdfjs.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(arrayBuffer),
      isEvalSupported: false,
      useSystemFonts: true
    });
    
    const pdf = await loadingTask.promise;
    let fullText = '';
    
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      let lastY: number | null = null;
      let lineText = '';
      
      for (const item of textContent.items) {
        if ('str' in item && item.str) {
          const y = item.transform[5];
          
          if (lastY !== null && Math.abs(y - lastY) > 4) {
            fullText += lineText.trim() + '\n';
            lineText = '';
          }
          
          lineText += item.str + ' ';
          lastY = y;
        }
      }
      
      if (lineText.trim()) {
        fullText += lineText.trim() + '\n';
      }
    }
    
    return fullText.trim();
  } catch {
    return '';
  }
}

async function extractQrCodeFromPdf(file: File): Promise<string> {
  if (typeof document === 'undefined' || !('BarcodeDetector' in window)) return '';
  
  try {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');
    const pdfjs = (pdfjsLib as any).getDocument ? pdfjsLib : (pdfjsLib as any).default;
    
    if (pdfjs.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
    }
    
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(arrayBuffer),
      isEvalSupported: false,
      useSystemFonts: true
    });
    
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    
    const viewport = page.getViewport({ scale: 2.0 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const context = canvas.getContext('2d');
    
    if (!context) return '';
    
    await page.render({
      canvasContext: context,
      viewport: viewport
    }).promise;
    
    const barcodeDetector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
    const barcodes = await barcodeDetector.detect(canvas);
    
    if (barcodes.length > 0 && barcodes[0].rawValue) {
      return barcodes[0].rawValue;
    }
    
    return '';
  } catch {
    return '';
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
