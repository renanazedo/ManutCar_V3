import AsyncStorage from '@react-native-async-storage/async-storage';

export interface VehicleTaxParams {
  plate?: string;
  model?: string;
  brand?: string;
  year?: number;
  fuelType?: string;
  vehicleId?: string;
  fipeOverride?: number;
}

export interface VehicleTaxResult {
  fipeEstimada: number;
  ipvaEstimado: number;
  ipvaParcela3x: number;
  aliquotaPercentual: number;
  isentoIpva: boolean;
  finalPlaca: string;
  vencimentoIpvaEstimado: string;
  vencimentoCrlvEstimado: string;
  fipeFonte: 'oficial' | 'estimada';
}

const STORAGE_PREFIX = '@manutcar:fipe_override:';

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

function getAliquotaByFuelType(fuelType?: string): number {
  if (!fuelType) return 4;
  const fuel = fuelType.toLowerCase();
  if (fuel.includes('gnv') || fuel.includes('gas')) return 1.5;
  if (fuel.includes('eletric')) return 0.5;
  return 4;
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
    'corolla', 'civic', 'cruze', 'sentra', 'duster', 'stepway', 'kicks',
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
  let aliquotaPercentual = 0;
  let ipvaEstimado = 0;
  let ipvaParcela3x = 0;

  if (idadeVeiculo >= 15) {
    isentoIpva = true;
    aliquotaPercentual = 0;
    ipvaEstimado = 0;
    ipvaParcela3x = 0;
  } else {
    aliquotaPercentual = getAliquotaByFuelType(fuelType);
    ipvaEstimado = Math.round((fipeEstimada * (aliquotaPercentual / 100)) * 100) / 100;
    ipvaParcela3x = Math.round((ipvaEstimado / 3) * 100) / 100;
  }

  return {
    fipeEstimada,
    ipvaEstimado,
    ipvaParcela3x,
    aliquotaPercentual,
    isentoIpva,
    finalPlaca,
    vencimentoIpvaEstimado,
    vencimentoCrlvEstimado,
    fipeFonte,
  };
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

async function fetchWithTimeout(url: string, timeoutMs = 5000): Promise<Response> {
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

function findBestMatch<T extends { nome: string; valor: string }>(
  items: T[],
  target: string,
  key: 'nome' | 'valor' = 'nome'
): T | null {
  const normalizedTarget = normalizeText(target);
  let bestMatch: T | null = null;
  let bestScore = 0;

  for (const item of items) {
    const normalizedItem = normalizeText(item[key]);
    if (normalizedItem === normalizedTarget) return item;

    const targetWords = normalizedTarget.split(' ');
    const itemWords = normalizedItem.split(' ');
    let matches = 0;
    for (const tw of targetWords) {
      if (itemWords.some(iw => iw.includes(tw) || tw.includes(iw))) matches++;
    }
    const score = matches / Math.max(targetWords.length, itemWords.length);
    if (score > bestScore && score > 0.5) {
      bestScore = score;
      bestMatch = item;
    }
  }
  return bestMatch;
}

export async function buscarFipeBrasilApi(
  brand: string,
  model: string,
  year: number
): Promise<number | null> {
  try {
    const marcasResponse = await fetchWithTimeout(`${BRASIL_API_BASE}/marcas/v1`);
    if (!marcasResponse.ok) return null;
    const marcas = await marcasResponse.json();

    const marcaMatch = findBestMatch(marcas, brand);
    if (!marcaMatch) return null;

    const veiculosResponse = await fetchWithTimeout(
      `${BRASIL_API_BASE}/veiculos/v1/${marcaMatch.valor}`
    );
    if (!veiculosResponse.ok) return null;
    const veiculos = await veiculosResponse.json();

    const modeloMatch = findBestMatch(veiculos, model);
    if (!modeloMatch) return null;

    const currentYear = new Date().getFullYear();
    const targetYear = year && year >= 1990 && year <= currentYear + 1 ? year : currentYear;
    const yearStr = `${targetYear}-1`;

    const precoResponse = await fetchWithTimeout(
      `${BRASIL_API_BASE}/preco/v1/${modeloMatch.valor}/${yearStr}`
    );
    if (!precoResponse.ok) return null;
    const precoData = await precoResponse.json();

    const valorStr = precoData.Valor?.replace('R$', '').replace('.', '').replace(',', '.').trim();
    const valor = parseFloat(valorStr);
    return isNaN(valor) ? null : valor;
  } catch {
    return null;
  }
}
