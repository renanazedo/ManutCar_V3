import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeBrandAlias } from './documentParser';

export const BRAZILIAN_UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

export type BrazilianUF = (typeof BRAZILIAN_UFS)[number];

export const DEFAULT_UF: BrazilianUF = 'SP';

export function isValidBrazilianUF(value?: string | null): value is BrazilianUF {
  if (!value) return false;
  return (BRAZILIAN_UFS as readonly string[]).includes(value.toUpperCase());
}

export interface UfIpvaRule {
  aliquotaPadrao: number;
  aliquotaGnv?: number;
  aliquotaEtanol?: number;
  aliquotaEletrico?: number;
  anosIsencao: number | null;
  licenciamentoEstimado: number;
}

export const UF_IPVA_RULES: Record<BrazilianUF, UfIpvaRule> = {
  AC: { aliquotaPadrao: 2, aliquotaEletrico: 0, anosIsencao: 20, licenciamentoEstimado: 200.25 },
  AL: { aliquotaPadrao: 3, aliquotaGnv: 1.5, anosIsencao: 20, licenciamentoEstimado: 36.03 },
  AM: { aliquotaPadrao: 3, anosIsencao: 15, licenciamentoEstimado: 122.88 },
  AP: { aliquotaPadrao: 3, anosIsencao: 15, licenciamentoEstimado: 128.54 },
  BA: { aliquotaPadrao: 2.5, aliquotaEletrico: 0, anosIsencao: 15, licenciamentoEstimado: 173.50 },
  CE: { aliquotaPadrao: 3.5, aliquotaEletrico: 1, anosIsencao: 15, licenciamentoEstimado: 195.00 },
  DF: { aliquotaPadrao: 3.5, aliquotaEletrico: 0, anosIsencao: 15, licenciamentoEstimado: 106.26 },
  ES: { aliquotaPadrao: 2, anosIsencao: 15, licenciamentoEstimado: 180.00 },
  GO: { aliquotaPadrao: 3.75, anosIsencao: 10, licenciamentoEstimado: 251.52 },
  MA: { aliquotaPadrao: 2.5, anosIsencao: 15, licenciamentoEstimado: 157.33 },
  MG: { aliquotaPadrao: 4, anosIsencao: null, licenciamentoEstimado: 35.62 },
  MS: { aliquotaPadrao: 3.5, aliquotaGnv: 0, anosIsencao: 20, licenciamentoEstimado: 235.28 },
  MT: { aliquotaPadrao: 3, anosIsencao: 18, licenciamentoEstimado: 170.00 },
  PA: { aliquotaPadrao: 2.5, anosIsencao: 15, licenciamentoEstimado: 214.51 },
  PB: { aliquotaPadrao: 2.5, anosIsencao: 15, licenciamentoEstimado: 219.15 },
  PE: { aliquotaPadrao: 2.4, aliquotaEletrico: 0, anosIsencao: null, licenciamentoEstimado: 145.00 },
  PI: { aliquotaPadrao: 2.5, anosIsencao: 15, licenciamentoEstimado: 129.60 },
  PR: { aliquotaPadrao: 3.5, aliquotaGnv: 1, aliquotaEletrico: 0, anosIsencao: 20, licenciamentoEstimado: 90.94 },
  RJ: { aliquotaPadrao: 4, aliquotaGnv: 1.5, aliquotaEletrico: 0.5, anosIsencao: 15, licenciamentoEstimado: 281.29 },
  RN: { aliquotaPadrao: 3, anosIsencao: 10, licenciamentoEstimado: 105.00 },
  RO: { aliquotaPadrao: 3, anosIsencao: 15, licenciamentoEstimado: 220.41 },
  RR: { aliquotaPadrao: 3, anosIsencao: 10, licenciamentoEstimado: 172.30 },
  RS: { aliquotaPadrao: 3, aliquotaEletrico: 0, anosIsencao: 20, licenciamentoEstimado: 114.09 },
  SC: { aliquotaPadrao: 2, anosIsencao: 30, licenciamentoEstimado: 149.37 },
  SE: { aliquotaPadrao: 2.5, anosIsencao: 15, licenciamentoEstimado: 207.36 },
  SP: { aliquotaPadrao: 4, aliquotaGnv: 3, aliquotaEtanol: 3, aliquotaEletrico: 4, anosIsencao: 20, licenciamentoEstimado: 174.08 },
  TO: { aliquotaPadrao: 2, anosIsencao: 15, licenciamentoEstimado: 79.63 },
};

