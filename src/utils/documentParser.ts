import { VEHICLE_CATALOG, VehicleModel } from '@/constants/vehicleCatalog';
import { Platform } from 'react-native';

export interface ParsedCrlvData {
  docType: 'CRLV';
  plate?: string;
  uf?: string;
  brand?: string;
  model?: string;
  rawModel?: string;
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

interface PdfToken {
  str: string;
  x: number;
  y: number;
}

let lastPdfTokens: PdfToken[] = [];

function normalizeText(text: string): string {
  return text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTextPreserveLines(text: string): string {
  return text
    .split(/\r?\n/)
    .map(line => normalizeText(line))
    .filter(Boolean)
    .join('\n');
}

function extractCurrentPlate(normalized: string): string | undefined {
  const mercosulPattern = /([A-Z]{3}[0-9][A-Z][0-9]{2})(?![\/][A-Z]{2})/g;
  const oldPattern = /([A-Z]{3}-?[0-9]{4})(?![\/][A-Z]{2})/g;
  
  let match;
  const plates: string[] = [];
  
  while ((match = mercosulPattern.exec(normalized)) !== null) {
    const plate = match[1];
    const afterPlate = normalized.slice(match.index + plate.length, match.index + plate.length + 10);
    if (!afterPlate.match(/^\/[A-Z]{2}/)) {
      plates.push(plate);
    }
  }
  
  if (plates.length === 0) {
    while ((match = oldPattern.exec(normalized)) !== null) {
      const plate = match[1].replace('-', '');
      const afterPlate = normalized.slice(match.index + match[0].length, match.index + match[0].length + 10);
      if (!afterPlate.match(/^\/[A-Z]{2}/)) {
        plates.push(plate);
      }
    }
  }
  
  if (plates.length > 0) {
    return plates[0];
  }
  
  return undefined;
}

function extractExerciseYear(normalized: string): number | undefined {
  const exercicioMatch = normalized.match(/EXERCICIO\s*:?\s*(20[2-3]\d)/i);
  if (exercicioMatch) {
    return parseInt(exercicioMatch[1], 10);
  }
  
  const yearMatch = normalized.match(/\b(20[2-3]\d)\b/);
  if (yearMatch) {
    return parseInt(yearMatch[1], 10);
  }
  return undefined;
}

function extractYearPair(normalized: string): { fabricationYear?: number; modelYear?: number } {
  const anoFabMatch = normalized.match(/ANO\s*DE\s*FABRICACAO\s*:?\s*(19[9]\d|20[0-3]\d)/i);
  const anoModMatch = normalized.match(/ANO\s*MODELO\s*:?\s*(19[9]\d|20[0-3]\d)/i);
  
  if (anoFabMatch && anoModMatch) {
    const fab = parseInt(anoFabMatch[1], 10);
    const mod = parseInt(anoModMatch[1], 10);
    if (fab >= 1990 && fab <= 2035 && mod >= 1990 && mod <= 2035 && mod >= fab && mod - fab <= 2) {
      return { fabricationYear: fab, modelYear: mod };
    }
  }
  
  const yearMatches = normalized.match(/\b(19[9]\d|20[0-3]\d)\b/g);
  if (!yearMatches || yearMatches.length < 2) return {};
  
  const years = yearMatches.map(y => parseInt(y, 10)).filter(y => y >= 1990 && y <= 2035);
  
  for (let i = 0; i < years.length - 1; i++) {
    const first = years[i];
    const second = years[i + 1];
    if (second >= first && second - first <= 2) {
      return { fabricationYear: first, modelYear: second };
    }
  }
  
  return {};
}

function extractRenavam(normalized: string): string | undefined {
  const renavamMatch = normalized.match(/CODIGO\s+RENAVAM\s*:?\s*(\d{9,11})/i);
  if (renavamMatch) {
    return renavamMatch[1];
  }
  
  const cpfPattern = /\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g;
  const crvPattern = /\b\d{12}\b/g;
  
  let cleanText = normalized.replace(cpfPattern, ' ').replace(crvPattern, ' ');
  
  const fallbackMatch = cleanText.match(/\b(\d{9,11})\b/);
  if (fallbackMatch) {
    return fallbackMatch[1];
  }
  
  return undefined;
}

function cleanLabelPrefix(text: string): string {
  return text
    .replace(/^(VERSAO|VERSÃO|MODELO|MARCA)\s+/i, '')
    .replace(/\s+(VERSAO|VERSÃO|MODELO|MARCA)$/i, '')
    .trim();
}

const RESERVED_HEADER_WORDS = new Set([
  'MARCA', 'MODELO', 'VERSAO', 'VERSÃO', 'ESPECIE', 'ESPÉCIE', 'TIPO', 'COMBUSTIVEL', 'COMBUSTÍVEL'
]);

function isReservedHeaderWord(text: string): boolean {
  const normalized = normalizeText(text);
  return RESERVED_HEADER_WORDS.has(normalized);
}

export const DENATRAN_BRAND_ALIASES: Record<string, string> = {
  'VW': 'VOLKSWAGEN',
  'VOLKS': 'VOLKSWAGEN',
  'VOLKSWAGEN': 'VOLKSWAGEN',
  'GM': 'CHEVROLET',
  'CHEV': 'CHEVROLET',
  'CHEVR': 'CHEVROLET',
  'CHEVROLET': 'CHEVROLET',
  'M.BENZ': 'MERCEDES-BENZ',
  'M BENZ': 'MERCEDES-BENZ',
  'MBENZ': 'MERCEDES-BENZ',
  'MB': 'MERCEDES-BENZ',
  'MERCEDES': 'MERCEDES-BENZ',
  'BENZ': 'MERCEDES-BENZ',
  'MERCEDES BENZ': 'MERCEDES-BENZ',
  'MERCEDES-BENZ': 'MERCEDES-BENZ',
  'MMC': 'MITSUBISHI',
  'MIT': 'MITSUBISHI',
  'MITSUBISHI': 'MITSUBISHI',
  'KIA MOTORS': 'KIA',
  'KIA': 'KIA',
  'CAOA': 'CAOA CHERY',
  'CHERY': 'CAOA CHERY',
  'CAOA CHERY': 'CAOA CHERY',
  'CAOA/CHERY': 'CAOA CHERY',
  'CHERY/CAOA': 'CAOA CHERY',
  'PEUG': 'PEUGEOT',
  'PEUGEOT': 'PEUGEOT',
  'CITR': 'CITROEN',
  'CITROEN': 'CITROEN',
  'CITROËN': 'CITROEN',
  'REN': 'RENAULT',
  'RENAULT': 'RENAULT',
  'HYUN': 'HYUNDAI',
  'HMB': 'HYUNDAI',
  'HYUNDAI': 'HYUNDAI',
  'TOY': 'TOYOTA',
  'TOYOTA': 'TOYOTA',
  'HON': 'HONDA',
  'HONDA': 'HONDA',
  'NISS': 'NISSAN',
  'NISSAN': 'NISSAN',
  'SUZ': 'SUZUKI',
  'SUZUKI': 'SUZUKI',
  'SUB': 'SUBARU',
  'SUBARU': 'SUBARU',
  'FIAT': 'FIAT',
  'FORD': 'FORD',
  'JEEP': 'JEEP',
  'BYD': 'BYD',
  'GWM': 'GWM',
  'RAM': 'RAM',
  'JAC': 'JAC',
  'BMW': 'BMW',
  'AUDI': 'AUDI',
  'VOLVO': 'VOLVO',
  'LAND ROVER': 'LAND ROVER',
  'LANDROVER': 'LAND ROVER',
  'LR': 'LAND ROVER',
  'ALFA ROMEO': 'ALFA ROMEO',
  'ALFAROMEO': 'ALFA ROMEO',
  'ASTON MARTIN': 'ASTON MARTIN',
  'ASTONMARTIN': 'ASTON MARTIN',
  'ROLLS ROYCE': 'ROLLS ROYCE',
  'ROLLSROYCE': 'ROLLS ROYCE',
};

const KNOWN_DENATRAN_BRANDS = new Set<string>(Object.values(DENATRAN_BRAND_ALIASES));

function brandExistsInCatalog(brand: string): boolean {
  const normalizedBrand = normalizeText(brand);
  if (KNOWN_DENATRAN_BRANDS.has(normalizedBrand)) {
    return true;
  }
  return VEHICLE_CATALOG.some(b => normalizeText(b.brand) === normalizedBrand);
}

export function normalizeBrandAlias(brand: string): string {
  const cleaned = cleanPrefixes(brand);
  const normalized = normalizeText(cleaned).replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
  return DENATRAN_BRAND_ALIASES[normalized] || DENATRAN_BRAND_ALIASES[normalizeText(cleaned)] || normalized;
}

function cleanPrefixes(text: string): string {
  return text
    .replace(/^\d+\s*-\s*/, '')
    .replace(/^(?:I|IMP)\.?\s*\/\s*/i, '')
    .replace(/^IMPORTADO\s+/i, '')
    .trim();
}

function splitBrandAndModel(rawValue: string): { brand: string; model: string } | null {
  const cleaned = cleanPrefixes(cleanLabelPrefix(rawValue));
  if (!cleaned) return null;

  if (cleaned.includes('/')) {
    const parts = cleaned.split('/').map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const brand = normalizeBrandAlias(cleanLabelPrefix(parts[0]));
      const model = cleanLabelPrefix(parts.slice(1).join(' ').trim());
      if (brand && model && !isReservedHeaderWord(brand) && brandExistsInCatalog(brand)) {
        return { brand, model };
      }
    }
  }

  const spaceParts = cleaned.split(/\s+/).filter(Boolean);
  if (spaceParts.length >= 2) {
    // Try two-word brand first (e.g., CAOA CHERY, LAND ROVER)
    if (spaceParts.length >= 3) {
      const twoWordBrand = normalizeBrandAlias(`${spaceParts[0]} ${spaceParts[1]}`);
      if (!isReservedHeaderWord(twoWordBrand) && brandExistsInCatalog(twoWordBrand)) {
        return { brand: twoWordBrand, model: cleanLabelPrefix(spaceParts.slice(2).join(' ').trim()) };
      }
    }
    const oneWordBrand = normalizeBrandAlias(spaceParts[0]);
    if (!isReservedHeaderWord(oneWordBrand) && brandExistsInCatalog(oneWordBrand)) {
      return { brand: oneWordBrand, model: cleanLabelPrefix(spaceParts.slice(1).join(' ').trim()) };
    }
  }

  return null;
}

function formatBrandDisplay(brand: string): string {
  const catalogMatch = VEHICLE_CATALOG.find(b => normalizeText(b.brand) === normalizeText(brand));
  if (catalogMatch) return catalogMatch.brand;
  if (brand === 'BMW' || brand === 'BYD' || brand === 'GWM' || brand === 'RAM' || brand === 'JAC') {
    return brand;
  }
  return brand
    .toLowerCase()
    .split(/([\s-])/)
    .map(part => (part === ' ' || part === '-' ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join('');
}

function extractMarcaModeloFromLineAboveEspecie(normalized: string): { brand?: string; model?: string } | null {
  const lines = normalized.split('\n');
  const especieKeywords = ['PASSAGEIRO', 'AUTOMOVEL', 'MISTO', 'UTILITARIO', 'CARGA'];
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const hasEspecieKeyword = especieKeywords.some(kw => line.includes(kw));
    
    if (hasEspecieKeyword && i > 0) {
      const prevLine = lines[i - 1].trim();
      if (!prevLine) continue;

      const parsed = splitBrandAndModel(prevLine);
      if (parsed) {
        return parsed;
      }
    }
  }
  
  return null;
}

const RESERVED_LABELS = new Set([
  'PLACA', 'RENAVAM', 'EXERCICIO', 'CHASSI', 'PASSAGEIRO', 'AUTOMOVEL', 'ESPECIE', 'TIPO', 'COMBUSTIVEL', 'COR'
]);

function extractMarcaModeloFromPdfTokens(): { brand?: string; model?: string } | null {
  if (!lastPdfTokens || lastPdfTokens.length === 0) return null;
  
  const labelTokens = lastPdfTokens.filter(t => {
    const norm = normalizeText(t.str);
    return norm.includes('MARCA') && norm.includes('MODELO');
  });
  
  if (labelTokens.length === 0) return null;
  
  const labelToken = labelTokens[0];
  const labelX = labelToken.x;
  const labelY = labelToken.y;
  
  const candidateTokens = lastPdfTokens
    .filter(t => {
      if (t === labelToken) return false;
      const norm = normalizeText(t.str);
      if (!norm) return false;
      if (RESERVED_LABELS.has(norm)) return false;
      const dx = Math.abs(t.x - labelX);
      const dy = labelY - t.y;
      return dx <= 35 && dy > 2 && dy <= 35;
    })
    .sort((a, b) => b.y - a.y);
  
  if (candidateTokens.length === 0) return null;
  
  const firstToken = candidateTokens[0];
  const value = firstToken.str.trim();
  if (!value) return null;

  return splitBrandAndModel(value);
}

function parseMarcaModelo(text: string): { brand?: string; model?: string } | null {
  const pdfResult = extractMarcaModeloFromPdfTokens();
  if (pdfResult && pdfResult.brand && pdfResult.model) {
    return pdfResult;
  }
  
  const normalizedWithLines = normalizeTextPreserveLines(text);
  
  const priorityResult = extractMarcaModeloFromLineAboveEspecie(normalizedWithLines);
  if (priorityResult) {
    return priorityResult;
  }
  
  const marcaModeloMatch = normalizedWithLines.match(/MARCA\s*\/\s*MODELO(?:\s*\/\s*VERSAO)?\s*:?\s*([^\n]+)/i);
  if (marcaModeloMatch) {
    const parsed = splitBrandAndModel(marcaModeloMatch[1]);
    if (parsed) {
      return parsed;
    }
  }

  const headerWords = ['MARCA', 'MODELO', 'VERSAO', 'VERSÃO', 'ANTERIOR', 'UF', 'ESPECIE', 'ESPÉCIE', 'TIPO', 'COMBUSTIVEL', 'COMBUSTÍVEL'];
  const standaloneRegex = /\b(?:(?:I|IMP)\.?\s*\/\s*)?([A-Z][A-Z0-9\.]{1,})\s*\/\s*([A-Z0-9][A-Z0-9 \-\.]{1,})\b/gi;
  let standaloneMatch;
  
  while ((standaloneMatch = standaloneRegex.exec(normalizedWithLines)) !== null) {
    const brand = normalizeBrandAlias(standaloneMatch[1].trim());
    const model = cleanLabelPrefix(standaloneMatch[2].trim());
    
    if (headerWords.some(hw => normalizeText(hw) === normalizeText(brand))) {
      continue;
    }
    
    if (brandExistsInCatalog(brand) && model) {
      return { brand, model };
    }
  }

  const lines = normalizedWithLines.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.includes('MARCA') && !line.includes('MODELO')) {
      const brandValue = normalizeBrandAlias(line.replace(/MARCA\s*:?\s*/i, '').trim());
      if (brandValue) {
        for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
          const nextLine = lines[j].trim();
          if (nextLine.includes('MODELO') || nextLine.includes('VEICULO')) {
            const modelValue = nextLine.replace(/(MODELO|VEICULO)\s*:?\s*/i, '').trim();
            if (modelValue) {
              if (brandExistsInCatalog(brandValue)) {
                return { brand: brandValue, model: modelValue };
              }
            }
          }
        }
      }
    }
  }

  return null;
}

