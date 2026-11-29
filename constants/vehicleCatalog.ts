export type VehicleCategory = 'Hatch' | 'Sedan' | 'SUV' | 'Picape' | 'Elétrico';

export interface VehicleModel {
  name: string;
  category: VehicleCategory;
  baseTcoPerKm: number;
}

export interface VehicleBrand {
  brand: string;
  models: VehicleModel[];
}

export const VEHICLE_CATALOG: VehicleBrand[] = [
  {
    brand: 'Chevrolet',
    models: [
      { name: 'Onix', category: 'Hatch', baseTcoPerKm: 0.64 },
      { name: 'Onix Plus', category: 'Sedan', baseTcoPerKm: 0.68 },
      { name: 'Prisma', category: 'Sedan', baseTcoPerKm: 0.66 },
      { name: 'Cobalt', category: 'Sedan', baseTcoPerKm: 0.72 },
      { name: 'Spin', category: 'SUV', baseTcoPerKm: 0.78 },
      { name: 'Tracker', category: 'SUV', baseTcoPerKm: 0.88 },
    ],
  },
  {
    brand: 'Volkswagen',
    models: [
      { name: 'Polo', category: 'Hatch', baseTcoPerKm: 0.66 },
      { name: 'Virtus', category: 'Sedan', baseTcoPerKm: 0.70 },
      { name: 'Gol', category: 'Hatch', baseTcoPerKm: 0.62 },
      { name: 'Voyage', category: 'Sedan', baseTcoPerKm: 0.65 },
      { name: 'T-Cross', category: 'SUV', baseTcoPerKm: 0.86 },
      { name: 'Nivus', category: 'SUV', baseTcoPerKm: 0.84 },
    ],
  },
  {
    brand: 'Fiat',
    models: [
      { name: 'Argo', category: 'Hatch', baseTcoPerKm: 0.63 },
      { name: 'Cronos', category: 'Sedan', baseTcoPerKm: 0.67 },
      { name: 'Mobi', category: 'Hatch', baseTcoPerKm: 0.58 },
      { name: 'Uno', category: 'Hatch', baseTcoPerKm: 0.60 },
      { name: 'Grand Siena', category: 'Sedan', baseTcoPerKm: 0.66 },
      { name: 'Strada', category: 'Picape', baseTcoPerKm: 0.74 },
    ],
  },
  {
    brand: 'Hyundai',
    models: [
      { name: 'HB20', category: 'Hatch', baseTcoPerKm: 0.64 },
      { name: 'HB20S', category: 'Sedan', baseTcoPerKm: 0.68 },
      { name: 'Creta', category: 'SUV', baseTcoPerKm: 0.87 },
    ],
  },
  {
    brand: 'Renault',
    models: [
      { name: 'Kwid', category: 'Hatch', baseTcoPerKm: 0.56 },
      { name: 'Logan', category: 'Sedan', baseTcoPerKm: 0.65 },
      { name: 'Sandero', category: 'Hatch', baseTcoPerKm: 0.64 },
      { name: 'Duster', category: 'SUV', baseTcoPerKm: 0.82 },
    ],
  },
  {
    brand: 'Toyota',
    models: [
      { name: 'Yaris Hatch', category: 'Hatch', baseTcoPerKm: 0.70 },
      { name: 'Yaris Sedan', category: 'Sedan', baseTcoPerKm: 0.73 },
      { name: 'Corolla', category: 'Sedan', baseTcoPerKm: 0.85 },
      { name: 'Etios', category: 'Hatch', baseTcoPerKm: 0.64 },
    ],
  },
  {
    brand: 'BYD',
    models: [
      { name: 'Dolphin Mini', category: 'Elétrico', baseTcoPerKm: 0.38 },
      { name: 'Dolphin', category: 'Elétrico', baseTcoPerKm: 0.42 },
      { name: 'King', category: 'Elétrico', baseTcoPerKm: 0.54 },
      { name: 'Song Plus', category: 'Elétrico', baseTcoPerKm: 0.62 },
    ],
  },
  {
    brand: 'Nissan / Honda',
    models: [
      { name: 'Versa', category: 'Sedan', baseTcoPerKm: 0.69 },
      { name: 'Kicks', category: 'SUV', baseTcoPerKm: 0.83 },
      { name: 'City', category: 'Sedan', baseTcoPerKm: 0.72 },
      { name: 'Fit', category: 'Hatch', baseTcoPerKm: 0.68 },
    ],
  },
];

export const DEFAULT_TCO_PER_KM = 0.68;
export const GNV_REDUCTION_FACTOR = 0.78; // ~22% reduction

export function findVehicleTco(
  brand?: string,
  model?: string,
  fuelType?: string
): number {
  if (!brand || !model) {
    return DEFAULT_TCO_PER_KM;
  }

  const brandData = VEHICLE_CATALOG.find(
    (b) => b.brand.toLowerCase() === brand.toLowerCase()
  );

  if (!brandData) {
    return DEFAULT_TCO_PER_KM;
  }

  const modelData = brandData.models.find(
    (m) => m.name.toLowerCase() === model.toLowerCase()
  );

  if (!modelData) {
    return DEFAULT_TCO_PER_KM;
  }

  let tco = modelData.baseTcoPerKm;

  if (fuelType === 'GNV') {
    tco = tco * GNV_REDUCTION_FACTOR;
  }

  return tco;
}