export interface VehicleTaxParams {
  plate?: string;
  model?: string;
  brand?: string;
  year?: number;
  fuelType?: string;
  vehicleId?: string;
  fipeOverride?: number;
  uf?: BrazilianUF;
}

export interface VehicleTaxResult {
  fipeEstimada: number;
  ipvaEstimado: number;
  ipvaParcela3x: number;
  licenciamentoEstimado: number;
  aliquotaPercentual: number;
  isentoIpva: boolean;
  motivoIsencao?: 'idade' | 'combustivel' | null;
  uf: BrazilianUF;
  anosIsencaoIpva: number | null;
  finalPlaca: string;
  vencimentoIpvaEstimado: string;
  vencimentoCrlvEstimado: string;
  fipeFonte: 'oficial' | 'estimada';
}

export function extractUfFromTaxText(text?: string | null): BrazilianUF | null {
  if (!text) return null;
  const patterns = [
    /\bUF:\s*([A-Za-z]{2})\b/i,
    /\(([A-Za-z]{2})\)/,
    /\bIPVA\s+([A-Za-z]{2})\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && isValidBrazilianUF(match[1])) {
      return match[1].toUpperCase() as BrazilianUF;
    }
  }
  return null;
}

const STORAGE_PREFIX = '@manutcar:fipe_override:';
const UF_STORAGE_PREFIX = '@manutcar:vehicle_uf:';
const DEFAULT_UF_KEY = '@manutcar:default_uf';

function extractFinalPlaca(plate?: string): string {
  if (!plate) return '0';
  const numbers = plate.match(/\d/g);
  if (!numbers || numbers.length === 0) return '0';
  return numbers[numbers.length - 1];
}

function getVencimentoIpva(finalPlaca: string): string {
  const calendar: Record<string, string> = {
    '0': '21/01',
    '1': '22/01',
    '2': '23/01',
    '3': '24/01',
    '4': '27/01',
    '5': '28/01',
    '6': '29/01',
    '7': '30/01',
    '8': '31/01',
    '9': '03/02',
  };
  return calendar[finalPlaca] ?? '21/01';
}

function getVencimentoCrlv(finalPlaca: string): string {
  if (['0', '1', '2'].includes(finalPlaca)) return '31/05';
  if (['3', '4', '5'].includes(finalPlaca)) return '30/06';
  return '31/07';
}

function getAliquotaByUfAndFuel(rule: UfIpvaRule, fuelType?: string): number {
  if (!fuelType) return rule.aliquotaPadrao;
  const fuel = fuelType
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (fuel.includes('gnv') || fuel.includes('gas natural') || fuel === 'gas') {
    return rule.aliquotaGnv ?? rule.aliquotaPadrao;
  }
  if (fuel.includes('eletric')) {
    return rule.aliquotaEletrico ?? rule.aliquotaPadrao;
  }
  if ((fuel.includes('etanol') || fuel.includes('alcool')) && !fuel.includes('flex')) {
    return rule.aliquotaEtanol ?? rule.aliquotaPadrao;
  }
  return rule.aliquotaPadrao;
}

function roundToNearestHundred(value: number): number {
  return Math.round(value / 100) * 100;
}

function applyDepreciation(baseValue: number, vehicleAge: number): number {
  const depreciationRate = 0.065;
  let value = baseValue;
  for (let i = 0; i < vehicleAge; i++) {
    value *= (1 - depreciationRate);
  }
  return Math.max(value, 14000);
}

