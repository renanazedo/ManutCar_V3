import { calcularImpostosVeiculo, VehicleTaxParams } from './vehicleTaxes';
import { findVehicleTco, findVehicleModel, VehicleModel } from '@/constants/vehicleCatalog';

export interface RealisticTcoInput {
  vehicle: {
    brand?: string | null;
    model?: string | null;
    year?: number | null;
    fuelType?: string | null;
    plate?: string | null;
    fipeValue?: number | null;
    fipeSource?: string | null;
  };
  periodKm: number;
  periodFuelCost: number;
  periodMaintenanceCost: number;
  annualKmProjection?: number;
}

export interface RealisticTcoBreakdown {
  observedFuelPerKm: number;
  observedMaintenancePerKm: number;
  observedVariablePerKm: number;
  estimatedFixedPerKm: number;
  estimatedWearProvisionPerKm: number;
  totalTcoPerKm: number;
  suggestedReserveTotal: number;
  isUsingFallbackVariable: boolean;
  fipeUsed: number;
  fipeSource: 'api' | 'manual' | 'estimada';
}

const DEFAULT_ANNUAL_KM = 54000;
const MIN_KM_FOR_OBSERVED = 100;
const DEPRECIATION_RATE = 0.08;
const INSURANCE_RATE = 0.05;

const WEAR_PROVISION_BASE: Record<string, number> = {
  Hatch: 0.08,
  Sedan: 0.08,
  SUV: 0.11,
  Picape: 0.11,
  Elétrico: 0.06,
};

function getCategoryFromModel(modelData: VehicleModel | undefined): string {
  return modelData?.category ?? 'Hatch';
}

function getWearProvisionBase(category: string): number {
  return WEAR_PROVISION_BASE[category] ?? 0.08;
}

function normalizeFipeSource(source: string | null | undefined): 'api' | 'manual' | 'estimada' {
  if (source === 'api') return 'api';
  if (source === 'manual') return 'manual';
  return 'estimada';
}

export function calculateRealisticTco(params: RealisticTcoInput): RealisticTcoBreakdown {
  const {
    vehicle,
    periodKm,
    periodFuelCost,
    periodMaintenanceCost,
    annualKmProjection = DEFAULT_ANNUAL_KM,
  } = params;

  const brand = vehicle.brand ?? undefined;
  const model = vehicle.model ?? undefined;
  const year = vehicle.year ?? undefined;
  const fuelType = vehicle.fuelType ?? undefined;
  const plate = vehicle.plate ?? undefined;

  const fipeValue = vehicle.fipeValue && vehicle.fipeValue > 0 ? vehicle.fipeValue : null;
  const fipeSource = normalizeFipeSource(vehicle.fipeSource);

  const modelData = findVehicleModel(brand ?? '', model ?? '');
  const category = getCategoryFromModel(modelData);

  const taxParams: VehicleTaxParams = {
    plate,
    model,
    brand,
    year,
    fuelType,
    fipeOverride: fipeValue ?? undefined,
  };
  const taxResult = calcularImpostosVeiculo(taxParams);
  const fipeUsed = taxResult.fipeEstimada;

  const observedFuelPerKm = periodKm > 0 ? periodFuelCost / periodKm : 0;
  const observedMaintenancePerKm = periodKm > 0 ? periodMaintenanceCost / periodKm : 0;

  const isUsingFallbackVariable = periodKm < MIN_KM_FOR_OBSERVED;

  let observedVariablePerKm: number;
  if (isUsingFallbackVariable) {
    const catalogTco = findVehicleTco(brand, model, fuelType);
    observedVariablePerKm = catalogTco;
  } else {
    observedVariablePerKm = observedFuelPerKm + observedMaintenancePerKm;
  }

  const annualDepreciation = fipeUsed * DEPRECIATION_RATE;
  const annualInsurance = fipeUsed * INSURANCE_RATE;
  const annualFixedCosts = annualDepreciation + annualInsurance + taxResult.ipvaEstimado + (taxResult.ipvaEstimado > 0 ? 200 : 0);

  const estimatedFixedPerKm = annualKmProjection > 0 ? annualFixedCosts / annualKmProjection : 0;

  const wearProvisionBase = getWearProvisionBase(category);
  const estimatedWearProvisionPerKm = Math.max(wearProvisionBase - observedMaintenancePerKm, 0);

  const totalTcoPerKm = observedVariablePerKm + estimatedFixedPerKm + estimatedWearProvisionPerKm;
  const suggestedReserveTotal = totalTcoPerKm * periodKm;

  return {
    observedFuelPerKm,
    observedMaintenancePerKm,
    observedVariablePerKm,
    estimatedFixedPerKm,
    estimatedWearProvisionPerKm,
    totalTcoPerKm,
    suggestedReserveTotal,
    isUsingFallbackVariable,
    fipeUsed,
    fipeSource,
  };
}
