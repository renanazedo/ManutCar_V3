import { Platform, Share } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import Vehicle from '@/database/models/Vehicle';
import FuelRecord from '@/database/models/FuelRecord';
import MaintenanceRecord from '@/database/models/MaintenanceRecord';

interface ExportData {
  vehicle: Vehicle;
  fuelRecords: FuelRecord[];
  maintenanceRecords: MaintenanceRecord[];
}

function formatDateForCsv(date: Date): string {
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function formatNumberForCsv(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeCsvField(field: string): string {
  if (field.includes(';') || field.includes('"') || field.includes('\n')) {
    return `"${field.replace(/"/g, '""')}"`;
  }
  return field;
}

function generateCsvContent(data: ExportData): string {
  const { vehicle, fuelRecords, maintenanceRecords } = data;

  // Combine and sort by date descending
  const combined: Array<{
    date: Date;
    category: string;
    type: string;
    description: string;
    odometer: number;
    quantity: number;
    totalCost: number;
    unitCost: number;
  }> = [];

  fuelRecords.forEach((record) => {
    combined.push({
      date: record.date,
      category: 'Abastecimento',
      type: record.fuelType,
      description: record.stationName || '-',
      odometer: record.odometer,
      quantity: record.liters,
      totalCost: record.totalCost,
      unitCost: record.pricePerLiter,
    });
  });

  maintenanceRecords.forEach((record) => {
    combined.push({
      date: record.date,
      category: 'Manutenção',
      type: record.serviceType,
      description: record.description || record.workshopName || '-',
      odometer: record.odometer,
      quantity: 0,
      totalCost: record.cost,
      unitCost: 0,
    });
  });

  // Sort by date descending
  combined.sort((a, b) => b.date.getTime() - a.date.getTime());

  // Header
  const headers = [
    'Data',
    'Categoria',
    'Tipo/Combustivel',
    'Descricao',
    'Hodometro (km)',
    'Quantidade',
    'Valor Total (R$)',
    'Custo Unitario',
  ];

  const rows = combined.map((item) => [
    formatDateForCsv(item.date),
    item.category,
    item.type,
    escapeCsvField(item.description),
    item.odometer.toString(),
    item.quantity > 0 ? formatNumberForCsv(item.quantity) : '-',
    formatNumberForCsv(item.totalCost),
    item.unitCost > 0 ? formatNumberForCsv(item.unitCost) : '-',
  ]);

  const csvLines = [headers.join(';'), ...rows.map((row) => row.join(';'))];
  return '\uFEFF' + csvLines.join('\n'); // UTF-8 BOM
}

function getFileName(vehicle: Vehicle): string {
  const identifier = vehicle.plate || vehicle.model || vehicle.name || 'veiculo';
  const sanitized = identifier.replace(/[^a-zA-Z0-9_-]/g, '_');
  const today = new Date();
  const dateStr = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;
  return `manutcar_${sanitized}_${dateStr}.csv`;
}

async function exportOnWeb(csvContent: string, fileName: string): Promise<void> {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function exportOnMobile(csvContent: string, fileName: string): Promise<void> {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    throw new Error('Diretório de cache não disponível');
  }

  const filePath = `${cacheDir}${fileName}`;

  await FileSystem.writeAsStringAsync(filePath, csvContent, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  const isAvailable = await Sharing.isAvailableAsync();
  if (isAvailable) {
    await Sharing.shareAsync(filePath, {
      mimeType: 'text/csv',
      dialogTitle: 'Exportar Planilha CSV',
      UTI: 'public.comma-separated-values-text',
    });
  } else {
    // Fallback to React Native Share
    await Share.share({
      message: csvContent,
      title: 'Exportar Planilha CSV',
    });
  }
}

export async function exportToCsv(data: ExportData): Promise<void> {
  const csvContent = generateCsvContent(data);
  const fileName = getFileName(data.vehicle);

  if (Platform.OS === 'web') {
    await exportOnWeb(csvContent, fileName);
  } else {
    await exportOnMobile(csvContent, fileName);
  }
}