function getBaseFipeByModel(model?: string, brand?: string): { base: number; isTurbo: boolean } {
  const text = `${brand ?? ''} ${model ?? ''}`.toLowerCase();

  const entryModels = [
    'mobi', 'kwid', 'uno', 'celta', 'clio', 'gol 1.0', 'gol g3', 'gol g4',
    'palio', 'ka 1.0', 'march', 'up!', 'up', 'fox 1.0', 'corsa', 'prisma'
  ];
  if (entryModels.some(m => text.includes(m))) return { base: 68000, isTurbo: false };

  const compactTurboModels = [
    'up tsi', 'up! tsi', 'hb20', 'onix', 'argo', 'sandero', 'logan',
    'fox', 'etios', 'fiesta', 'c3', '208', 'polo', 'virtus', 'cronos',
    'yaris', 'city', 'fit', 'versa', 'kicks', 'renegade', 'tracker',
    't-cross', 'nivus', 'creta', 'hr-v', 'duster', 'stepway'
  ];
  if (compactTurboModels.some(m => text.includes(m))) {
    const isTurbo = text.includes('tsi') || text.includes('turbo') || 
                    text.includes('1.6') || text.includes('automatico') || 
                    text.includes('automático');
    return { base: 84000, isTurbo };
  }

  const sedanCompactModels = [
    'onix plus', 'hb20s', 'cronos', 'virtus', 'polo', 'voyage', 'siena',
    'cobalt', 'versa', 'yaris sedan', 'city sedan', 'fit sedan'
  ];
  if (sedanCompactModels.some(m => text.includes(m))) return { base: 96000, isTurbo: false };

  const suvCompactModels = [
    'corolla', 'civic', 'cruze', 'sentra', 'elantra', 'duster', 'stepway', 'kicks',
    'renegade', 'tracker', 'creta', 'hr-v', 't-cross', 'nivus', 'compass',
    'corolla cross', 'corolla xei', 'corolla altis', 'civic touring', 'civic exl'
  ];
  if (suvCompactModels.some(m => text.includes(m))) return { base: 132000, isTurbo: false };

  const pickupSuvMediumModels = [
    'hilux', 'sw4', 'compass', 'toro', 'strada', 'saveiro', 's10', 'ranger',
    'frontier', 'amarok', 'l200', 'd-max', 'trailblazer', 'everest'
  ];
  if (pickupSuvMediumModels.some(m => text.includes(m))) return { base: 155000, isTurbo: false };

  return { base: 82000, isTurbo: false };
}

function calculateFipeEstimada(model?: string, brand?: string, year?: number): number {
  const currentYear = new Date().getFullYear();
  const validYear = year && year >= 1990 && year <= currentYear + 1 ? year : 2018;
  const vehicleAge = currentYear - validYear;

  const { base, isTurbo } = getBaseFipeByModel(model, brand);
  let value = applyDepreciation(base, vehicleAge);

  if (isTurbo) {
    value *= 1.12;
  }

  return roundToNearestHundred(value);
}

export function calcularImpostosVeiculo(params: VehicleTaxParams): VehicleTaxResult {
  const { plate, model, brand, year, fuelType, fipeOverride } = params;
  const uf: BrazilianUF = isValidBrazilianUF(params.uf) ? (params.uf.toUpperCase() as BrazilianUF) : DEFAULT_UF;
  const rule = UF_IPVA_RULES[uf];

  const finalPlaca = extractFinalPlaca(plate);
  const vencimentoIpvaEstimado = getVencimentoIpva(finalPlaca);
  const vencimentoCrlvEstimado = getVencimentoCrlv(finalPlaca);

  const currentYear = new Date().getFullYear();
  const validYear = year && year >= 1990 && year <= currentYear + 1 ? year : 2018;
  const idadeVeiculo = currentYear - validYear;

  let fipeEstimada: number;
  let fipeFonte: 'oficial' | 'estimada';

  if (typeof fipeOverride === 'number' && fipeOverride > 0) {
    fipeEstimada = fipeOverride;
    fipeFonte = 'oficial';
  } else {
    fipeEstimada = calculateFipeEstimada(model, brand, year);
    fipeFonte = 'estimada';
  }

  let isentoIpva = false;
  let motivoIsencao: 'idade' | 'combustivel' | null = null;
  let aliquotaPercentual = 0;
  let ipvaEstimado = 0;
  let ipvaParcela3x = 0;

  if (rule.anosIsencao !== null && idadeVeiculo >= rule.anosIsencao) {
    isentoIpva = true;
    motivoIsencao = 'idade';
  } else {
    aliquotaPercentual = getAliquotaByUfAndFuel(rule, fuelType);
    if (aliquotaPercentual <= 0) {
      isentoIpva = true;
      motivoIsencao = 'combustivel';
      aliquotaPercentual = 0;
    } else {
      ipvaEstimado = Math.round((fipeEstimada * (aliquotaPercentual / 100)) * 100) / 100;
      ipvaParcela3x = Math.round((ipvaEstimado / 3) * 100) / 100;
    }
  }

  return {
    fipeEstimada,
    ipvaEstimado,
    ipvaParcela3x,
    licenciamentoEstimado: rule.licenciamentoEstimado,
    aliquotaPercentual,
    isentoIpva,
    motivoIsencao,
    uf,
    anosIsencaoIpva: rule.anosIsencao,
    finalPlaca,
    vencimentoIpvaEstimado,
    vencimentoCrlvEstimado,
    fipeFonte,
  };
}