function matchBrandModelsInCatalog(
  allModels: Array<{ brand: string; model: VehicleModel }>,
  normBrandHint: string
): Array<{ brand: string; model: VehicleModel }> {
  return allModels.filter(m => {
    const normCatalogBrand = normalizeText(m.brand);
    if (normCatalogBrand === normBrandHint) return true;
    // Handle combined catalog entries like "Mitsubishi / Kia"
    return normCatalogBrand.split('/').some(part => part.trim() === normBrandHint);
  });
}

function findBestCatalogModel(
  candidates: Array<{ brand: string; model: VehicleModel }>,
  normModelHint: string
): { brand: string; model: VehicleModel } | null {
  if (candidates.length === 0 || !normModelHint) return null;

  const exactMatch = candidates.find(m => normalizeText(m.model.name) === normModelHint);
  if (exactMatch) return exactMatch;

  const partialMatch = candidates.find(m => normModelHint.includes(normalizeText(m.model.name)));
  if (partialMatch) return partialMatch;

  const hintTokens = normModelHint.split(/\s+/).filter(w => w.length >= 2);
  let bestCandidate: { brand: string; model: VehicleModel } | null = null;
  let bestScore = 0;

  for (const candidate of candidates) {
    const modelTokens = normalizeText(candidate.model.name).split(/\s+/).filter(Boolean);
    const matches = hintTokens.filter(ht => modelTokens.some(mt => mt === ht || (ht.length >= 3 && mt.startsWith(ht))));
    if (matches.length === 0) continue;

    // Require at least the primary model name token (or >=2 matching tokens)
    const primaryMatches = modelTokens.length > 0 && hintTokens.includes(modelTokens[0]);
    if (!primaryMatches && matches.length < 2) continue;

    const score = matches.length / Math.max(modelTokens.length, 1);
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return bestCandidate;
}

function matchVehicleFromCatalog(brandHint?: string, modelHint?: string): { brand: string; model: string } | null {
  const allModels: Array<{ brand: string; model: VehicleModel }> = [];
  
  for (const brandData of VEHICLE_CATALOG) {
    for (const model of brandData.models) {
      allModels.push({ brand: brandData.brand, model });
    }
  }
  
  const normBrandHint = brandHint ? normalizeBrandAlias(brandHint) : '';
  const normModelHint = modelHint ? normalizeText(modelHint) : '';
  
  if (normBrandHint && normModelHint) {
    const brandCandidates = matchBrandModelsInCatalog(allModels, normBrandHint);
    if (brandCandidates.length > 0) {
      const matched = findBestCatalogModel(brandCandidates, normModelHint);
      if (matched) {
        return {
          brand: matched.brand === 'Mitsubishi / Kia' ? formatBrandDisplay(normBrandHint) : matched.brand,
          model: matched.model.name,
        };
      }
      // Preserve CRLV model when brand is known but exact trim isn't in catalog
      return {
        brand: brandCandidates[0].brand === 'Mitsubishi / Kia' ? formatBrandDisplay(normBrandHint) : brandCandidates[0].brand,
        model: modelHint!.trim(),
      };
    }
    return { brand: formatBrandDisplay(normBrandHint), model: modelHint!.trim() };
  }
  
  if (normBrandHint) {
    const brandCandidates = matchBrandModelsInCatalog(allModels, normBrandHint);
    if (brandCandidates.length > 0) {
      return {
        brand: brandCandidates[0].brand === 'Mitsubishi / Kia' ? formatBrandDisplay(normBrandHint) : brandCandidates[0].brand,
        model: brandCandidates[0].model.name,
      };
    }
    return { brand: formatBrandDisplay(normBrandHint), model: '' };
  }
  
  if (normModelHint) {
    const matched = findBestCatalogModel(allModels, normModelHint);
    if (matched) return { brand: matched.brand, model: matched.model.name };
  }
  
  return null;
}

function extractFuelType(normalized: string): string | undefined {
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
    if (normalized.includes(key)) return value;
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
  
  const lastDay = new Date(exerciseYear, month + 1, 0).getDate();
  return `${String(lastDay).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}/${exerciseYear}`;
}

const VALID_UFS = new Set([
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
]);

function extractUfFromCrlv(rawText: string, normalized: string): string | undefined {
  const sources = [normalized, normalizeTextPreserveLines(rawText)];

  for (const source of sources) {
    const detranMatch = source.match(/DETRAN[^A-Z0-9\n]{1,3}([A-Z]{2})\b/);
    if (detranMatch && VALID_UFS.has(detranMatch[1])) {
      return detranMatch[1];
    }

    const plateUfMatch = source.match(/\b[A-Z]{3}[0-9][A-Z0-9][0-9]{2}\s*\/\s*([A-Z]{2})\b/);
    if (plateUfMatch && VALID_UFS.has(plateUfMatch[1])) {
      return plateUfMatch[1];
    }

    const localDateMatch = source.match(/\b([A-Z]{2})\s+\d{2}\/\d{2}\/\d{4}\b/);
    if (localDateMatch && VALID_UFS.has(localDateMatch[1])) {
      return localDateMatch[1];
    }

    const labelUfMatch = source.match(/\bUF\s*:?\s*([A-Z]{2})\b/);
    if (labelUfMatch && VALID_UFS.has(labelUfMatch[1])) {
      return labelUfMatch[1];
    }
  }

  return undefined;
}

function extractCrlvData(normalized: string, rawText: string): ParsedCrlvData {
  const plate = extractCurrentPlate(normalized);
  const uf = extractUfFromCrlv(rawText, normalized);
  const exerciseYear = extractExerciseYear(normalized) ?? new Date().getFullYear();
  const yearPair = extractYearPair(normalized);
  const renavam = extractRenavam(normalized);
  const fuelType = extractFuelType(normalized);
  
  let brand: string | undefined;
  let model: string | undefined;
  let rawModel: string | undefined;
  
  const marcaModelo = parseMarcaModelo(rawText);
  if (marcaModelo) {
    rawModel = marcaModelo.model;
    brand = marcaModelo.brand
      ? formatBrandDisplay(normalizeBrandAlias(marcaModelo.brand))
      : undefined;
    model = marcaModelo.model;

    if (!brand && rawModel) {
      const catalogMatch = matchVehicleFromCatalog(undefined, rawModel);
      if (catalogMatch) {
        brand = catalogMatch.brand;
      }
    }
  } else {
    const normalizedLines = normalizeTextPreserveLines(rawText);
    const brandMatch = normalizedLines.match(/MARCA\s*:?\s*([^\n]+?)(?=\s+(?:MODELO|VEICULO|PLACA|ANO|CHASSI|RENAVAM|COMBUSTIVEL|COR|ESPECIE)\b|\n|$)/);
    const modelMatch = normalizedLines.match(/(?:MODELO|VEICULO)\s*:?\s*([^\n]+?)(?=\s+(?:PLACA|ANO|CHASSI|RENAVAM|COMBUSTIVEL|COR|ESPECIE)\b|\n|$)/);
    rawModel = modelMatch?.[1]?.trim();
    brand = brandMatch?.[1]?.trim()
      ? formatBrandDisplay(normalizeBrandAlias(brandMatch[1].trim()))
      : undefined;
    model = rawModel;

    if (!brand && rawModel) {
      const catalogMatch = matchVehicleFromCatalog(undefined, rawModel);
      if (catalogMatch) {
        brand = catalogMatch.brand;
      }
    }
  }
  
  const dueDate = plate ? estimateDueDate(plate, exerciseYear) : undefined;
  
  const parts: string[] = [];
  if (plate) parts.push(`Placa ${plate}`);
  if (uf) parts.push(`UF ${uf}`);
  if (renavam) parts.push(`Renavam ${renavam}`);
  parts.push(`Exercicio ${exerciseYear}`);
  const rawSummary = parts.join(' | ');
  
  return {
    docType: 'CRLV',
    plate,
    uf,
    brand,
    model,
    rawModel,
    year: yearPair.modelYear,
    fabricationYear: yearPair.fabricationYear,
    renavam,
    exerciseYear,
    fuelType,
    dueDate,
    rawSummary
  };
}

function isValidDate(day: number, month: number, year: number): boolean {
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return date.getDate() === day && date.getMonth() === month - 1 && date.getFullYear() === year;
}

function extractMrzValidity(rawText: string): string | undefined {
  const mrzMatch = rawText.match(/\d{6}[0-9X][MF<](\d{6})[0-9X]BRA/);
  if (mrzMatch) {
    const dateStr = mrzMatch[1];
    const year = parseInt(dateStr.slice(0, 2), 10) + 2000;
    const month = parseInt(dateStr.slice(2, 4), 10);
    const day = parseInt(dateStr.slice(4, 6), 10);
    
    if (isValidDate(day, month, year)) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
  }
  return undefined;
}

function extractValidityFromOcrText(ocrText: string): string | undefined {
  const dateRegex = /(\d{2})\/(\d{2})\/(\d{4})/g;
  const dates: Date[] = [];
  let match;
  
  while ((match = dateRegex.exec(ocrText)) !== null) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    
    if (year >= 2020 && year <= 2035 && isValidDate(day, month, year)) {
      const date = new Date(year, month - 1, day);
      if (!isNaN(date.getTime())) {
        dates.push(date);
      }
    }
  }
  
  if (dates.length === 0) return undefined;
  
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  
  const futureDates = dates.filter(d => d >= now);
  const targetDates = futureDates.length > 0 ? futureDates : dates;
  
  targetDates.sort((a, b) => b.getTime() - a.getTime());
  const latest = targetDates[0];
  
  return `${String(latest.getDate()).padStart(2, '0')}/${String(latest.getMonth() + 1).padStart(2, '0')}/${latest.getFullYear()}`;
}

