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
      { name: 'Celta 1.0', category: 'Hatch', baseTcoPerKm: 0.58, uberTier: 'UberX' },
      { name: 'Classic 1.0', category: 'Sedan', baseTcoPerKm: 0.60, uberTier: 'UberX' },
      { name: 'Onix 1.0', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'Onix 1.0 Turbo', category: 'Hatch', baseTcoPerKm: 0.68, uberTier: 'Comfort' },
      { name: 'Onix Plus 1.0', category: 'Sedan', baseTcoPerKm: 0.68, uberTier: 'Comfort' },
      { name: 'Prisma 1.4', category: 'Sedan', baseTcoPerKm: 0.66, uberTier: 'Comfort' },
      { name: 'Cobalt 1.8', category: 'Sedan', baseTcoPerKm: 0.72, uberTier: 'Comfort' },
      { name: 'Spin 1.8', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Tracker 1.2T', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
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
      { name: 'Mobi 1.0', category: 'Hatch', baseTcoPerKm: 0.58, uberTier: 'UberX' },
      { name: 'Uno 1.0', category: 'Hatch', baseTcoPerKm: 0.60, uberTier: 'UberX' },
      { name: 'Palio 1.0', category: 'Hatch', baseTcoPerKm: 0.62, uberTier: 'UberX' },
      { name: 'Palio 1.4/1.6', category: 'Hatch', baseTcoPerKm: 0.66, uberTier: 'UberX' },
      { name: 'Grand Siena 1.4', category: 'Sedan', baseTcoPerKm: 0.66, uberTier: 'Comfort' },
      { name: 'Argo 1.0', category: 'Hatch', baseTcoPerKm: 0.63, uberTier: 'UberX' },
      { name: 'Argo 1.3', category: 'Hatch', baseTcoPerKm: 0.65, uberTier: 'UberX' },
      { name: 'Cronos 1.3', category: 'Sedan', baseTcoPerKm: 0.67, uberTier: 'Comfort' },
      { name: 'Cronos 1.8', category: 'Sedan', baseTcoPerKm: 0.72, uberTier: 'Comfort' },
      { name: 'Strada 1.3', category: 'Picape', baseTcoPerKm: 0.74, uberTier: 'Particular/Entregas' },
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
      { name: 'Up! 1.0', category: 'Hatch', baseTcoPerKm: 0.59, uberTier: 'UberX' },
      { name: 'Up! TSI', category: 'Hatch', baseTcoPerKm: 0.61, uberTier: 'UberX' },
      { name: 'Gol 1.0', category: 'Hatch', baseTcoPerKm: 0.62, uberTier: 'UberX' },
      { name: 'Gol 1.6', category: 'Hatch', baseTcoPerKm: 0.65, uberTier: 'UberX' },
      { name: 'Voyage 1.6', category: 'Sedan', baseTcoPerKm: 0.65, uberTier: 'Comfort' },
      { name: 'Polo 1.0', category: 'Hatch', baseTcoPerKm: 0.66, uberTier: 'UberX' },
      { name: 'Polo TSI', category: 'Hatch', baseTcoPerKm: 0.70, uberTier: 'Comfort' },
      { name: 'Virtus TSI', category: 'Sedan', baseTcoPerKm: 0.70, uberTier: 'Comfort' },
      { name: 'T-Cross 1.0/1.4T', category: 'SUV', baseTcoPerKm: 0.86, uberTier: 'Comfort' },
      { name: 'Nivus 1.0T', category: 'SUV', baseTcoPerKm: 0.84, uberTier: 'Comfort' },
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
      { name: 'HB20 1.0', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'HB20 1.6', category: 'Hatch', baseTcoPerKm: 0.68, uberTier: 'UberX' },
      { name: 'HB20S 1.6', category: 'Sedan', baseTcoPerKm: 0.68, uberTier: 'Comfort' },
      { name: 'Creta 1.6', category: 'SUV', baseTcoPerKm: 0.87, uberTier: 'Comfort' },
      { name: 'Tucson', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
      { name: 'Santa Fe', category: 'SUV', baseTcoPerKm: 1.35, uberTier: 'Black' },
      { name: 'Elantra', category: 'Sedan', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: 'i30', category: 'Hatch', baseTcoPerKm: 0.78, uberTier: 'UberX' },
    ],
  },
  {
    brand: 'Renault',
    models: [
      { name: 'Kwid 1.0', category: 'Hatch', baseTcoPerKm: 0.56, uberTier: 'UberX' },
      { name: 'Sandero 1.0', category: 'Hatch', baseTcoPerKm: 0.62, uberTier: 'UberX' },
      { name: 'Sandero 1.6 16v', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'Logan 1.0', category: 'Sedan', baseTcoPerKm: 0.63, uberTier: 'Comfort' },
      { name: 'Logan 1.6', category: 'Sedan', baseTcoPerKm: 0.65, uberTier: 'Comfort' },
      { name: 'Duster 1.6', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Duster 2.0', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Captur', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Oroch', category: 'Picape', baseTcoPerKm: 0.95, uberTier: 'Particular/Entregas' },
      { name: 'Stepway', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Fluence', category: 'Sedan', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Toyota',
    models: [
      { name: 'Yaris Hatch 1.5', category: 'Hatch', baseTcoPerKm: 0.70, uberTier: 'UberX' },
      { name: 'Yaris Sedan 1.5', category: 'Sedan', baseTcoPerKm: 0.73, uberTier: 'Comfort' },
      { name: 'Corolla 2.0', category: 'Sedan', baseTcoPerKm: 0.85, uberTier: 'Black' },
      { name: 'Corolla Cross 2.0', category: 'SUV', baseTcoPerKm: 0.95, uberTier: 'Black' },
      { name: 'Etios 1.5', category: 'Hatch', baseTcoPerKm: 0.64, uberTier: 'UberX' },
      { name: 'Hilux', category: 'Picape', baseTcoPerKm: 1.45, uberTier: 'Particular/Entregas' },
      { name: 'SW4', category: 'SUV', baseTcoPerKm: 1.55, uberTier: 'Black' },
      { name: 'RAV4', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
      { name: 'Prius', category: 'Sedan', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Honda',
    models: [
      { name: 'Fit 1.5', category: 'Hatch', baseTcoPerKm: 0.68, uberTier: 'UberX' },
      { name: 'City 1.5', category: 'Sedan', baseTcoPerKm: 0.72, uberTier: 'Comfort' },
      { name: 'Civic 2.0', category: 'Sedan', baseTcoPerKm: 0.95, uberTier: 'Black' },
      { name: 'HR-V 1.5/1.8', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'CR-V', category: 'SUV', baseTcoPerKm: 1.20, uberTier: 'Black' },
      { name: 'WR-V 1.5', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Nissan',
    models: [
      { name: 'Versa 1.6', category: 'Sedan', baseTcoPerKm: 0.69, uberTier: 'Comfort' },
      { name: 'Kicks 1.6', category: 'SUV', baseTcoPerKm: 0.83, uberTier: 'Comfort' },
      { name: 'March 1.0', category: 'Hatch', baseTcoPerKm: 0.62, uberTier: 'UberX' },
      { name: 'Sentra 2.0', category: 'Sedan', baseTcoPerKm: 0.88, uberTier: 'Black' },
      { name: 'Frontier', category: 'Picape', baseTcoPerKm: 1.35, uberTier: 'Particular/Entregas' },
      { name: 'X-Trail', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
    ],
  },
  {
    brand: 'Peugeot',
    models: [
      { name: '208 1.0/1.2', category: 'Hatch', baseTcoPerKm: 0.65, uberTier: 'UberX' },
      { name: '2008 1.6', category: 'SUV', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: '3008', category: 'SUV', baseTcoPerKm: 1.10, uberTier: 'Black' },
      { name: '5008', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
      { name: 'Partner', category: 'Picape', baseTcoPerKm: 0.75, uberTier: 'Particular/Entregas' },
      { name: 'Expert', category: 'Picape', baseTcoPerKm: 0.85, uberTier: 'Particular/Entregas' },
    ],
  },
  {
    brand: 'Citroën',
    models: [
      { name: 'C3 1.0/1.6', category: 'Hatch', baseTcoPerKm: 0.63, uberTier: 'UberX' },
      { name: 'C4 Cactus 1.6', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'Aircross 1.6', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Jumpy', category: 'Picape', baseTcoPerKm: 0.88, uberTier: 'Particular/Entregas' },
      { name: 'Berlingo', category: 'Picape', baseTcoPerKm: 0.78, uberTier: 'Particular/Entregas' },
    ],
  },
  {
    brand: 'Jeep',
    models: [
      { name: 'Renegade 1.3T/2.0', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Compass 2.0', category: 'SUV', baseTcoPerKm: 1.10, uberTier: 'Black' },
      { name: 'Commander 2.0', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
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
      { name: 'Tiggo 2 1.5', category: 'SUV', baseTcoPerKm: 0.72, uberTier: 'UberX' },
      { name: 'Tiggo 3x 1.5T', category: 'SUV', baseTcoPerKm: 0.78, uberTier: 'Comfort' },
      { name: 'Tiggo 5x 1.5T', category: 'SUV', baseTcoPerKm: 0.85, uberTier: 'Comfort' },
      { name: 'Tiggo 7 1.5T/2.0T', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Tiggo 8 2.0T', category: 'SUV', baseTcoPerKm: 1.20, uberTier: 'Black' },
      { name: 'Arrizo 5 1.5', category: 'Sedan', baseTcoPerKm: 0.70, uberTier: 'Comfort' },
      { name: 'Arrizo 6 1.5T', category: 'Sedan', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
    ],
  },
  {
    brand: 'Ford',
    models: [
      { name: 'Ka 1.0/1.5', category: 'Hatch', baseTcoPerKm: 0.60, uberTier: 'UberX' },
      { name: 'Ka Sedan 1.5', category: 'Sedan', baseTcoPerKm: 0.65, uberTier: 'Comfort' },
      { name: 'EcoSport 1.5/2.0', category: 'SUV', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Territory 1.5T', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Ranger', category: 'Picape', baseTcoPerKm: 1.40, uberTier: 'Particular/Entregas' },
      { name: 'Maverick 2.0T', category: 'Picape', baseTcoPerKm: 1.25, uberTier: 'Particular/Entregas' },
      { name: 'Mustang', category: 'Sedan', baseTcoPerKm: 2.20, uberTier: 'Black' },
    ],
  },
  {
    brand: 'Mitsubishi / Kia',
    models: [
      { name: 'Eclipse Cross 1.5T', category: 'SUV', baseTcoPerKm: 0.95, uberTier: 'Comfort' },
      { name: 'Outlander 2.0/2.4', category: 'SUV', baseTcoPerKm: 1.15, uberTier: 'Black' },
      { name: 'ASX 2.0', category: 'SUV', baseTcoPerKm: 0.88, uberTier: 'Comfort' },
      { name: 'L200', category: 'Picape', baseTcoPerKm: 1.35, uberTier: 'Particular/Entregas' },
      { name: 'Sportage 1.6T/2.0', category: 'SUV', baseTcoPerKm: 1.05, uberTier: 'Black' },
      { name: 'Cerato 2.0', category: 'Sedan', baseTcoPerKm: 0.82, uberTier: 'Comfort' },
      { name: 'Seltos 1.6/2.0', category: 'SUV', baseTcoPerKm: 0.92, uberTier: 'Comfort' },
      { name: 'Sorento 2.2/2.5', category: 'SUV', baseTcoPerKm: 1.25, uberTier: 'Black' },
    ],
  },
];

export const DEFAULT_TCO_PER_KM = 0.68;
export const GNV_REDUCTION_FACTOR = 0.78;

function normalizeCatalogText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findVehicleModel(brand: string, model: string): VehicleModel | undefined {
  if (!brand || !model) return undefined;

  const normBrand = normalizeCatalogText(brand);
  const brandData = VEHICLE_CATALOG.find((b) => {
    const catalogBrand = normalizeCatalogText(b.brand);
    return catalogBrand === normBrand || catalogBrand.split(' ').includes(normBrand);
  });
  if (!brandData) return undefined;

  const normModel = normalizeCatalogText(model);
  const exact = brandData.models.find((m) => normalizeCatalogText(m.name) === normModel);
  if (exact) return exact;

  const modelTokens = normModel.split(' ').filter(Boolean);
  if (modelTokens.length === 0) return undefined;

  // Prefer matching the primary model token (e.g., "sandero" in "sandero stepway 16", "elantra" in "elantra gls")
  let bestModel: VehicleModel | undefined;
  let bestScore = 0;

  for (const candidate of brandData.models) {
    const candidateTokens = normalizeCatalogText(candidate.name).split(' ').filter(Boolean);
    if (candidateTokens.length === 0) continue;

    const primaryMatches = modelTokens[0] === candidateTokens[0];
    const overlap = candidateTokens.filter((ct) => modelTokens.includes(ct)).length;
    if (!primaryMatches && overlap === 0) continue;

    const score = (primaryMatches ? 2 : 0) + overlap / candidateTokens.length;
    if (score > bestScore) {
      bestScore = score;
      bestModel = candidate;
    }
  }

  return bestModel;
}

export function findVehicleTco(
  brand?: string,
  model?: string,
  fuelType?: string
): number {
  if (!brand || !model) {
    return DEFAULT_TCO_PER_KM;
  }

  const modelData = findVehicleModel(brand, model);
  if (!modelData) {
    return DEFAULT_TCO_PER_KM;
  }

  let tco = modelData.baseTcoPerKm;

  if (fuelType === 'GNV') {
    tco = tco * GNV_REDUCTION_FACTOR;
  }

  return tco;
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