export async function getSavedVehicleUf(vehicleId: string): Promise<BrazilianUF | null> {
  try {
    const value = await AsyncStorage.getItem(`${UF_STORAGE_PREFIX}${vehicleId}`);
    return isValidBrazilianUF(value) ? (value.toUpperCase() as BrazilianUF) : null;
  } catch {
    return null;
  }
}

export async function saveVehicleUf(vehicleId: string, uf: BrazilianUF): Promise<void> {
  try {
    await AsyncStorage.setItem(`${UF_STORAGE_PREFIX}${vehicleId}`, uf);
  } catch {
    // Silenciosamente ignora erros de storage
  }
}

export async function getSavedVehicleUfs(vehicleIds: string[]): Promise<Record<string, BrazilianUF>> {
  const result: Record<string, BrazilianUF> = {};
  if (vehicleIds.length === 0) return result;
  try {
    const pairs = await AsyncStorage.multiGet(vehicleIds.map((id) => `${UF_STORAGE_PREFIX}${id}`));
    for (let i = 0; i < pairs.length; i++) {
      const value = pairs[i][1];
      if (isValidBrazilianUF(value)) {
        result[vehicleIds[i]] = value.toUpperCase() as BrazilianUF;
      }
    }
  } catch {
    // Silenciosamente ignora erros de storage
  }
  return result;
}

export async function getDefaultUserUf(): Promise<BrazilianUF> {
  try {
    const value = await AsyncStorage.getItem(DEFAULT_UF_KEY);
    return isValidBrazilianUF(value) ? (value.toUpperCase() as BrazilianUF) : DEFAULT_UF;
  } catch {
    return DEFAULT_UF;
  }
}

export async function saveDefaultUserUf(uf: BrazilianUF): Promise<void> {
  try {
    await AsyncStorage.setItem(DEFAULT_UF_KEY, uf);
  } catch {
    // Silenciosamente ignora erros de storage
  }
}

export async function getSavedFipe(vehicleId: string): Promise<number | null> {
  try {
    const value = await AsyncStorage.getItem(`${STORAGE_PREFIX}${vehicleId}`);
    if (value === null) return null;
    const parsed = Number(value);
    return isNaN(parsed) ? null : parsed;
  } catch {
    return null;
  }
}

export async function saveFipeOverride(vehicleId: string, valor: number | null): Promise<void> {
  try {
    if (valor === null) {
      await AsyncStorage.removeItem(`${STORAGE_PREFIX}${vehicleId}`);
    } else {
      await AsyncStorage.setItem(`${STORAGE_PREFIX}${vehicleId}`, String(valor));
    }
  } catch {
    // Silenciosamente ignora erros de storage
  }
}

const BRASIL_API_BASE = 'https://brasilapi.com.br/api/fipe';

export interface FipeLookupResult {
  valor: number;
  marca: string;
  modelo: string;
  anoModelo: number;
  combustivel: string;
  codigoFipe: string;
  aproximado: boolean;
}

interface FipeMarcaItem {
  nome: string;
  valor: string;
}

interface FipeVeiculoItem {
  modelo?: string;
  nome?: string;
  valor: string;
}

interface FipeAnoItem {
  nome: string;
  valor: string;
}

interface FipeDetalheResponse {
  valor?: string;
  Valor?: string;
  marca?: string;
  modelo?: string;
  anoModelo?: number;
  combustivel?: string;
  codigoFipe?: string;
}

const FIPE_BRAND_CANONICAL_HINTS: Record<string, string> = {
  VOLKSWAGEN: 'vw volkswagen',
  CHEVROLET: 'gm chevrolet',
  KIA: 'kia motors',
  'MERCEDES-BENZ': 'mercedes benz',
  'CAOA CHERY': 'caoa chery',
  CITROEN: 'citroen',
  'LAND ROVER': 'land rover',
  MITSUBISHI: 'mitsubishi',
};