function extractCategoryFromOcrText(ocrText: string): string | undefined {
  const normalized = ocrText
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  
  const validCategories = ['A', 'B', 'C', 'D', 'E', 'AB', 'AC', 'AD', 'AE'];
  
  const catPatterns = [
    /CAT\s*\.?\s*HAB\s*\.?\s*([ABCDE]{1,2})/i,
    /CATEGORIA\s*\.?\s*([ABCDE]{1,2})/i,
    /CAT\s*\.?\s*([ABCDE]{1,2})/i,
    /HAB\s*\.?\s*([ABCDE]{1,2})/i,
  ];
  
  for (const pattern of catPatterns) {
    const match = normalized.match(pattern);
    if (match && validCategories.includes(match[1])) {
      return match[1];
    }
  }
  
  const lines = normalized.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.includes('VALIDADE') || line.includes('VALIDADE')) {
      for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
        const nextLine = lines[j].trim();
        for (const cat of validCategories) {
          if (nextLine === cat || nextLine.startsWith(cat + ' ') || nextLine.endsWith(' ' + cat)) {
            return cat;
          }
        }
      }
    }
  }
  
  for (const cat of validCategories) {
    const regex = new RegExp(`\\b${cat}\\b`);
    if (regex.test(normalized)) {
      return cat;
    }
  }
  
  return undefined;
}

