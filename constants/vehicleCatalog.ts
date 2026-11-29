export type VehicleCategory = 'Hatch' | 'Sedan' | 'SUV' | 'Picape' | 'Elétrico';
export type UberTier = 'UberX' | 'Comfort' | 'Black' | 'Particular/Entregas';

export interface VehicleModel {
  name: string;
  category: VehicleCategory;
  baseTcoPerKm: number;
  uberTier: UberTier;
}

export interface VehicleBrand {
  brand: string;
  models: VehicleModel[];
}

export const VEHICLE_CATALOG: VehicleBrand[] = [
  {
    brand: 'Chevrolet',
    models: [
      { name: 'Onix', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'Onix Plus', category: 'Sedan', baseTcoPerKm: 0.68, uberTier: 'Comfort' },
      { name: 'Prisma', category: 'Sedan', baseTcoPerKm: 0.66, uberTier: 'Comfort' },
      { name: 'Cobalt', category: 'Sedan', baseTcoPerKm: 0.72, uberTier: 'Comfort' },
      { name: 'Spin', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Tracker', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'Equinox', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
      { name: 'S10', category: 'Picape', baseTcoPerKm: 1.25, uberTier: 'Particular/Entregas' },
      { name: 'Montana', category: 'Picape', baseTcoPerKm: 0.82, uberTier: 'Particular/Entregas' },
      { name: 'Cruze', category: 'Sedan', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: 'Camaro', category: 'Sedan', baseTcoPerKm: 2.10, uberTier: 'Black' },
    ],
  },
  {
    brand: 'Fiat',
    models: [
      { name: 'Argo', category: 'Hatch', baseTcoPerKm: 0.63, uberTier: 'UberX' },
      { name: 'Cronos', category: 'Sedan', baseTcoPerKm: 0.67, uberTier: 'Comfort' },
      { name: 'Mobi', category: 'Hatch', baseTcoPerKm: 0.58, uberTier: 'UberX' },
      { name: 'Uno', category: 'Hatch', baseTcoPerKm: 0.60, uberTier: 'UberX' },
      { name: 'Grand Siena', category: 'Sedan', baseTcoPerKm: 0.66, uberTier: 'Comfort' },
      { name: 'Strada', category: 'Picape', baseTcoPerKm: 0.74, uberTier: 'Particular/Entregas' },
      { name: 'Toro', category: 'Picape', baseTcoPerKm: 1.05, uberTier: 'Particular/Entregas' },
      { name: 'Pulse', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Fastback', category: 'SUV', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: 'Fiorino', category: 'Picape', baseTcoPerKm: 0.68, uberTier: 'Particular/Entregas' },
      { name: 'Doblo', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Volkswagen',
    models: [
      { name: 'Polo', category: 'Hatch', baseTcoPerKm: 0.66, uberTier: 'UberX' },
      { name: 'Virtus', category: 'Sedan', baseTcoPerKm: 0.70, uberTier: 'Comfort' },
      { name: 'Gol', category: 'Hatch', baseTcoPerKm: 0.62, uberTier: 'UberX' },
      { name: 'Up! TSI', category: 'Hatch', baseTcoPerKm: 0.61, uberTier: 'UberX' },
      { name: 'Voyage', category: 'Sedan', baseTcoPerKm: 0.65, uberTier: 'Comfort' },
      { name: 'T-Cross', category: 'SUV', baseTcoPerKm: 0.86, uberTier: 'Comfort' },
      { name: 'Nivus', category: 'SUV', baseTcoPerKm: 0.84, uberTier: 'Comfort' },
      { name: 'Taos', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Tiguan', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
      { name: 'Amarok', category: 'Picape', baseTcoPerKm: 1.35, uberTier: 'Particular/Entregas' },
      { name: 'Saveiro', category: 'Picape', baseTcoPerKm: 0.78, uberTier: 'Particular/Entregas' },
      { name: 'Jetta', category: 'Sedan', baseTcoPerKm: 0.95, uberTier: 'Comfort' },
      { name: 'Passat', category: 'Sedan', baseTcoPerKm: 1.20, uberTier: 'Black' },
    ],
  },
  {
    brand: 'Hyundai',
    models: [
      { name: 'HB20', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'HB20S', category: 'Sedan', baseTcoPerKm: 0.68, uberTier: 'Comfort' },
      { name: 'Creta', category: 'SUV', baseTcoPerKm: 0.87, uberTier: 'Comfort' },
      { name: 'Tucson', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
      { name: 'Santa Fe', category: 'SUV', baseTcoPerKm: 1.35, uberTier: 'Black' },
      { name: 'Elantra', category: 'Sedan', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: 'i30', category: 'Hatch', baseTcoPerKm: 0.78, uberTier: 'UberX' },
    ],
  },
  {
    brand: 'Renault',
    models: [
      { name: 'Kwid', category: 'Hatch', baseTcoPerKm: 0.56, uberTier: 'UberX' },
      { name: 'Logan', category: 'Sedan', baseTcoPerKm: 0.65, uberTier: 'Comfort' },
      { name: 'Sandero', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'Duster', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Captur', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Oroch', category: 'Picape', baseTcoPerKm: 0.95, uberTier: 'Particular/Entregas' },
      { name: 'Stepway', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Fluence', category: 'Sedan', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Toyota',
    models: [
      { name: 'Yaris Hatch', category: 'Hatch', baseTcoPerKm: 0.70, uberTier: 'UberX' },
      { name: 'Yaris Sedan', category: 'Sedan', baseTcoPerKm: 0.73, uberTier: 'Comfort' },
      { name: 'Corolla', category: 'Sedan', baseTcoPerKm: 0.85, uberTier: 'Black' },
      { name: 'Corolla Cross', category: 'SUV', baseTcoPerKm: 0.95, uberTier: 'Black' },
      { name: 'Etios', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'Hilux', category: 'Picape', baseTcoPerKm: 1.45, uberTier: 'Particular/Entregas' },
      { name: 'SW4', category: 'SUV', baseTcoPerKm: 1.55, uberTier: 'Black' },
      { name: 'RAV4', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
      { name: 'Prius', category: 'Sedan', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Honda',
    models: [
      { name: 'Fit', category: 'Hatch', baseTcoPerKm: 0.68, uberTier: 'UberX' },
      { name: 'City', category: 'Sedan', baseTcoPerKm: 0.72, uberTier: 'Comfort' },
      { name: 'Civic', category: 'Sedan', baseTcoPerKm: 0.95, uberTier: 'Black' },
      { name: 'HR-V', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'CR-V', category: 'SUV', baseTcoPerKm: 1.20, uberTier: 'Black' },
      { name: 'WR-V', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Nissan',
    models: [
      { name: 'Versa', category: 'Sedan', baseTcoPerKm: 0.69, uberTier: 'Comfort' },
      { name: 'Kicks', category: 'SUV', baseTcoPerKm: 0.83, uberTier: 'Comfort' },
      { name: 'March', category: 'Hatch', baseTcoPerKm: 0.62, uberTier: 'UberX' },
      { name: 'Sentra', category: 'Sedan', baseTcoPerKm: 0.88, uberTier: 'Black' },
      { name: 'Frontier', category: 'Picape', baseTcoPerKm: 1.35, uberTier: 'Particular/Entregas' },
      { name: 'X-Trail', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
    ],
  },
  {
    brand: 'Peugeot',
    models: [
      { name: '208', category: 'Hatch', baseTcoPerKm: 0.65, uberTier: 'UberX' },
      { name: '2008', category: 'SUV', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: '3008', category: 'SUV', baseTcoPerKm: 1.10, uberTier: 'Black' },
      { name: '5008', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
      { name: 'Partner', category: 'Picape', baseTcoPerKm: 0.75, uberTier: 'Particular/Entregas' },
      { name: 'Expert', category: 'Picape', baseTcoPerKm: 0.85, uberTier: 'Particular/Entregas' },
    ],
  },
  {
    brand: 'Citroën',
    models: [
      { name: 'C3', category: 'Hatch', baseTcoPerKm: 0.63, uberTier: 'UberX' },
      { name: 'C4 Cactus', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'Aircross', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Jumpy', category: 'Picape', baseTcoPerKm: 0.88, uberTier: 'Particular/Entregas' },
      { name: 'Berlingo', category: 'Picape', baseTcoPerKm: 0.78, uberTier: 'Particular/Entregas' },
    ],
  },
  {
    brand: 'Jeep',
    models: [
      { name: 'Renegade', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Compass', category: 'SUV', baseTcoPerKm: 1.10, uberTier: 'Black' },
      { name: 'Commander', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
      { name: 'Wrangler', category: 'SUV', baseTcoPerKm: 1.65, uberTier: 'Black' },
    ],
  },
  {
    brand: 'BYD',
    models: [
      { name: 'Dolphin Mini', category: 'Elétrico', baseTcoPerKm: 0.38, uberTier: 'UberX' },
      { name: 'Dolphin', category: 'Elétrico', baseTcoPerKm: 0.42, uberTier: 'Comfort' },
      { name: 'King', category: 'Elétrico', baseTcoPerKm: 0.54, uberTier: 'Comfort' },
      { name: 'Song Plus', category: 'Elétrico', baseTcoPerKm: 0.62, uberTier: 'Comfort' },
      { name: 'Seal', category: 'Elétrico', baseTcoPerKm: 0.72, uberTier: 'Black' },
      { name: 'Yuan Plus', category: 'Elétrico', baseTcoPerKm: 0.58, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Caoa Chery',
    models: [
      { name: 'Tiggo 2', category: 'SUV', baseTcoPerKm: 0.72, uberTier: 'UberX' },
      { name: 'Tiggo 3x', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Tiggo 5x', category: 'SUV', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: 'Tiggo 7', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Tiggo 8', category: 'SUV', baseTcoPerKm: 1.20, uberTier: 'Black' },
      { name: 'Arrizo 5', category: 'Sedan', baseTcoPerKm: 0.70, uberTier: 'Comfort' },
      { name: 'Arrizo 6', category: 'Sedan', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Ford',
    models: [
      { name: 'Ka', category: 'Hatch', baseTcoPerKm: 0.60, uberTier: 'UberX' },
      { name: 'Ka Sedan', category: 'Sedan', baseTcoPerKm: 0.65, uberTier: 'Comfort' },
      { name: 'EcoSport', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Territory', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Ranger', category: 'Picape', baseTcoPerKm: 1.40, uberTier: 'Particular/Entregas' },
      { name: 'Maverick', category: 'Picape', baseTcoPerKm: 1.25, uberTier: 'Particular/Entregas' },
      { name: 'Mustang', category: 'Sedan', baseTcoPerKm: 2.20, uberTier: 'Black' },
    ],
  },
  {
    brand: 'Mitsubishi / Kia',
    models: [
      { name: 'Eclipse Cross', category: 'SUV', baseTcoPerKm: 0.95, uberTier: 'Comfort' },
      { name: 'Outlander', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
      { name: 'ASX', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'L200', category: 'Picape', baseTcoPerKm: 1.35, uberTier: 'Particular/Entregas' },
      { name: 'Sportage', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Cerato', category: 'Sedan', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Seltos', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Sorento', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
    ],
  },
];

export const DEFAULT_TCO_PER_KM = 0.68;
export const GNV_REDUCTION_FACTOR = 0.78;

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

export function findVehicleModel(brand: string, model: string): VehicleModel | undefined {
  const brandData = VEHICLE_CATALOG.find(
    (b) => b.brand.toLowerCase() === brand.toLowerCase()
  );
  if (!brandData) return undefined;
  return brandData.models.find(
    (m) => m.name.toLowerCase() === model.toLowerCase()
  );
}

export function getUberEligibilityLabel(
  modelData: VehicleModel | undefined,
  year: number
): string {
  const currentYear = new Date().getFullYear();
  const vehicleAge = currentYear - year;

  if (!modelData) {
    return vehicleAge > 10
      ? 'Fora do limite de 10 anos do UberX — Uso Particular/Entregas'
      : 'Categoria Uber: Consultar regras atuais';
  }

  const tier = modelData.uberTier;

  if (vehicleAge > 10) {
    return `Fora do limite de 10 anos do ${tier} — Uso Particular/Entregas`;
  }

  const tierLabels: Record<UberTier, string> = {
    UberX: 'UberX',
    Comfort: 'Uber Comfort',
    Black: 'Uber Black',
    'Particular/Entregas': 'Particular/Entregas',
  };

  return `Categoria Uber: ${tierLabels[tier]}`;
}

export function searchVehicles(query: string): Array<{ brand: string; model: VehicleModel }> {
  const normalizedQuery = query.toLowerCase().trim();
  if (!normalizedQuery) return [];

  const results: Array<{ brand: string; model: VehicleModel }> = [];

  for (const brandData of VEHICLE_CATALOG) {
    for (const model of brandData.models) {
      const searchText = `${brandData.brand} ${model.name}`.toLowerCase();
      if (searchText.includes(normalizedQuery)) {
        results.push({ brand: brandData.brand, model });
      }
    }
  }

  return results.slice(0, 10);
}