const CRLV_MODEL_ABBREVIATIONS: Record<string, string> = {
  mt: 'mec',
  mec: 'mec',
  at: 'aut',
  aut: 'aut',
  cvt: 'aut',
  cl: 'comfortline',
  comf: 'comfort',
  tl: 'trendline',
  hl: 'highline',
  exp: 'expression',
  auth: 'authentique',
  dyn: 'dynamique',
  sed: 'sedan',
  sd: 'sedan',
  hat: 'hatch',
  ht: 'hatch',
  tb: 'turbo',
  end: 'endurance',
  freed: 'freedom',
  volc: 'volcano',
  lt2: 'lt',
  prem: 'premier',
};

const FIPE_MODEL_NOISE_WORDS = new Set([
  'flex', 'flexpower', 'total', 'totalflex', '12v', '8v', '16v', '6v', '2p', '3p', '4p', '5p', 'de', 'e', 't',
]);

const COMPACT_ENGINE_CODES: Record<string, string> = {
  '10': '1.0',
  '13': '1.3',
  '14': '1.4',
  '15': '1.5',
  '16': '1.6',
  '18': '1.8',
  '20': '2.0',
  '24': '2.4',
};

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeFipeModel(text: string): string[] {
  const prepared = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Expand compact CRLV codes like 10MT, 1.0T, 10AT, 10M, 16AT before dot handling
    .replace(/\b(\d)\.?(\d)(mt|at|m|t)\b/g, (_, a, b, suffix) => {
      const expandedSuffix = suffix === 't' ? 'turbo' : suffix === 'm' ? 'mec' : suffix;
      return `${a}DOT${b} ${expandedSuffix}`;
    })
    // Preserve decimal engine displacements (1.0, 1.4, 1.6, 2.0)
    .replace(/(\d)\.(\d)/g, '$1DOT$2')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/(\d)dot(\d)/g, '$1.$2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!prepared) return [];

  const rawTokens = prepared.split(' ').filter(Boolean);
  const tokens: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    let token = rawTokens[i];
    if (i > 0 && COMPACT_ENGINE_CODES[token]) {
      token = COMPACT_ENGINE_CODES[token];
    }
    token = CRLV_MODEL_ABBREVIATIONS[token] || token;
    if (FIPE_MODEL_NOISE_WORDS.has(token)) continue;
    tokens.push(token);
  }

  return tokens;
}

function resolveCombinedBrandForFipe(brand: string, model: string): string {
  const norm = normalizeText(brand);
  if (norm === 'mitsubishi kia') {
    const normModel = normalizeText(model);
    if (/(sportage|cerato|seltos|sorento|picanto|soul|stonic|niro)/.test(normModel)) {
      return 'KIA';
    }
    return 'MITSUBISHI';
  }
  return brand;
}

function findBestBrandMatch(marcas: FipeMarcaItem[], brand: string, model: string): FipeMarcaItem | null {
  const resolvedBrand = resolveCombinedBrandForFipe(brand, model);
  const canonicalUpper = normalizeBrandAlias(resolvedBrand);
  const targetHint = FIPE_BRAND_CANONICAL_HINTS[canonicalUpper] || normalizeText(canonicalUpper);
  const targetTokens = normalizeText(targetHint).split(' ').filter(Boolean);
  const canonicalTokens = normalizeText(canonicalUpper).split(' ').filter(Boolean);

  let best: FipeMarcaItem | null = null;
  let bestScore = 0;

  for (const marca of marcas) {
    const itemNorm = normalizeText(marca.nome);
    if (itemNorm === targetHint || itemNorm === normalizeText(canonicalUpper)) {
      return marca;
    }

    const itemTokens = itemNorm.split(' ').filter(Boolean);
    const matchedTarget = targetTokens.filter(t => itemTokens.includes(t)).length;
    const matchedCanonical = canonicalTokens.filter(t => itemTokens.includes(t)).length;

    const allCanonicalMatched = canonicalTokens.length > 0 && matchedCanonical === canonicalTokens.length;
    const allTargetMatched = targetTokens.length > 0 && matchedTarget === targetTokens.length;

    let score = Math.max(
      matchedTarget / Math.max(targetTokens.length, itemTokens.length),
      matchedCanonical / Math.max(canonicalTokens.length, itemTokens.length)
    );

    if (allTargetMatched) score = Math.max(score, 0.92);
    else if (allCanonicalMatched) score = Math.max(score, 0.85);

    // Slight preference for exact token-length match (e.g., "Caoa Chery" over "Caoa Chery/Chery")
    if (score > 0 && itemTokens.length === targetTokens.length) {
      score += 0.03;
    }

    if (score > bestScore && score >= 0.6) {
      bestScore = score;
      best = marca;
    }
  }

  return best;
}

