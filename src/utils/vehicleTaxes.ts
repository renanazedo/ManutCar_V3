import AsyncStorage from '@react-native-async-storage/async-storage';
import { database } from '@/database';
import Vehicle from '@/database/models/Vehicle';

export type FipeSource = 'api' | 'manual' | 'estimated';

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
  return numbers?.length ? numbers[numbers.length - 1] : '0';
}

function getVencimentoIpva(finalPlaca: string): string {
  const calendar: Record<string, string> = {
    '0': '21/01', '1': '22/01', '2': '23/01', '3': '24/01', '4': '27/01',
    '5': '28/01', '6': '29/01', '7': '30/01', '8': '31/01', '9': '03/02',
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
  let value = baseValue;
  for (let i = 0; i < vehicleAge; i++) value *= 0.935;
  return Math.max(value, 14000);
}

function getBaseFipeByModel(model?: string, brand?: string): { base: number; isTurbo: boolean } {
  const text = `${brand ?? ''} ${model ?? ''}`.toLowerCase();
  const entryModels = ['mobi', 'kwid', 'uno', 'celta', 'clio', 'gol 1.0', 'gol g3', 'gol g4', 'palio', 'ka 1.0', 'march', 'up!', 'up', 'fox 1.0', 'corsa', 'prisma'];
  if (entryModels.some(m => text.includes(m))) return { base: 68000, isTurbo: false };

  const compactTurboModels = ['up tsi', 'up! tsi', 'hb20', 'onix', 'argo', 'sandero', 'logan', 'fox', 'etios', 'fiesta', 'c3', '208', 'polo', 'virtus', 'cronos', 'yaris', 'city', 'fit', 'versa', 'kicks', 'renegade', 'tracker', 't-cross', 'nivus', 'creta', 'hr-v', 'duster', 'stepway'];
  if (compactTurboModels.some(m => text.includes(m))) {
    const isTurbo = text.includes('tsi') || text.includes('turbo') || text.includes('1.6') || text.includes('automatico') || text.includes('automático');
    return { base: 84000, isTurbo };
  }

  if (['onix plus', 'hb20s', 'cronos', 'virtus', 'polo', 'voyage', 'siena', 'cobalt', 'versa', 'yaris sedan', 'city sedan', 'fit sedan'].some(m => text.includes(m))) return { base: 96000, isTurbo: false };
  if (['corolla', 'civic', 'cruze', 'sentra', 'duster', 'stepway', 'kicks', 'renegade', 'tracker', 'creta', 'hr-v', 't-cross', 'nivus', 'compass', 'corolla cross', 'corolla xei', 'corolla altis', 'civic touring', 'civic exl'].some(m => text.includes(m))) return { base: 132000, isTurbo: false };
  if (['hilux', 'sw4', 'compass', 'toro', 'strada', 'saveiro', 's10', 'ranger', 'frontier', 'amarok', 'l200', 'd-max', 'trailblazer', 'everest'].some(m => text.includes(m))) return { base: 155000, isTurbo: false };
  return { base: 82000, isTurbo: false };
}

function calculateFipeEstimada(model?: string, brand?: string, year?: number): number {
  const currentYear = new Date().getFullYear();
  const validYear = year && year >= 1990 && year <= currentYear + 1 ? year : 2018;
  const { base, isTurbo } = getBaseFipeByModel(model, brand);
  let value = applyDepreciation(base, currentYear - validYear);
  if (isTurbo) value *= 1.12;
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

  const fipeEstimada = typeof fipeOverride === 'number' && fipeOverride > 0
    ? fipeOverride
    : calculateFipeEstimada(model, brand, year);

  if (idadeVeiculo >= 15) {
    return { fipeEstimada, ipvaEstimado: 0, ipvaParcela3x: 0, aliquotaPercentual: 0, isentoIpva: true, finalPlaca, vencimentoIpvaEstimado, vencimentoCrlvEstimado, fipeFonte: fipeOverride ? 'oficial' : 'estimada' };
  }

  const aliquotaPercentual = getAliquotaByFuelType(fuelType);
  const ipvaEstimado = Math.round(fipeEstimada * aliquotaPercentual) / 100;
  ipvaEstimado = Math.round(ipvaEstimado * 100) / 100;
  const ipvaParcela3x = Math.round((ipvaEstimado / 3) * 100) / 100;
  return { fipeEstimada, ipvaEstimado, ipvaParcela3x, aliquotaPercentual, isentoIpva: false, finalPlaca, vencimentoIpvaEstimado, vencimentoCrlvEstimado, fipeFonte: fipeOverride ? 'oficial' : 'estimada' };
}

async function findVehicle(vehicleId: string): Promise<Vehicle | null> {
  try {
    return await database.get<Vehicle>('vehicles').find(vehicleId);
  } catch {
    return null;
  }
}

export async function getSavedFipe(vehicleId: string): Promise<number | null> {
  const vehicle = await findVehicle(vehicleId);
  if (vehicle?.fipeValue && vehicle.fipeValue > 0) return vehicle.fipeValue;

  const legacy = await AsyncStorage.getItem(`${STORAGE_PREFIX}${vehicleId}`);
  if (legacy === null) return null;
  const parsed = Number(legacy);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  if (vehicle) {
    await database.write(async () => {
      await vehicle.update(v => {
        v.fipeValue = parsed;
        v.fipeUpdatedAt = new Date();
        v.fipeSource = 'manual';
      });
    });
  }
  return parsed;
}

export async function saveFipeOverride(vehicleId: string, valor: number | null, source: FipeSource = 'manual'): Promise<void> {
  const vehicle = await findVehicle(vehicleId);

  await database.write(async () => {
    if (vehicle) {
      await vehicle.update(v => {
        v.fipeValue = valor ?? undefined;
        v.fipeUpdatedAt = valor ? new Date() : undefined;
        v.fipeSource = valor ? source : 'estimated';
      });
    }
  });

  if (valor === null) await AsyncStorage.removeItem(`${STORAGE_PREFIX}${vehicleId}`);
  else await AsyncStorage.setItem(`${STORAGE_PREFIX}${vehicleId}`, String(valor));
}

export async function saveFipeApiOverride(vehicleId: string, valor: number): Promise<void> {
  await saveFipeOverride(vehicleId, valor, 'api');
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
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function findBestMatch<T extends { nome: string; valor: string }>(items: T[], target: string): T | null {
  const normalizedTarget = normalizeText(target);
  let bestMatch: T | null = null;
  let bestScore = 0;
  for (const item of items) {
    const normalizedItem = normalizeText(item.nome);
    if (normalizedItem === normalizedTarget) return item;
    const targetWords = normalizedTarget.split(' ');
    const itemWords = normalizedItem.split(' ');
    let matches = 0;
    for (const word of targetWords) if (itemWords.some(other => other.includes(word) || word.includes(other))) matches++;
    const score = matches / Math.max(targetWords.length, itemWords.length);
    if (score > bestScore && score > 0.5) { bestScore = score; bestMatch = item; }
  }
  return bestMatch;
}

export async function buscarFipeBrasilApi(brand: string, model: string, year: number): Promise<number | null> {
  try {
    const marcasResponse = await fetchWithTimeout(`${BRASIL_API_BASE}/marcas/v1`);
    if (!marcasResponse.ok) return null;
    const marcas = await marcasResponse.json();
    const marcaMatch = findBestMatch(marcas, brand);
    if (!marcaMatch) return null;

    const veiculosResponse = await fetchWithTimeout(`${BRASIL_API_BASE}/veiculos/v1/${marcaMatch.valor}`);
    if (!veiculosResponse.ok) return null;
    const veiculos = await veiculosResponse.json();
    const modeloMatch = findBestMatch(veiculos, model);
    if (!modeloMatch) return null;

    const currentYear = new Date().getFullYear();
    const targetYear = year && year >= 1990 && year <= currentYear + 1 ? year : currentYear;
    const precoResponse = await fetchWithTimeout(`${BRASIL_API_BASE}/preco/v1/${modeloMatch.valor}/${targetYear}-1`);
    if (!precoResponse.ok) return null;

    const precoData = await precoResponse.json();
    const valorStr = precoData.Valor?.replace('R$', '').replace('.', '').replace(',', '.').trim();
    const valor = Number.parseFloat(valorStr);
    return Number.isFinite(valor) && valor > 0 ? valor : null;
  } catch {
    return null;
  }
}
