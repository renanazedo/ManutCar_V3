export interface VehicleTaxParams {
  plate?: string;
  model?: string;
  brand?: string;
  year?: number;
  fuelType?: string;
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
}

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

function getBaseFipeByYear(year: number): number {
  const currentYear = new Date().getFullYear();
  const validYear = year && year >= 1990 && year <= currentYear + 1 ? year : 2018;

  if (validYear >= 2024) return 82000;
  if (validYear >= 2021) return 64000;
  if (validYear >= 2018) return 48000;
  if (validYear >= 2015) return 37000;
  if (validYear >= 2012) return 28000;
  return 20000;
}

function getModelMultiplier(model?: string, brand?: string): number {
  const text = `${brand ?? ''} ${model ?? ''}`.toLowerCase();

  const highEndModels = [
    'corolla', 'civic', 'compass', 'hr-v', 'creta', 't-cross',
    'nivus', 'tracker', 'hilux', 'sw4'
  ];
  if (highEndModels.some(m => text.includes(m))) return 1.45;

  const midModels = [
    'stepway', 'duster', 'hb20', 'onix', 'polo', 'virtus',
    'argo', 'cronos', 'kicks', 'renegade', 'city', 'fit', 'yaris'
  ];
  if (midModels.some(m => text.includes(m))) return 1.12;

  const entryModels = [
    'up', 'mobi', 'kwid', 'uno', 'gol', 'palio', 'celta',
    'corsa', 'ka', 'march', 'clio', 'sandero', 'logan'
  ];
  if (entryModels.some(m => text.includes(m))) return 0.92;

  return 1.0;
}

function roundToNearestHundred(value: number): number {
  return Math.round(value / 100) * 100;
}

function getAliquotaByFuelType(fuelType?: string): number {
  if (!fuelType) return 4;
  const fuel = fuelType.toLowerCase();
  if (fuel.includes('gnv') || fuel.includes('gas')) return 1.5;
  if (fuel.includes('eletric')) return 0.5;
  return 4;
}

export function calcularImpostosVeiculo(params: VehicleTaxParams): VehicleTaxResult {
  const { plate, model, brand, year, fuelType } = params;

  const finalPlaca = extractFinalPlaca(plate);
  const vencimentoIpvaEstimado = getVencimentoIpva(finalPlaca);
  const vencimentoCrlvEstimado = getVencimentoCrlv(finalPlaca);

  const currentYear = new Date().getFullYear();
  const validYear = year && year >= 1990 && year <= currentYear + 1 ? year : 2018;
  const idadeVeiculo = currentYear - validYear;

  const baseFipe = getBaseFipeByYear(validYear);
  const multiplier = getModelMultiplier(model, brand);
  const fipeEstimada = roundToNearestHundred(baseFipe * multiplier);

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
  };
}