interface RankedModelCandidate {
  item: FipeVeiculoItem;
  label: string;
  score: number;
  isExact: boolean;
}

function scoreModelAgainstTarget(candidateTokens: string[], targetTokens: string[]): number {
  if (candidateTokens.length === 0 || targetTokens.length === 0) return 0;

  const primaryTarget = targetTokens[0];
  const primaryMatch = candidateTokens.some(ct =>
    ct === primaryTarget || (primaryTarget.length >= 3 && ct.startsWith(primaryTarget))
  );
  if (!primaryMatch) return 0;

  let matchedCount = 0;
  let weightedMatched = 0;
  let totalWeight = 0;

  for (let i = 0; i < targetTokens.length; i++) {
    const tw = targetTokens[i];
    const weight = i === 0 ? 2.0 : /^\d+\.\d+$/.test(tw) ? 1.4 : 1.0;
    totalWeight += weight;

    const isMatched = candidateTokens.some(ct => {
      if (ct === tw) return true;
      if (tw.length >= 3 && ct.startsWith(tw)) return true;
      if (ct.length >= 3 && tw.startsWith(ct)) return true;
      return false;
    });

    if (isMatched) {
      matchedCount++;
      weightedMatched += weight;
    }
  }

  if (matchedCount === 0) return 0;

  const recall = weightedMatched / totalWeight;
  // Penalize slightly if candidate has extra differentiating trim tokens (e.g. "Plus", "Sedan")
  const extraTokens = Math.max(0, candidateTokens.length - matchedCount);
  const precisionPenalty = extraTokens * 0.03;

  return Math.max(0, recall - precisionPenalty);
}

function rankFipeModelCandidates(
  veiculos: FipeVeiculoItem[],
  model: string,
  rawModelHint?: string
): RankedModelCandidate[] {
  const targets = [rawModelHint, model]
    .map(t => (t || '').trim())
    .filter((t, idx, arr) => Boolean(t) && arr.indexOf(t) === idx);

  const ranked: RankedModelCandidate[] = [];

  for (const item of veiculos) {
    const label = (item.modelo || item.nome || '').trim();
    if (!label) continue;

    const normLabel = normalizeText(label);
    const candidateTokens = tokenizeFipeModel(label);
    let bestScore = 0;
    let isExact = false;

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (normLabel === normalizeText(target)) {
        bestScore = 1.0;
        isExact = true;
        break;
      }

      const targetTokens = tokenizeFipeModel(target);
      const score = scoreModelAgainstTarget(candidateTokens, targetTokens);
      // Slight priority to rawModelHint when it carries CRLV trim tokens
      const adjustedScore = i === 0 && targets.length > 1 ? score + 0.01 : score;
      if (adjustedScore > bestScore) {
        bestScore = adjustedScore;
      }
    }

    if (bestScore >= 0.45) {
      ranked.push({ item, label, score: bestScore, isExact });
    }
  }

  return ranked.sort((a, b) => b.score - a.score);
}

function pickBestYearEntry(anos: FipeAnoItem[], targetYear: number, fuelType?: string): FipeAnoItem | null {
  const matchingYear = anos.filter(a => a.valor.startsWith(`${targetYear}-`));
  if (matchingYear.length === 0) return null;
  if (matchingYear.length === 1) return matchingYear[0];

  const normFuel = normalizeText(fuelType || '');
  const preferredSuffixes: string[] = [];

  if (normFuel.includes('diesel')) {
    preferredSuffixes.push('-3');
  } else if (normFuel.includes('etanol') || normFuel.includes('alcool')) {
    preferredSuffixes.push('-2', '-5', '-1');
  } else if (normFuel.includes('gasolina')) {
    preferredSuffixes.push('-1', '-5');
  } else {
    // Flex / GNV / Eletrico fallback: Flex (-5) or Gasolina (-1)
    preferredSuffixes.push('-5', '-1');
  }

  for (const suffix of preferredSuffixes) {
    const found = matchingYear.find(a => a.valor.endsWith(suffix));
    if (found) return found;
  }

  return matchingYear[0];
}