function extractEarFromOcrText(ocrText: string): boolean | null {
  const normalized = ocrText
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  
  const positivePatterns = [
    /\bEAR\b/,
    /EXERCE ATIVIDADE REMUNERADA/,
    /ATIVIDADE REMUNERADA/,
    /REMUNERADA.*ATIVIDADE/,
    /EAR.*SIM/,
    /EAR.*ATIVO/,
  ];
  
  const negativePatterns = [
    /EAR.*NAO/,
    /EAR.*NEGATIVO/,
    /SEM EAR/,
    /NAO EXERCE ATIVIDADE REMUNERADA/,
    /NAO POSSUI EAR/,
  ];
  
  for (const pattern of positivePatterns) {
    if (pattern.test(normalized)) return true;
  }
  
  for (const pattern of negativePatterns) {
    if (pattern.test(normalized)) return false;
  }
  
  return null;
}

function extractCnhData(normalized: string, rawText: string): ParsedCnhData {
  let validUntil = extractMrzValidity(rawText);
  let category: string | undefined;
  let hasEar: boolean | null = null;
  
  const catMatch = normalized.match(/(?:CAT|CATEGORIA|CAT\. HAB\.)\s*:?\s*([ABCDE]{1,2})/);
  if (catMatch) {
    const validCategories = ['A', 'B', 'C', 'D', 'E', 'AB', 'AC', 'AD', 'AE'];
    if (validCategories.includes(catMatch[1])) {
      category = catMatch[1];
    }
  }
  
  hasEar = extractEarFromOcrText(rawText);
  
  const catLabel = category ? `Cat. ${category}` : 'Categoria nao identificada';
  const earLabel = hasEar === true ? 'EAR: Ativo' : hasEar === false ? 'EAR: Inativo' : 'EAR: Desconhecido';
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
    'REGISTRO',
    'SENATRAN',
    'ASSINADOR SERPRO',
    'HABILITACAO'
  ];
  
  const crlvKeywords = [
    'CERTIFICADO DE REGISTRO E LICENCIAMENTO',
    'CRLV',
    'RENAVAM',
    'PLACA',
    'EXERCICIO',
    'CHASSI',
    'MARCA/MODELO'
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
  
  let pdf: any = null;
  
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
    
    pdf = await loadingTask.promise;
    let fullText = '';
    
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      
      let lastY: number | null = null;
      let lineText = '';
      
      if (pageNum === 1) {
        lastPdfTokens = [];
        for (const item of textContent.items) {
          if ('str' in item && item.str && item.str.trim()) {
            lastPdfTokens.push({
              str: item.str,
              x: item.transform[4],
              y: item.transform[5]
            });
          }
        }
      }
      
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
      
      try {
        page.cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
    
    return fullText.trim();
  } catch {
    return '';
  } finally {
    if (pdf) {
      try {
        pdf.destroy();
      } catch {
        // Ignore destroy errors
      }
    }
  }
}

async function extractQrCodeFromPdf(file: File): Promise<string> {
  if (typeof document === 'undefined' || !('BarcodeDetector' in window)) return '';
  
  let pdf: any = null;
  let page: any = null;
  let canvas: HTMLCanvasElement | null = null;
  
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
    
    pdf = await loadingTask.promise;
    page = await pdf.getPage(1);
    
    const viewport = page.getViewport({ scale: 2.0 });
    canvas = document.createElement('canvas');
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
  } finally {
    if (page) {
      try {
        page.cleanup();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (pdf) {
      try {
        pdf.destroy();
      } catch {
        // Ignore destroy errors
      }
    }
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export async function extractTextFromPdfFile(file: File): Promise<string> {
  lastPdfTokens = [];
  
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