function parseBrlCurrency(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
  const parsed = parseFloat(cleaned);
  return !isNaN(parsed) && parsed > 0 ? parsed : null;
}

export async function buscarFipeDetalhadaBrasilApi(
  brand: string,
  model: string,
  year: number,
  fuelType?: string,
  rawModelHint?: string
): Promise<FipeLookupResult | null> {
  try {
    if (!brand?.trim() || (!model?.trim() && !rawModelHint?.trim())) return null;

    const marcasResponse = await fetchWithTimeout(`${BRASIL_API_BASE}/marcas/v1/carros`);
    if (!marcasResponse.ok) return null;
    const marcas = (await marcasResponse.json()) as FipeMarcaItem[];

    const marcaMatch = findBestBrandMatch(marcas, brand, rawModelHint || model);
    if (!marcaMatch) return null;

    const veiculosResponse = await fetchWithTimeout(
      `${BRASIL_API_BASE}/veiculos/v1/carros/${marcaMatch.valor}`
    );
    if (!veiculosResponse.ok) return null;
    const veiculos = (await veiculosResponse.json()) as FipeVeiculoItem[];

    const candidates = rankFipeModelCandidates(veiculos, model, rawModelHint);
    if (candidates.length === 0) return null;

    const currentYear = new Date().getFullYear();
    const targetYear = year && year >= 1990 && year <= currentYear + 1 ? year : currentYear;

    // Search up to 10 ranked candidates in batches of 5 so models with many trims
    // (e.g., Elantra GLS 1.8 2013 among 11 variants) resolve without stopping too early.
    const maxCandidates = candidates.slice(0, 10);
    const batchSize = 5;
    const normFuel = normalizeText(fuelType || '');

    for (let offset = 0; offset < maxCandidates.length; offset += batchSize) {
      const batch = maxCandidates.slice(offset, offset + batchSize);
      const batchYears = await Promise.all(
        batch.map(async (candidate) => {
          try {
            const anosResponse = await fetchWithTimeout(
              `${BRASIL_API_BASE}/anos/v1/carros/${marcaMatch.valor}/${candidate.item.valor}`
            );
            if (!anosResponse.ok) return null;
            const anos = (await anosResponse.json()) as FipeAnoItem[];
            const anoMatch = pickBestYearEntry(anos, targetYear, fuelType);
            if (!anoMatch) return null;
            return { candidate, anoMatch };
          } catch {
            return null;
          }
        })
      );

      const validMatches = batchYears.filter(
        (m): m is { candidate: RankedModelCandidate; anoMatch: FipeAnoItem } => m !== null
      );
      if (validMatches.length === 0) continue;

      const fuelPreferred = normFuel
        ? validMatches.find(m => normalizeText(m.anoMatch.nome).includes(normFuel))
        : undefined;
      const chosen = fuelPreferred || validMatches[0];

      const detalheResponse = await fetchWithTimeout(
        `${BRASIL_API_BASE}/detalhes/v1/carros/${marcaMatch.valor}/${chosen.candidate.item.valor}/${chosen.anoMatch.valor}`
      );
      if (!detalheResponse.ok) continue;

      const detalhe = (await detalheResponse.json()) as FipeDetalheResponse;
      const valor = parseBrlCurrency(detalhe.valor || detalhe.Valor);
      if (!valor) continue;

      return {
        valor,
        marca: detalhe.marca || marcaMatch.nome,
        modelo: detalhe.modelo || chosen.candidate.label,
        anoModelo: detalhe.anoModelo || targetYear,
        combustivel: detalhe.combustivel || '',
        codigoFipe: detalhe.codigoFipe || '',
        aproximado: !chosen.candidate.isExact,
      };
    }

    return null;
  } catch {
    return null;
  }
}

export async function buscarFipeBrasilApi(
  brand: string,
  model: string,
  year: number,
  fuelType?: string,
  rawModelHint?: string
): Promise<number | null> {
  const result = await buscarFipeDetalhadaBrasilApi(brand, model, year, fuelType, rawModelHint);
  return result?.valor ?? null;
}
