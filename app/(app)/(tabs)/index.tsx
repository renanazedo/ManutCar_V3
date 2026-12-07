import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  FlatList,
  StyleSheet,
  Alert,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
  Image,
  Share,
  AppState,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import Vehicle from '@/database/models/Vehicle';
import FuelRecord from '@/database/models/FuelRecord';
import MaintenanceRecord from '@/database/models/MaintenanceRecord';
import DailyEarning from '@/database/models/DailyEarning';
import { findVehicleTco } from '@/constants/vehicleCatalog';
import { exportToCsv } from '@/utils/exportCsv';
import { parseManutCarCsv, getCsvTemplateContent, ParsedCsvRow, CsvImportResult } from '@/src/utils/csvImporter';
import { exportAdvancedReportPdf, exportAdvancedReportCsv, ReportPeriod } from '@/src/utils/advancedReport';
import { calculateRealisticTco, RealisticTcoBreakdown } from '@/src/utils/tcoEngine';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';
import { UpgradeProModal } from '@/src/components/UpgradeProModal';
import { PwaInstallBanner } from '@/src/components/PwaInstallBanner';

const FUEL_TYPES_LIQUID = ['Flex', 'Gasolina', 'Etanol', 'Diesel'];
const FUEL_TYPES_GNV = ['GNV'];
const FUEL_TYPES_ELECTRIC = ['Elétrico'];

const CRITICAL_DOCUMENT_TYPES = ['Seguro', 'IPVA', 'CRLV', 'CRLV / Licenciamento', 'Vistoria GNV', 'Licenciamento', 'DPVAT', 'CNH'];

const UNDO_BATCH_STORAGE_KEY = '@manutcar:last_import_batch';

interface ImportBatchRecord {
  id: string;
  table: 'fuel_records' | 'maintenance_records' | 'daily_earnings';
}

function formatCurrency(value: number): string {
  return (value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatNumber(value: number): string {
  return (value || 0).toLocaleString('pt-BR');
}

function formatConsumption(value: number): string {
  return (value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function formatTcoPerKm(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function buildFeedbackUrl(rawValue: string, userEmail?: string | null): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  const platformLabel = Platform.OS === 'web' ? 'Web/PWA' : Platform.OS;
  const message = `Olá! Estou testando o ManutCar Beta (${platformLabel}) com a conta ${userEmail || 'não informada'}. Gostaria de enviar um feedback ou reportar um problema:`;

  if (/^https?:\/\//i.test(trimmed)) {
    const isDirectWhatsapp = /(?:^https?:\/\/)?(?:wa\.me|api\.whatsapp\.com)\//i.test(trimmed);
    if (isDirectWhatsapp && !/[?&]text=/i.test(trimmed)) {
      const separator = trimmed.includes('?') ? '&' : '?';
      return `${trimmed}${separator}text=${encodeURIComponent(message)}`;
    }
    return trimmed;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 10) {
    const fullDigits = digits.length <= 11 ? `55${digits}` : digits;
    return `https://wa.me/${fullDigits}?text=${encodeURIComponent(message)}`;
  }

  return null;
}

function toTimestamp(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (value instanceof Date) {
    const time = value.getTime();
    return isNaN(time) ? 0 : time;
  }
  if (typeof value === 'number') {
    if (isNaN(value) || value <= 0) return 0;
    if (value < 1e12) return value * 1000;
    return value;
  }
  if (typeof value === 'string') {
    if (/^\d+(\.\d+)?$/.test(value)) {
      const num = Number(value);
      if (isNaN(num) || num <= 0) return 0;
      if (num < 1e12) return num * 1000;
      return num;
    }
    const parsed = Date.parse(value);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function getEndOfTodayTimestamp(): number {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return today.getTime();
}

function getCurrentMonthRange(): { start: Date; end: Date } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  return { start, end };
}

function isInCurrentMonth(date: Date): boolean {
  const { start, end } = getCurrentMonthRange();
  return date >= start && date <= end;
}

function daysUntil(targetDate: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(targetDate);
  target.setHours(0, 0, 0, 0);
  const diffTime = target.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

function isValidDueDate(date: Date | null | undefined): boolean {
  if (!date) return false;
  const time = date.getTime();
  if (time <= 0) return false;
  if (time < 946684800000) return false;
  return true;
}

function isValidDueOdometer(odometer: number | null | undefined): boolean {
  if (odometer === null || odometer === undefined) return false;
  return odometer > 0;
}

function isCriticalDocumentType(type: string): boolean {
  return CRITICAL_DOCUMENT_TYPES.includes(type);
}

function getCriticalDocumentAlert(type: string, daysDiff: number): { message: string; status: 'urgent' | 'attention' } | null {
  if (!isCriticalDocumentType(type)) return null;

  const absDays = Math.abs(daysDiff);

  if (type === 'CNH') {
    if (daysDiff < -30) {
      return {
        message: `CNH vencida há ${absDays} dias — proibida para dirigir e sujeita a bloqueio nos apps`,
        status: 'urgent',
      };
    }
    if (daysDiff < 0) {
      return {
        message: `CNH vencida há ${absDays} dia${absDays !== 1 ? 's' : ''} — renove urgente (tolerância legal de 30 dias)`,
        status: 'urgent',
      };
    }
    if (daysDiff === 0) {
      return {
        message: 'CNH vence hoje — providencie a renovação para não perder acesso aos apps',
        status: 'urgent',
      };
    }
    if (daysDiff <= 30) {
      return {
        message: `CNH vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''} — agende a renovação com antecedência`,
        status: 'attention',
      };
    }
    return null;
  }

  const isOverdue = daysDiff < 0;
  const isDueSoon = daysDiff >= 0 && daysDiff <= 5;

  if (!isOverdue && !isDueSoon) return null;

  switch (type) {
    case 'Seguro':
      if (isOverdue) {
        return {
          message: `RISCO DE COBERTURA: Seguro vencido há ${absDays} dia${absDays !== 1 ? 's' : ''} (pode estar descoberto em caso de sinistro)`,
          status: 'urgent',
        };
      }
      if (isDueSoon) {
        return {
          message: `Seguro vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''} - evite atraso para manter a cobertura ativa`,
          status: 'attention',
        };
      }
      break;

    case 'IPVA':
      if (isOverdue) {
        return {
          message: `IPVA vencido há ${absDays} dia${absDays !== 1 ? 's' : ''} (sujeito a multa e juros)`,
          status: 'urgent',
        };
      }
      if (isDueSoon) {
        return {
          message: `Cota do IPVA vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''}`,
          status: 'attention',
        };
      }
      break;

    case 'CRLV':
    case 'CRLV / Licenciamento':
    case 'Licenciamento':
      if (isOverdue) {
        return {
          message: `CRLV/Licenciamento vencido há ${absDays} dia${absDays !== 1 ? 's' : ''} (veículo irregular para circulação)`,
          status: 'urgent',
        };
      }
      if (isDueSoon) {
        return {
          message: `CRLV/Licenciamento vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''}`,
          status: 'attention',
        };
      }
      break;

    case 'Vistoria GNV':
      if (isOverdue) {
        return {
          message: `Vistoria GNV vencida há ${absDays} dia${absDays !== 1 ? 's' : ''} (obrigatória para abastecer GNV)`,
          status: 'urgent',
        };
      }
      if (isDueSoon) {
        return {
          message: `Vistoria GNV vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''}`,
          status: 'attention',
        };
      }
      break;

    case 'DPVAT':
      if (isOverdue) {
        return {
          message: `DPVAT vencido há ${absDays} dia${absDays !== 1 ? 's' : ''}`,
          status: 'urgent',
        };
      }
      if (isDueSoon) {
        return {
          message: `DPVAT vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''}`,
          status: 'attention',
        };
      }
      break;
  }

  return null;
}

// Cross-platform confirmation helper
function confirmDelete(message: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(message));
  }
  return new Promise((resolve) => {
    Alert.alert('Confirmar exclusão', message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Excluir', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

function confirmLogout(isOnline: boolean): Promise<boolean> {
  const title = isOnline ? 'Sair da conta' : 'Você está offline';
  const message = isOnline
    ? 'Deseja sincronizar seus dados e sair da sua conta?'
    : 'Você está sem conexão com a internet.\n\nSe sair agora, seus dados locais continuarão salvos neste aparelho, mas você só conseguirá entrar novamente quando tiver internet.\n\nDeseja sair mesmo assim?';

  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(message));
  }

  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Sair da conta', style: 'destructive', onPress: () => resolve(true) },
    ]);
  });
}

export default function Dashboard() {
  const router = useRouter();
  const database = useDatabase();
  const { user, signOut } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();

  // — ALL HOOKS AT THE TOP (never after an early return) —
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [vehiclesList, setVehiclesList] = useState<Vehicle[]>([]);
  const [fuelRecordsList, setFuelRecordsList] = useState<FuelRecord[]>([]);
  const [maintenanceRecordsList, setMaintenanceRecordsList] = useState<MaintenanceRecord[]>([]);
  const [userCnhRecords, setUserCnhRecords] = useState<MaintenanceRecord[]>([]);
  const [earningsList, setEarningsList] = useState<DailyEarning[]>([]);
  const [profitMargin, setProfitMargin] = useState(80);
  const [exporting, setExporting] = useState(false);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<CsvImportResult | null>(null);
  const [lastImportBatch, setLastImportBatch] = useState<ImportBatchRecord[] | null>(null);
  const [showOdometerWarning, setShowOdometerWarning] = useState(false);
  const [pendingImportRows, setPendingImportRows] = useState<ParsedCsvRow[] | null>(null);
  const [showEarningsList, setShowEarningsList] = useState(false);
  const [referralData, setReferralData] = useState<{ code: string; total: number; active: number; proUntil: string | null } | null>(null);
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('current_month');
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState('');
  const [profitPeriod, setProfitPeriod] = useState<'current_month' | 'all_time'>('current_month');
  const [showTcoDetails, setShowTcoDetails] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // ScrollView ref for PRO badge navigation
  const scrollViewRef = useRef<ScrollView>(null);

  // Derived PRO status
  const isProActive = Boolean(referralData?.proUntil && Date.parse(referralData.proUntil) > Date.now());

  const vehiclesQuery = useMemo(
    () =>
      database.collections.get<Vehicle>('vehicles').query(
        Q.where('user_id', user?.id ?? ''),
        Q.where('deleted_at', null),
        Q.sortBy('created_at', Q.desc)
      ),
    [database, user?.id]
  );

  const fuelRecordsQuery = useMemo(() => {
    if (!selectedVehicleId) return null;
    const collection = database.collections.get<FuelRecord>('fuel_records');
    if (!collection) return null;
    return collection.query(
      Q.where('vehicle_id', selectedVehicleId),
      Q.where('deleted_at', null),
      Q.sortBy('odometer', Q.asc)
    );
  }, [database, selectedVehicleId]);

  const maintenanceRecordsQuery = useMemo(() => {
    if (!selectedVehicleId) return null;
    const collection = database.collections.get<MaintenanceRecord>('maintenance_records');
    if (!collection) return null;
    return collection.query(
      Q.where('vehicle_id', selectedVehicleId),
      Q.where('deleted_at', null),
      Q.sortBy('date', Q.desc)
    );
  }, [database, selectedVehicleId]);

  const userCnhQuery = useMemo(() => {
    if (!user?.id) return null;
    const collection = database.collections.get<MaintenanceRecord>('maintenance_records');
    if (!collection) return null;
    return collection.query(
      Q.where('user_id', user.id),
      Q.where('service_type', 'CNH'),
      Q.where('deleted_at', null),
      Q.sortBy('date', Q.desc)
    );
  }, [database, user?.id]);

  const earningsQuery = useMemo(() => {
    if (!selectedVehicleId) return null;
    const collection = database.collections.get<DailyEarning>('daily_earnings');
    if (!collection) return null;
    return collection.query(
      Q.where('vehicle_id', selectedVehicleId),
      Q.where('deleted_at', null),
      Q.sortBy('date', Q.desc)
    );
  }, [database, selectedVehicleId]);

  const selectedVehicle = useMemo(
    () => vehiclesList.find((v: Vehicle) => v.id === selectedVehicleId) ?? null,
    [vehiclesList, selectedVehicleId]
  );

  const endOfToday = getEndOfTodayTimestamp();

  const realizedMaintenanceRecords = useMemo(
    () => (maintenanceRecordsList || []).filter((r: MaintenanceRecord) => toTimestamp(r.date) <= endOfToday),
    [maintenanceRecordsList, endOfToday]
  );

  // Current month filtered data
  const currentMonthFuelRecords = useMemo(
    () => (fuelRecordsList || []).filter((r: FuelRecord) => isInCurrentMonth(r.date)),
    [fuelRecordsList]
  );
  const currentMonthMaintenanceRecords = useMemo(
    () => (realizedMaintenanceRecords || []).filter((r: MaintenanceRecord) => isInCurrentMonth(r.date)),
    [realizedMaintenanceRecords]
  );
  const currentMonthEarnings = useMemo(
    () => (earningsList || []).filter((r: DailyEarning) => isInCurrentMonth(r.date)),
    [earningsList]
  );

  const currentMonthSpending = useMemo(() => {
    const fuelThisMonth = currentMonthFuelRecords.reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
    const maintenanceThisMonth = currentMonthMaintenanceRecords.reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    return fuelThisMonth + maintenanceThisMonth;
  }, [currentMonthFuelRecords, currentMonthMaintenanceRecords]);

  const currentMonthKm = useMemo(() => {
    return currentMonthEarnings.reduce((sum: number, r: DailyEarning) => sum + (r.kmDriven || 0), 0);
  }, [currentMonthEarnings]);

  const currentMonthFuelCost = useMemo(() => {
    return currentMonthFuelRecords.reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
  }, [currentMonthFuelRecords]);

  const currentMonthMaintenanceCost = useMemo(() => {
    return currentMonthMaintenanceRecords.reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
  }, [currentMonthMaintenanceRecords]);

  // All-time data
  const allTimeFuelCost = useMemo(() => {
    return (fuelRecordsList || []).reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
  }, [fuelRecordsList]);

  const allTimeMaintenanceCost = useMemo(() => {
    return (realizedMaintenanceRecords || []).reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
  }, [realizedMaintenanceRecords]);

  const allTimeKm = useMemo(() => {
    return (earningsList || []).reduce((sum: number, r: DailyEarning) => sum + (r.kmDriven || 0), 0);
  }, [earningsList]);

  // TCO Engine calculations
  const currentMonthTco = useMemo((): RealisticTcoBreakdown | null => {
    if (!selectedVehicle) return null;
    return calculateRealisticTco({
      vehicle: {
        brand: selectedVehicle.brand || null,
        model: selectedVehicle.model || null,
        year: selectedVehicle.year || null,
        fuelType: selectedVehicle.fuelType || null,
        plate: selectedVehicle.plate || null,
        fipeValue: (selectedVehicle as any).fipeValue ?? null,
        fipeSource: (selectedVehicle as any).fipeSource ?? null,
      },
      periodKm: currentMonthKm,
      periodFuelCost: currentMonthFuelCost,
      periodMaintenanceCost: currentMonthMaintenanceCost,
    });
  }, [selectedVehicle, currentMonthKm, currentMonthFuelCost, currentMonthMaintenanceCost]);

  const allTimeTco = useMemo((): RealisticTcoBreakdown | null => {
    if (!selectedVehicle) return null;
    return calculateRealisticTco({
      vehicle: {
        brand: selectedVehicle.brand || null,
        model: selectedVehicle.model || null,
        year: selectedVehicle.year || null,
        fuelType: selectedVehicle.fuelType || null,
        plate: selectedVehicle.plate || null,
        fipeValue: (selectedVehicle as any).fipeValue ?? null,
        fipeSource: (selectedVehicle as any).fipeSource ?? null,
      },
      periodKm: allTimeKm,
      periodFuelCost: allTimeFuelCost,
      periodMaintenanceCost: allTimeMaintenanceCost,
    });
  }, [selectedVehicle, allTimeKm, allTimeFuelCost, allTimeMaintenanceCost]);

  const costPerKm = useMemo(() => {
    const records = fuelRecordsList || [];
    if (records.length < 2) return null;
    const odometers = records.map((r: FuelRecord) => r.odometer || 0);
    const minOdo = Math.min(...odometers);
    const maxOdo = Math.max(...odometers);
    const distance = maxOdo - minOdo;
    if (distance <= 0) return null;

    const fuelInRange = records
      .filter((r: FuelRecord) => (r.odometer || 0) >= minOdo && (r.odometer || 0) <= maxOdo)
      .reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
    const maintenanceInRange = (realizedMaintenanceRecords || [])
      .filter((r: MaintenanceRecord) => (r.odometer || 0) >= minOdo && (r.odometer || 0) <= maxOdo)
      .reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    const totalCost = fuelInRange + maintenanceInRange;

    return totalCost / distance;
  }, [fuelRecordsList, realizedMaintenanceRecords]);

  const consumptionByType = useMemo(() => {
    const records = fuelRecordsList || [];
    if (records.length < 2) return { liquid: null, gnv: null, electric: null };

    const liquidDeltas: number[] = [];
    const liquidLiters: number[] = [];
    const gnvDeltas: number[] = [];
    const gnvLiters: number[] = [];
    const electricDeltas: number[] = [];
    const electricKwh: number[] = [];

    for (let i = 1; i < records.length; i++) {
      const prev = records[i - 1];
      const curr = records[i];
      const deltaKm = (curr.odometer || 0) - (prev.odometer || 0);
      if (deltaKm <= 0) continue;

      if (FUEL_TYPES_LIQUID.includes(prev.fuelType) && prev.isFullTank) {
        liquidDeltas.push(deltaKm);
        liquidLiters.push(prev.liters || 0);
      } else if (FUEL_TYPES_GNV.includes(prev.fuelType) && prev.isFullTank) {
        gnvDeltas.push(deltaKm);
        gnvLiters.push(prev.liters || 0);
      } else if (FUEL_TYPES_ELECTRIC.includes(prev.fuelType) && prev.isFullTank) {
        electricDeltas.push(deltaKm);
        electricKwh.push(prev.liters || 0);
      }
    }

    const calcAvg = (deltas: number[], volumes: number[]) => {
      if (deltas.length === 0) return null;
      const totalKm = deltas.reduce((a, b) => a + b, 0);
      const totalVol = volumes.reduce((a, b) => a + b, 0);
      return totalVol > 0 ? totalKm / totalVol : null;
    };

    return {
      liquid: calcAvg(liquidDeltas, liquidLiters),
      gnv: calcAvg(gnvDeltas, gnvLiters),
      electric: calcAvg(electricDeltas, electricKwh),
    };
  }, [fuelRecordsList]);

  const nextMaintenance = useMemo(() => {
    if (!selectedVehicle) return null;
    const currentOdo = selectedVehicle.currentOdometer || 0;
    const withDue = (maintenanceRecordsList || []).filter((r: MaintenanceRecord) => isValidDueOdometer(r.nextDueOdometer));
    if (withDue.length === 0) return null;

    let closest = withDue[0];
    let minDiff = (closest.nextDueOdometer || 0) - currentOdo;

    for (const m of withDue) {
      const diff = (m.nextDueOdometer || 0) - currentOdo;
      if (diff >= 0) {
        if (minDiff < 0 || diff < minDiff) {
          minDiff = diff;
          closest = m;
        }
      } else if (minDiff < 0 && diff > minDiff) {
        minDiff = diff;
        closest = m;
      }
    }

    return {
      record: closest,
      kmDiff: minDiff,
    };
  }, [maintenanceRecordsList, selectedVehicle]);

  const maintenanceAlerts = useMemo(() => {
    if (!selectedVehicle || (!maintenanceRecordsList.length && !userCnhRecords.length)) return [];

    const seenIds = new Set<string>();
    const combinedRecords: MaintenanceRecord[] = [];
    for (const r of [...maintenanceRecordsList, ...userCnhRecords]) {
      if (seenIds.has(r.id)) continue;
      seenIds.add(r.id);
      combinedRecords.push(r);
    }

    const currentOdo = selectedVehicle.currentOdometer || 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const latestByType = new Map<string, MaintenanceRecord>();
    const isDocAlertType = (t: string) => isCriticalDocumentType(t) || t === 'CNH';
    const isPaidRecord = (r: MaintenanceRecord) => (r.notes || '').includes('[PAGO]');
    const isSecondaryInstallment = (r: MaintenanceRecord) =>
      /^(?:Cota|Parcela)\s+(?!1\/)\d+\/\d+/i.test((r.description || '').trim());

    for (const record of combinedRecords) {
      const type = record.serviceType || 'Manutenção';
      if (isDocAlertType(type)) {
        if (isPaidRecord(record)) continue;
        const existing = latestByType.get(type);
        if (!existing) {
          latestByType.set(type, record);
        } else if (
          isValidDueDate(record.nextDueDate) &&
          (!isValidDueDate(existing.nextDueDate) ||
            new Date(record.nextDueDate) < new Date(existing.nextDueDate))
        ) {
          latestByType.set(type, record);
        }
      } else {
        if (isSecondaryInstallment(record) && (record.odometer || 0) === 0) continue;
        const existing = latestByType.get(type);
        if (!existing || new Date(record.date) > new Date(existing.date)) {
          latestByType.set(type, record);
        }
      }
    }

    const alerts: Array<{
      type: string;
      label: string;
      description?: string;
      status: 'urgent' | 'attention' | 'ok';
      message: string;
      kmDiff?: number;
      daysDiff?: number;
      isCriticalDocument?: boolean;
    }> = [];

    for (const [type, record] of latestByType.entries()) {
      let hasAlert = false;
      let kmStatus: 'urgent' | 'attention' | 'ok' = 'ok';
      let dateStatus: 'urgent' | 'attention' | 'ok' = 'ok';
      let kmMessage = '';
      let dateMessage = '';
      let kmDiff: number | undefined;
      let daysDiff: number | undefined;

      if (isValidDueOdometer(record.nextDueOdometer)) {
        kmDiff = (record.nextDueOdometer || 0) - currentOdo;
        if (kmDiff <= 0) {
          kmStatus = 'urgent';
          kmMessage = `Vencido há ${formatNumber(Math.abs(kmDiff))} km`;
          hasAlert = true;
        } else if (kmDiff <= 1000) {
          kmStatus = 'attention';
          kmMessage = `Faltam ${formatNumber(kmDiff)} km`;
          hasAlert = true;
        }
      }

      if (!isPaidRecord(record) && isValidDueDate(record.nextDueDate)) {
        const dueDate = new Date(record.nextDueDate);
        daysDiff = daysUntil(dueDate);
        if (daysDiff <= 0) {
          dateStatus = 'urgent';
          dateMessage = `Vencido há ${Math.abs(daysDiff)} dia${Math.abs(daysDiff) !== 1 ? 's' : ''}`;
          hasAlert = true;
        } else if (daysDiff <= 30) {
          dateStatus = 'attention';
          dateMessage = `Vence em ${daysDiff} dia${daysDiff !== 1 ? 's' : ''}`;
          hasAlert = true;
        }
      }

      let criticalAlert = null;
      let criticalDaysDiff: number | undefined;
      if (!isPaidRecord(record) && isValidDueDate(record.nextDueDate)) {
        const dueDate = new Date(record.nextDueDate);
        criticalDaysDiff = daysUntil(dueDate);
        criticalAlert = getCriticalDocumentAlert(type, criticalDaysDiff);
      }

      if (criticalAlert) {
        alerts.push({
          type,
          label: type,
          description: record.description || undefined,
          status: criticalAlert.status,
          message: criticalAlert.message,
          kmDiff,
          daysDiff: criticalDaysDiff,
          isCriticalDocument: true,
        });
        continue;
      }

      if (hasAlert) {
        const overallStatus = kmStatus === 'urgent' || dateStatus === 'urgent' ? 'urgent' : 'attention';
        const messages = [kmMessage, dateMessage].filter(Boolean);
        alerts.push({
          type,
          label: type,
          description: record.description || undefined,
          status: overallStatus,
          message: messages.join(' • '),
          kmDiff,
          daysDiff,
          isCriticalDocument: false,
        });
      }
    }

    return alerts.sort((a, b) => {
      if (a.isCriticalDocument && a.status === 'urgent' && (!b.isCriticalDocument || b.status !== 'urgent')) return -1;
      if (b.isCriticalDocument && b.status === 'urgent' && (!a.isCriticalDocument || a.status !== 'urgent')) return 1;

      if (a.status === 'urgent' && b.status !== 'urgent') return -1;
      if (a.status !== 'urgent' && b.status === 'urgent') return 1;

      const aVal = a.kmDiff ?? a.daysDiff ?? Infinity;
      const bVal = b.kmDiff ?? b.daysDiff ?? Infinity;
      return aVal - bVal;
    });
  }, [maintenanceRecordsList, userCnhRecords, selectedVehicle]);

  const chartData = useMemo(() => {
    const fuel = currentMonthFuelRecords.reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
    const maintenance = currentMonthMaintenanceRecords.reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    const total = fuel + maintenance;
    if (total === 0) return { fuel: 0, maintenance: 0, fuelPct: 0, maintenancePct: 0 };
    return {
      fuel,
      maintenance,
      fuelPct: (fuel / total) * 100,
      maintenancePct: (maintenance / total) * 100,
    };
  }, [currentMonthFuelRecords, currentMonthMaintenanceRecords]);

  const tcoData = useMemo(() => {
    if (!selectedVehicle) return null;

    const catalogTco = findVehicleTco(
      selectedVehicle.brand || undefined,
      selectedVehicle.model || undefined,
      selectedVehicle.fuelType || undefined
    ) || 0;

    const realTco = costPerKm;
    const tcoEstimado = realTco !== null ? Math.max(realTco, catalogTco) : catalogTco;
    const minRatePerKm = tcoEstimado * (1 + profitMargin / 100);

    return {
      tcoEstimado,
      minRatePerKm,
      catalogTco,
      realTco,
    };
  }, [selectedVehicle, costPerKm, profitMargin]);

  const currentMonthProfit = useMemo(() => {
    const earningsThisMonth = currentMonthEarnings.reduce((sum: number, r: DailyEarning) => sum + (r.amount || 0), 0);

    const spendingThisMonth = currentMonthSpending;

    let suggestedReserve = 0;
    let reservePerKm = 0;
    if (currentMonthTco && currentMonthKm > 0) {
      reservePerKm = currentMonthTco.totalTcoPerKm;
      suggestedReserve = currentMonthTco.suggestedReserveTotal;
    }

    const netProfit = earningsThisMonth - spendingThisMonth - suggestedReserve;

    return {
      earnings: earningsThisMonth,
      spending: spendingThisMonth,
      netProfit,
      kmDriven: currentMonthKm,
      suggestedReserve,
      reservePerKm,
    };
  }, [currentMonthEarnings, currentMonthSpending, currentMonthKm, currentMonthTco]);

  const totalProfit = useMemo(() => {
    const totalEarnings = (earningsList || []).reduce((sum: number, r: DailyEarning) => sum + (r.amount || 0), 0);
    const totalKmDriven = allTimeKm;

    const totalFuel = allTimeFuelCost;
    const totalMaintenance = allTimeMaintenanceCost;
    const totalSpending = totalFuel + totalMaintenance;

    let suggestedReserve = 0;
    let reservePerKm = 0;
    if (allTimeTco && totalKmDriven > 0) {
      reservePerKm = allTimeTco.totalTcoPerKm;
      suggestedReserve = allTimeTco.suggestedReserveTotal;
    }

    const netProfit = totalEarnings - totalSpending - suggestedReserve;

    return {
      earnings: totalEarnings,
      spending: totalSpending,
      netProfit,
      kmDriven: totalKmDriven,
      suggestedReserve,
      reservePerKm,
    };
  }, [earningsList, allTimeFuelCost, allTimeMaintenanceCost, allTimeKm, allTimeTco]);

  const activeProfit = profitPeriod === 'current_month' ? currentMonthProfit : totalProfit;
  const activeTco = profitPeriod === 'current_month' ? currentMonthTco : allTimeTco;

  // Load last import batch from AsyncStorage on mount
  useEffect(() => {
    const loadLastImportBatch = async () => {
      try {
        const stored = await AsyncStorage.getItem(UNDO_BATCH_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setLastImportBatch(parsed);
          }
        }
      } catch (error) {
        console.warn('Failed to load last import batch:', error);
      }
    };
    loadLastImportBatch();
  }, []);

  // Save last import batch to AsyncStorage
  const saveLastImportBatch = async (batch: ImportBatchRecord[] | null) => {
    try {
      if (batch && batch.length > 0) {
        await AsyncStorage.setItem(UNDO_BATCH_STORAGE_KEY, JSON.stringify(batch));
      } else {
        await AsyncStorage.removeItem(UNDO_BATCH_STORAGE_KEY);
      }
    } catch (error) {
      console.warn('Failed to save last import batch:', error);
    }
  };

  // Fetch referral data
  const fetchReferralData = useCallback(async () => {
    if (!user?.id) return;

    // Load from local cache first
    try {
      const cached = await AsyncStorage.getItem(`@manutcar_referral_${user.id}`);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.code) {
          setReferralData({
            code: parsed.code,
            total: Number(parsed.total || 0),
            active: Number(parsed.active || 0),
            proUntil: parsed.proUntil || null,
          });
        }
      }
    } catch (error) {
      console.warn('Failed to load referral cache:', error);
    }

    // Fetch fresh data if online
    if (isOnline) {
      try {
        const { data, error } = await supabase.rpc('get_my_referral_summary');
        if (!error && Array.isArray(data) && data.length > 0) {
          const row = data[0];
          const fresh = {
            code: row.referral_code,
            total: Number(row.total_referrals || 0),
            active: Number(row.active_referrals || 0),
            proUntil: row.pro_until || null,
          };
          setReferralData(fresh);
          try {
            await AsyncStorage.setItem(`@manutcar_referral_${user.id}`, JSON.stringify(fresh));
          } catch (e) {
            console.warn('Failed to save referral cache:', e);
          }
        }
      } catch (error) {
        console.warn('Failed to fetch referral data:', error);
      }
    }
  }, [user?.id, isOnline]);

  useEffect(() => {
    fetchReferralData();
  }, [fetchReferralData]);

  // Refresh pro status from Supabase profile
  const refreshProStatus = useCallback(async () => {
    if (!user?.id) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('pro_until')
        .eq('id', user.id)
        .single();

      if (!error && data) {
        const proUntil = data.pro_until;
        setReferralData(prev => {
          if (!prev) return null;
          const updated = { ...prev, proUntil };
          try {
            AsyncStorage.setItem(`@manutcar_referral_${user.id}`, JSON.stringify(updated));
          } catch (e) {
            console.warn('Failed to save referral cache:', e);
          }
          return updated;
        });
      }
    } catch (error) {
      console.warn('Failed to refresh pro status:', error);
    }
  }, [user?.id]);

  // Handle app foreground / window focus to refresh pro status
  useEffect(() => {
    if (Platform.OS === 'web') {
      const handleFocus = () => {
        refreshProStatus();
      };
      const handleVisibilityChange = () => {
        if (!document.hidden) {
          refreshProStatus();
        }
      };

      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleVisibilityChange);

      return () => {
        window.removeEventListener('focus', handleFocus);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      };
    } else {
      const subscription = AppState.addEventListener('change', (nextAppState) => {
        if (nextAppState === 'active') {
          refreshProStatus();
        }
      });

      return () => {
        subscription.remove();
      };
    }
  }, [refreshProStatus]);

  // Handle checkout=success on web
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('checkout') === 'success') {
        // Force refresh pro status
        refreshProStatus().then(() => {
          // Show success alert
          Alert.alert(
            'Plano Pro Ativado! 🎉',
            'Sua assinatura foi confirmada. Agora você tem acesso a relatórios avançados, veículos ilimitados e backup na nuvem.',
            [{ text: 'OK' }]
          );
        });

        // Clean the query param without reload
        const url = new URL(window.location.href);
        url.searchParams.delete('checkout');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [refreshProStatus]);

  // Subscribe to WatermelonDB collection changes for reactive updates
  useEffect(() => {
    const subscription = database.withChangesForTables([
      'vehicles',
      'fuel_records',
      'maintenance_records',
      'daily_earnings',
    ]).subscribe(() => {
      // Trigger re-render by updating a dummy state or just let the subscriptions handle it
      // The individual query subscriptions will update their respective lists
    });
    return () => subscription.unsubscribe();
  }, [database]);

  // Re-fetch on screen focus
  useFocusEffect(
    useCallback(() => {
      // The reactive subscriptions will automatically update when focus returns
      // This ensures we're in sync after background/foreground transitions
    }, [])
  );

  useEffect(() => {
    const subscription = vehiclesQuery.observeWithColumns([
      'id', 'name', 'brand', 'model', 'plate', 'current_odometer', 'fuel_type'
    ]).subscribe(setVehiclesList);
    return () => subscription.unsubscribe();
  }, [vehiclesQuery]);

  useEffect(() => {
    if (vehiclesList.length === 0) {
      setSelectedVehicleId(null);
    } else if (!selectedVehicleId || !vehiclesList.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(vehiclesList[0].id);
    }
  }, [vehiclesList, selectedVehicleId]);

  useEffect(() => {
    if (!fuelRecordsQuery) {
      setFuelRecordsList([]);
      return;
    }
    const subscription = fuelRecordsQuery.observeWithColumns([
      'id', 'date', 'odometer', 'liters', 'price_per_liter', 'total_cost', 'fuel_type', 'is_full_tank', 'station_name'
    ]).subscribe(setFuelRecordsList);
    return () => subscription.unsubscribe();
  }, [fuelRecordsQuery]);

  useEffect(() => {
    if (!maintenanceRecordsQuery) {
      setMaintenanceRecordsList([]);
      return;
    }
    const subscription = maintenanceRecordsQuery.observeWithColumns([
      'id', 'date', 'odometer', 'cost', 'next_due_odometer', 'next_due_date', 'service_type', 'description', 'notes'
    ]).subscribe(setMaintenanceRecordsList);
    return () => subscription.unsubscribe();
  }, [maintenanceRecordsQuery]);

  useEffect(() => {
    if (!userCnhQuery) {
      setUserCnhRecords([]);
      return;
    }
    const subscription = userCnhQuery.observeWithColumns([
      'id', 'date', 'next_due_date', 'service_type', 'description', 'notes'
    ]).subscribe(setUserCnhRecords);
    return () => subscription.unsubscribe();
  }, [userCnhQuery]);

  useEffect(() => {
    if (!earningsQuery) {
      setEarningsList([]);
      return;
    }
    const subscription = earningsQuery.observeWithColumns([
      'id', 'platform', 'amount', 'km_driven', 'date', 'created_at'
    ]).subscribe(setEarningsList);
    return () => subscription.unsubscribe();
  }, [earningsQuery]);

  const handleSync = async () => {
    await syncNow();
  };

  const handleVehicleSelect = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
  };

  const handleAddVehicle = () => {
    router.push('/(app)/(tabs)/vehicles');
  };

  const handleExportCsv = async () => {
    if (!selectedVehicle) return;

    const hasData = (fuelRecordsList?.length || 0) > 0 || (maintenanceRecordsList?.length || 0) > 0 || (earningsList?.length || 0) > 0;
    if (!hasData) {
      Alert.alert(
        'Nenhum dado para exportar',
        'Este veículo não possui abastecimentos, manutenções nem ganhos cadastrados.',
        [{ text: 'OK' }]
      );
      return;
    }

    setExporting(true);
    try {
      await exportToCsv({
        vehicle: selectedVehicle,
        fuelRecords: fuelRecordsList || [],
        maintenanceRecords: maintenanceRecordsList || [],
        dailyEarnings: earningsList || [],
      });
    } catch (error) {
      console.error('Erro ao exportar CSV:', error);
      Alert.alert('Erro', 'Não foi possível exportar a planilha. Tente novamente.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const baseOdometer = selectedVehicle?.currentOdometer || 0;
    const content = getCsvTemplateContent(baseOdometer);
    const filename = 'modelo_manutcar.csv';

    if (Platform.OS === 'web') {
      const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } else {
      Alert.alert(
        'Modelo CSV',
        'No aplicativo móvel, copie o conteúdo abaixo e salve como "modelo_manutcar.csv" no seu dispositivo:\n\n' + content,
        [
          { text: 'Copiar', onPress: () => {
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              navigator.clipboard.writeText(content);
            }
          }},
          { text: 'OK' }
        ]
      );
    }
  };

  const handleImportCsv = () => {
    if (!selectedVehicle) {
      Alert.alert(
        'Nenhum veículo selecionado',
        'Cadastre e selecione um veículo na aba Garagem antes de importar dados.',
        [{ text: 'OK' }]
      );
      return;
    }

    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.csv,text/csv';
      input.style.display = 'none';
      input.onchange = (event) => {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (file) {
          file.text().then(processCsvText).catch(() => {
            Alert.alert('Erro', 'Não foi possível ler o arquivo.');
          });
        }
        document.body.removeChild(input);
      };
      document.body.appendChild(input);
      input.click();
    } else {
      setImportText('');
      setImportResult(null);
      setImportModalVisible(true);
    }
  };

  const checkOdometerMismatch = (rows: ParsedCsvRow[], currentOdometer: number): boolean => {
    if (currentOdometer <= 0) return false;
    
    for (const row of rows) {
      if (row.odometer !== undefined && row.odometer !== null) {
        const diff = Math.abs(row.odometer - currentOdometer);
        if (diff > 10000) {
          return true;
        }
      }
    }
    return false;
  };

  const processCsvText = async (text: string) => {
    if (!selectedVehicle || !user) return;

    const result = parseManutCarCsv(text);
    setImportResult(result);
    
    if (result.validRows.length === 0) {
      Alert.alert(
        'Nenhum dado válido',
        result.errors.slice(0, 5).join('\n') || 'O arquivo não contém linhas válidas para importação.',
        [{ text: 'OK' }]
      );
      return;
    }

    // Check for odometer mismatch
    const currentOdometer = selectedVehicle.currentOdometer || 0;
    const hasMismatch = checkOdometerMismatch(result.validRows, currentOdometer);
    
    if (hasMismatch) {
      setPendingImportRows(result.validRows);
      setShowOdometerWarning(true);
      return;
    }

    await performImport(result.validRows, result);
  };

  const performImport = async (rows: ParsedCsvRow[], importResult: CsvImportResult) => {
    if (!selectedVehicle || !user) return;

    setImporting(true);
    try {
      const newBatch: ImportBatchRecord[] = [];
      const farFutureDate = new Date('2099-12-31');

      await database.write(async () => {
        const userId = user.id;
        const vehicleId = selectedVehicle.id;

        for (const row of rows) {
          const date = new Date(row.date);
          
          if (row.type === 'fuel') {
            const liters = row.liters ?? 0;
            const totalCost = row.totalCost ?? 0;
            const pricePerLiter = liters > 0 ? totalCost / liters : 0;
            
            const record = await database.collections.get<FuelRecord>('fuel_records').create((record) => {
              record.userId = userId;
              record.vehicleId = vehicleId;
              record.date = date;
              record.odometer = row.odometer ?? 0;
              record.liters = liters;
              record.pricePerLiter = pricePerLiter;
              record.totalCost = totalCost;
              record.fuelType = row.fuelType ?? 'Gasolina';
              record.isFullTank = true;
              record.stationName = row.stationName ?? null;
              record.notes = '';
            });
            newBatch.push({ id: record.id, table: 'fuel_records' });
          } else if (row.type === 'maintenance') {
            const record = await database.collections.get<MaintenanceRecord>('maintenance_records').create((record) => {
              record.userId = userId;
              record.vehicleId = vehicleId;
              record.date = date;
              record.odometer = row.odometer ?? 0;
              record.serviceType = row.category ?? 'Revisao';
              record.description = row.description ?? '';
              record.cost = row.totalCost ?? 0;
              record.workshopName = '';
              record.nextDueOdometer = 0;
              record.nextDueDate = farFutureDate;
              record.notes = '';
            });
            newBatch.push({ id: record.id, table: 'maintenance_records' });
          } else if (row.type === 'earning') {
            const record = await database.collections.get<DailyEarning>('daily_earnings').create((record) => {
              record.userId = userId;
              record.vehicleId = vehicleId;
              record.platform = row.category ?? 'Outros';
              record.amount = row.grossAmount ?? 0;
              record.kmDriven = row.kmDriven ?? 0;
              record.date = date;
              record.notes = row.description ?? '';
            });
            newBatch.push({ id: record.id, table: 'daily_earnings' });
          }
        }
      });

      // Save the import batch for undo functionality
      setLastImportBatch(newBatch);
      await saveLastImportBatch(newBatch);

      const errorCount = importResult.errors.length;
      Alert.alert(
        'Importação concluída',
        `${rows.length} registro${rows.length !== 1 ? 's' : ''} importado${rows.length !== 1 ? 's' : ''} com sucesso.${errorCount > 0 ? `\n${errorCount} linha${errorCount !== 1 ? 's' : ''} ignorada${errorCount !== 1 ? 's' : ''} com erro.` : ''}`,
        [{ text: 'OK' }]
      );

      // Trigger sync after import
      if (isOnline) {
        await syncNow();
      }

      if (Platform.OS !== 'web') {
        setImportModalVisible(false);
        setImportText('');
        setImportResult(null);
      }
    } catch (error) {
      console.error('Erro ao importar CSV:', error);
      Alert.alert('Erro', 'Não foi possível importar os dados. Verifique o formato do arquivo.');
    } finally {
      setImporting(false);
      setPendingImportRows(null);
    }
  };

  const handleConfirmImportDespiteMismatch = async () => {
    setShowOdometerWarning(false);
    if (pendingImportRows && importResult) {
      await performImport(pendingImportRows, importResult);
    }
  };

  const handleCancelImport = () => {
    setShowOdometerWarning(false);
    setPendingImportRows(null);
  };

  const handleUndoImport = async () => {
    if (!selectedVehicle) return;

    // If there's a recent import batch, use it
    if (lastImportBatch && lastImportBatch.length > 0) {
      const confirmed = await confirmDelete(
        `Tem certeza que deseja desfazer a última importação? ${lastImportBatch.length} registro${lastImportBatch.length !== 1 ? 's' : ''} será${lastImportBatch.length !== 1 ? 'o' : ''} removido${lastImportBatch.length !== 1 ? 's' : ''}.`
      );
      if (!confirmed) return;

      try {
        await database.write(async () => {
          for (const batchRecord of lastImportBatch) {
            const collection = database.collections.get(batchRecord.table);
            const record = await collection.find(batchRecord.id);
            await record.markAsDeleted();
          }
        });

        // Clear the undo batch
        setLastImportBatch(null);
        await saveLastImportBatch(null);

        // Trigger sync after undo
        if (isOnline) {
          await syncNow();
        }

        Alert.alert('Importação desfeita', 'Os registros importados foram removidos com sucesso.');
      } catch (error) {
        console.error('Erro ao desfazer importação:', error);
        Alert.alert('Erro', 'Não foi possível desfazer a importação. Tente novamente.');
      }
      return;
    }

    // Fallback: find the single most recent record across all three tables for the active vehicle
    try {
      const fuelCollection = database.collections.get<FuelRecord>('fuel_records');
      const maintenanceCollection = database.collections.get<MaintenanceRecord>('maintenance_records');
      const earningsCollection = database.collections.get<DailyEarning>('daily_earnings');

      const [latestFuel, latestMaintenance, latestEarning] = await Promise.all([
        fuelCollection.query(
          Q.where('vehicle_id', selectedVehicle.id),
          Q.where('deleted_at', null),
          Q.sortBy('created_at', Q.desc),
          Q.take(1)
        ).fetch(),
        maintenanceCollection.query(
          Q.where('vehicle_id', selectedVehicle.id),
          Q.where('deleted_at', null),
          Q.sortBy('created_at', Q.desc),
          Q.take(1)
        ).fetch(),
        earningsCollection.query(
          Q.where('vehicle_id', selectedVehicle.id),
          Q.where('deleted_at', null),
          Q.sortBy('created_at', Q.desc),
          Q.take(1)
        ).fetch(),
      ]);

      const candidates: Array<{ record: any; type: string; table: string }> = [];
      if (latestFuel.length > 0) candidates.push({ record: latestFuel[0], type: 'Abastecimento', table: 'fuel_records' });
      if (latestMaintenance.length > 0) candidates.push({ record: latestMaintenance[0], type: 'Manutenção', table: 'maintenance_records' });
      if (latestEarning.length > 0) candidates.push({ record: latestEarning[0], type: 'Ganho', table: 'daily_earnings' });

      if (candidates.length === 0) {
        Alert.alert('Nada para desfazer', 'Não há registros para este veículo.');
        return;
      }

      // Find the most recent by created_at
      const mostRecent = candidates.reduce((latest, current) => {
        const latestTime = toTimestamp(latest.record.createdAt);
        const currentTime = toTimestamp(current.record.createdAt);
        return currentTime > latestTime ? current : latest;
      });

      const record = mostRecent.record;
      const type = mostRecent.type;
      const table = mostRecent.table;

      let detailMessage = '';
      if (type === 'Abastecimento') {
        detailMessage = `${type} de ${formatCurrency(record.totalCost || 0)} em ${new Date(record.date).toLocaleDateString('pt-BR')}`;
      } else if (type === 'Manutenção') {
        detailMessage = `${type} de ${formatCurrency(record.cost || 0)} em ${new Date(record.date).toLocaleDateString('pt-BR')}`;
      } else if (type === 'Ganho') {
        detailMessage = `${type} de ${formatCurrency(record.amount || 0)} em ${new Date(record.date).toLocaleDateString('pt-BR')}`;
      }

      const confirmed = await confirmDelete(`Desfazer o último registro?\n\n${detailMessage}`);
      if (!confirmed) return;

      await database.write(async () => {
        const collection = database.collections.get(table);
        const recordToDelete = await collection.find(record.id);
        await recordToDelete.markAsDeleted();
      });

      if (isOnline) {
        await syncNow();
      }

      Alert.alert('Registro removido', 'O último registro foi desfeito com sucesso.');
    } catch (error) {
      console.error('Erro ao desfazer último registro:', error);
      Alert.alert('Erro', 'Não foi possível desfazer o último registro. Tente novamente.');
    }
  };

  const handleDeleteEarning = async (earning: DailyEarning) => {
    const confirmed = await confirmDelete(
      `Excluir este ganho?\n\n${earning.platform || 'App'} - ${formatCurrency(earning.amount || 0)} em ${new Date(earning.date).toLocaleDateString('pt-BR')}`
    );
    if (!confirmed) return;

    try {
      await database.write(async () => {
        await earning.markAsDeleted();
      });

      if (isOnline) {
        await syncNow();
      }

      // Optimistic update - remove from local list immediately
      setEarningsList(prev => prev.filter(e => e.id !== earning.id));
    } catch (error) {
      console.error('Erro ao excluir ganho:', error);
      Alert.alert('Erro', 'Não foi possível excluir o ganho. Tente novamente.');
    }
  };

  const handleImportTextChange = (text: string) => {
    setImportText(text);
    if (text.trim()) {
      const result = parseManutCarCsv(text);
      setImportResult(result);
    } else {
      setImportResult(null);
    }
  };

  const handleShareReferral = async () => {
    if (!referralData?.code) return;

    const shareUrl = `https://manutcarv3.vercel.app?ref=${referralData.code}`;
    const message = `Controle seus abastecimentos, manutenções e lucro real na rua com o ManutCar! Cadastre-se pelo meu link: ${shareUrl}`;

    try {
      await Share.share({ message, url: shareUrl });
    } catch (error) {
      // Fallback for desktop browsers without Web Share API
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(shareUrl);
          Alert.alert('Link copiado!', 'Envie o link de indicação para seu amigo motorista.');
        }
      } catch (clipboardError) {
        console.warn('Failed to copy to clipboard:', clipboardError);
        Alert.alert('Erro', 'Não foi possível compartilhar ou copiar o link.');
      }
    }
  };

  const profitMarginOptions = [50, 80, 100];

  // Advanced Reports handlers
  const handleGenerateAdvancedReport = async (format: 'pdf' | 'csv') => {
    if (!selectedVehicle) {
      Alert.alert('Nenhum veículo selecionado', 'Selecione um veículo na aba Garagem para gerar o relatório.');
      return;
    }

    if (!isProActive) {
      setUpgradeReason('Desbloqueie Relatórios Avançados em PDF e Planilha Contador');
      setShowUpgradeModal(true);
      return;
    }

    setIsGeneratingReport(true);
    try {
      const input = {
        period: reportPeriod,
        selectedVehicle: selectedVehicle ? {
          id: selectedVehicle.id,
          name: selectedVehicle.name,
          brand: selectedVehicle.brand,
          model: selectedVehicle.model,
          year: selectedVehicle.year,
          plate: selectedVehicle.plate,
          currentOdometer: selectedVehicle.currentOdometer,
          fuelType: selectedVehicle.fuelType,
        } : null,
        vehicles: vehiclesList.map(v => ({
          id: v.id,
          name: v.name,
          brand: v.brand,
          model: v.model,
          year: v.year,
          plate: v.plate,
          currentOdometer: v.currentOdometer,
          fuelType: v.fuelType,
        })),
        fuels: fuelRecordsList.map(r => ({
          id: r.id,
          vehicleId: r.vehicleId,
          date: r.date,
          odometer: r.odometer,
          liters: r.liters,
          pricePerLiter: r.pricePerLiter,
          totalCost: r.totalCost,
          fuelType: r.fuelType,
          stationName: r.stationName ?? undefined,
          deletedAt: r.deletedAt,
        })),
        maintenances: maintenanceRecordsList.map(r => ({
          id: r.id,
          vehicleId: r.vehicleId,
          date: r.date,
          odometer: r.odometer,
          serviceType: r.serviceType,
          description: r.description,
          cost: r.cost,
          workshopName: r.workshopName,
          deletedAt: r.deletedAt,
        })),
        earnings: earningsList.map(r => ({
          id: r.id,
          vehicleId: r.vehicleId,
          platform: r.platform,
          amount: r.amount,
          kmDriven: r.kmDriven,
          date: r.date,
          notes: r.notes,
          deletedAt: r.deletedAt,
        })),
      };

      if (format === 'pdf') {
        await exportAdvancedReportPdf(input);
      } else {
        await exportAdvancedReportCsv(input);
      }
    } catch (error) {
      console.error('Erro ao gerar relatório avançado:', error);
      Alert.alert('Erro', 'Não foi possível gerar o relatório. Tente novamente.');
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;

    const onlineNow =
      isOnline &&
      (Platform.OS !== 'web' || typeof navigator === 'undefined' || navigator.onLine !== false);

    const confirmed = await confirmLogout(onlineNow);
    if (!confirmed) return;

    setLoggingOut(true);
    try {
      if (onlineNow && !isSyncing) {
        try {
          await syncNow();
        } catch {
          // Falha na sincronização prévia não deve impedir o logout confirmado pelo usuário
        }
      }
      await signOut();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleOpenFeedback = async () => {
    const extra = Constants.expoConfig?.extra as { feedbackUrl?: string } | undefined;
    const rawFeedbackUrl = extra?.feedbackUrl ?? process.env.EXPO_PUBLIC_FEEDBACK_URL ?? '';
    const targetUrl = buildFeedbackUrl(rawFeedbackUrl, user?.email);

    if (!targetUrl) {
      Alert.alert(
        'Canal de feedback',
        'O link de WhatsApp do Beta ainda não foi configurado neste ambiente (EXPO_PUBLIC_FEEDBACK_URL).'
      );
      return;
    }

    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const opened = window.open(targetUrl, '_blank', 'noopener,noreferrer');
        if (opened) return;
      }
      await Linking.openURL(targetUrl);
    } catch {
      Alert.alert('Erro', 'Não foi possível abrir o WhatsApp. Tente novamente.');
    }
  };

  // — Early return BELOW all hooks —
  if (!user) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-textSecondary">Carregando...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollViewRef}
      className="flex-1 bg-background"
      contentContainerStyle={styles.content}
    >
      <View className="flex-row items-center justify-between p-4 border-b border-border">
        <View className="flex-1">
          <Text className="text-2xl font-bold text-text">Dashboard</Text>
          <Text className="text-sm text-textSecondary">{user.email}</Text>
        </View>
        <View className="flex-row items-center gap-2">
          {isProActive && (
            <TouchableOpacity
              onPress={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
              className="bg-amber-500/20 border border-amber-400/60 rounded-full px-2.5 py-1 flex-row items-center gap-1.5"
              accessibilityLabel="Plano Pro ativo - toque para ver detalhes"
            >
              <Ionicons name="medal" size={14} color="#FBBF24" />
              <Text className="text-amber-400 text-xs font-bold tracking-wider">PRO</Text>
            </TouchableOpacity>
          )}
          <View className="flex-row items-center gap-1">
            <View
              className={`w-2 h-2 rounded-full ${
                isSyncing ? 'bg-yellow-500' : isOnline ? 'bg-green-500' : 'bg-red-500'
              }`}
            />
            <Text className="text-xs text-textSecondary">
              {isSyncing ? 'Sincronizando' : isOnline ? 'Online' : 'Offline'}
            </Text>
          </View>
          <TouchableOpacity onPress={handleSync} disabled={isSyncing || !isOnline} className="p-2">
            <Ionicons
              name={isSyncing ? 'refresh-circle' : 'sync-outline'}
              size={24}
              color={isOnline ? '#60A5FA' : '#9CA3AF'}
              spin={isSyncing}
            />
          </TouchableOpacity>
        </View>
      </View>

      <PwaInstallBanner />

      {vehiclesList.length === 0 ? (
        <View className="m-4 p-6 bg-surface rounded-xl border border-border items-center">
          <Ionicons name="car-outline" size={48} color="#9CA3AF" className="mb-3" />
          <Text className="text-lg font-semibold text-text text-center mb-2">Nenhum veículo cadastrado</Text>
          <Text className="text-textSecondary text-center mb-4">
            Cadastre seu primeiro veículo na aba Garagem para começar a acompanhar gastos, manutenções e ganhos.
          </Text>
          <TouchableOpacity onPress={handleAddVehicle} className="bg-primary px-6 py-2.5 rounded-lg">
            <Text className="text-white font-semibold text-base">Cadastrar Veículo</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View className="px-4 py-2">
            <FlatList
              data={vehiclesList}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsContainer}
              renderItem={({ item }) => (
                <TouchableOpacity
                  onPress={() => handleVehicleSelect(item.id)}
                  className={`px-4 py-2 rounded-full border border-border ${
                    item.id === selectedVehicleId
                      ? 'bg-primary border-primary'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  <Text
                    className={`text-sm font-medium ${
                      item.id === selectedVehicleId ? 'text-white' : 'text-slate-800'
                    }`}
                  >
                    {item.name} - {item.plate}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>

          {selectedVehicle && (
            <>
              <View className="m-4">
                {maintenanceAlerts.length > 0 ? (
                  <View className="bg-surface rounded-xl border border-border overflow-hidden">
                    <View className="px-4 py-3 border-b border-border flex-row items-center gap-2 bg-amber-50">
                      <Ionicons name="alert-circle-outline" size={22} color="#F59E0B" />
                      <Text className="text-lg font-semibold text-amber-900">Alertas de Manutenção e Documentos</Text>
                    </View>
                    <View className="divide-y divide-border">
                      {maintenanceAlerts.map((alert, index) => (
                        <View key={`${alert.type}-${index}`} className="px-4 py-3 flex-row items-start gap-3">
                          <View className={`flex-shrink-0 w-8 h-8 rounded-full items-center justify-center ${
                            alert.status === 'urgent' ? 'bg-red-100' : 'bg-amber-100'
                          }`}>
                            <Ionicons
                              name={alert.status === 'urgent' ? 'close-circle' : 'alert-circle-outline'}
                              size={20}
                              color={alert.status === 'urgent' ? '#DC2626' : '#F59E0B'}
                            />
                          </View>
                          <View className="flex-1 min-w-0">
                            <View className="flex-row items-center gap-2 flex-wrap">
                              <Text className="font-medium text-text">{alert.label}</Text>
                              {alert.isCriticalDocument && (
                                <View className="flex-row items-center gap-1 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                                  <Ionicons name="shield-outline" size={12} color="#DC2626" />
                                  <Text className="text-xs font-semibold text-red-700">CRÍTICO</Text>
                                </View>
                              )}
                              {alert.description && !alert.isCriticalDocument && (
                                <Text className="text-xs text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                  {alert.description}
                                </Text>
                              )}
                            </View>
                            <Text className={`text-sm mt-0.5 ${alert.status === 'urgent' ? 'text-red-400' : 'text-amber-400'}`}>
                              {alert.message}
                            </Text>
                          </View>
                          <View className={`px-2 py-1 rounded-full text-xs font-semibold ${
                            alert.status === 'urgent' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {alert.status === 'urgent' ? 'Urgente' : 'Atenção'}
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : (
                  <View className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex-row items-center gap-3">
                    <View className="w-10 h-10 rounded-full bg-emerald-100 items-center justify-center">
                      <Ionicons name="checkmark-circle-outline" size={24} color="#059669" />
                    </View>
                    <View className="flex-1">
                      <Text className="font-medium text-emerald-900">Manutenções e documentos em dia</Text>
                      <Text className="text-sm text-emerald-700 mt-0.5">Nenhum alerta pendente no momento</Text>
                    </View>
                  </View>
                )}
              </View>

              <View className="m-4 p-4 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-xl border border-emerald-200">
                <View className="flex-row items-center gap-2 mb-3">
                  <Ionicons name="cash-outline" size={22} color="#059669" />
                  <Text className="text-lg font-semibold text-emerald-900">Lucro Líquido Real</Text>
                </View>

                <View className="flex-row gap-2 mb-3 bg-emerald-100/80 p-1 rounded-lg">
                  <TouchableOpacity
                    onPress={() => setProfitPeriod('current_month')}
                    className={`flex-1 py-1.5 px-3 rounded-md items-center justify-center ${
                      profitPeriod === 'current_month' ? 'bg-emerald-600' : 'bg-white/80'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        profitPeriod === 'current_month' ? 'text-white' : 'text-emerald-800'
                      }`}
                    >
                      Mês Atual
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setProfitPeriod('all_time')}
                    className={`flex-1 py-1.5 px-3 rounded-md items-center justify-center ${
                      profitPeriod === 'all_time' ? 'bg-emerald-600' : 'bg-white/80'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        profitPeriod === 'all_time' ? 'text-white' : 'text-emerald-800'
                      }`}
                    >
                      Todo Período
                    </Text>
                  </TouchableOpacity>
                </View>

                <View className="p-3 bg-white rounded-lg border border-emerald-100">
                  <Text className="text-xs font-medium text-emerald-700 uppercase tracking-wider mb-2 text-center">
                    {profitPeriod === 'current_month' ? 'Mês Atual' : 'Total (Todo Período)'}
                  </Text>
                  <View className="flex-row items-stretch justify-between">
                    <View className="flex-1 items-center justify-center px-1 border-r border-slate-200">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Ganhos</Text>
                      <Text className="text-base font-bold text-emerald-700 text-center mt-1">{formatCurrency(activeProfit.earnings)}</Text>
                    </View>
                    <View className="flex-1 items-center justify-center px-1 border-r border-slate-200">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Gastos</Text>
                      <Text className="text-base font-bold text-red-600 text-center mt-1">{formatCurrency(activeProfit.spending)}</Text>
                    </View>
                    <View className="flex-1 items-center justify-center px-1">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Lucro Líquido</Text>
                      <Text className={`text-base font-bold text-center mt-1 ${activeProfit.netProfit >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        {activeProfit.netProfit >= 0 ? '+' : ''}{formatCurrency(activeProfit.netProfit)}
                      </Text>
                    </View>
                  </View>
                  {activeProfit.kmDriven > 0 && activeProfit.suggestedReserve > 0 && (
                    <View className="mt-3 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex-row items-center justify-between gap-2">
                      <View className="flex-row items-center gap-2 flex-1 min-w-0">
                        <Ionicons name="car-outline" size={20} color="#059669" />
                        <View className="flex-1 min-w-0">
                          <Text className="text-xs text-emerald-700 font-medium">Reserva Sugerida do Carro (TCO Realista)</Text>
                          <Text className="text-sm text-emerald-900">
                            {formatNumber(activeProfit.kmDriven)} km × R$ {formatTcoPerKm(activeProfit.reservePerKm)}/km
                          </Text>
                          <Text className="text-xs text-emerald-600 mt-0.5">(já descontada do lucro)</Text>
                        </View>
                      </View>
                      <Text className="text-base font-bold text-emerald-700 shrink-0" numberOfLines={1}>
                        {formatCurrency(activeProfit.suggestedReserve)}
                      </Text>
                    </View>
                  )}
                  {activeTco && activeTco.isUsingFallbackVariable && (
                    <View className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3 flex-row items-center gap-2">
                      <Ionicons name="information-circle-outline" size={18} color="#F59E0B" />
                      <Text className="text-xs text-amber-800 flex-1">
                        <Text className="font-bold">Aviso:</Text>{' '}
                        {profitPeriod === 'current_month'
                          ? 'Menos de 100 km registrados no período. Usando média estimada do catálogo para custo variável.'
                          : 'Menos de 100 km registrados no total. Usando média estimada do catálogo para custo variável.'}
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              {tcoData && (
                <View className="m-4 p-4 bg-surface rounded-xl border border-border">
                  <View className="flex-row justify-center items-center w-full mb-3">
                    <Text className="text-lg font-semibold text-text text-center w-full" style={{ textAlign: 'center' }}>Meta de Corrida (TCO + Margem)</Text>
                  </View>
                  <View className="grid grid-cols-2 gap-3 mb-4">
                    <View className="bg-white p-3 rounded-lg border border-slate-200 items-center justify-center">
                      <Text className="text-xs text-slate-700 mb-1 text-center">Custo Total Estimado (TCO)</Text>
                      <Text
                        className="text-xl font-bold text-slate-900 text-center"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        R$ {tcoData.tcoEstimado.toFixed(2).replace('.', ',')}/km
                      </Text>
                      <Text className="text-xs text-slate-600 text-center mt-1">
                        {tcoData.realTco !== null
                          ? 'Base: maior entre Catálogo e Real'
                          : 'Base: Catálogo (sem km suficientes)'}
                      </Text>
                    </View>
                    <View className="bg-white p-3 rounded-lg border border-slate-200 items-center justify-center">
                      <Text className="text-xs text-slate-700 mb-1 text-center">Aceite corridas acima de</Text>
                      <Text
                        className="text-xl font-bold text-primary text-center"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        R$ {tcoData.minRatePerKm.toFixed(2).replace('.', ',')}/km
                      </Text>
                    </View>
                  </View>
                  <View className="space-y-2 items-center">
                    <Text className="text-base font-medium text-text text-center">Margem de lucro desejada</Text>
                    <View className="w-full flex-row gap-3">
                      {profitMarginOptions.map((margin) => (
                        <TouchableOpacity
                          key={margin}
                          onPress={() => setProfitMargin(margin)}
                          className={`flex-1 py-3 px-2 rounded-lg border items-center justify-center ${
                            profitMargin === margin
                              ? 'bg-primary border-primary'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          <Text
                            className={`text-lg font-semibold ${
                              profitMargin === margin ? 'text-white' : 'text-slate-800'
                            }`}
                            numberOfLines={1}
                          >
                            {margin}%
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View className="flex-row items-center justify-between text-xs w-full px-2">
                      <Text className="text-slate-300">TCO Catálogo: R$ {tcoData.catalogTco.toFixed(2).replace('.', ',')}/km</Text>
                      <Text className="text-slate-300">
                        {tcoData.realTco !== null
                          ? `TCO Real: R$ ${tcoData.realTco.toFixed(2).replace('.', ',')}/km`
                          : 'TCO Real: --'}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              <View className="px-4 pb-4 grid grid-cols-2 gap-3">
                <View className="bg-surface p-4 rounded-xl border border-border items-center">
                  <Text className="text-sm text-textSecondary mb-1 text-center">Km Rodados (Mês)</Text>
                  <Text className="text-2xl font-bold text-text text-center">
                    {currentMonthKm > 0 ? `${formatNumber(currentMonthKm)} km` : '--'}
                  </Text>
                </View>

                <View className="bg-surface p-4 rounded-xl border border-border items-center">
                  <Text className="text-sm text-textSecondary mb-1 text-center">Custo por Km (Observado)</Text>
                  <Text className="text-2xl font-bold text-text text-center">
                    {costPerKm !== null ? `R$ ${costPerKm.toFixed(2).replace('.', ',')}` : '--'}
                  </Text>
                </View>

                <View className="bg-surface p-4 rounded-xl border border-border items-center">
                  <Text className="text-sm text-textSecondary mb-1 text-center">Consumo Médio</Text>
                  <View className="space-y-1 items-center">
                    {consumptionByType.liquid !== null && (
                      <Text className="text-lg font-semibold text-text text-center">
                        {formatConsumption(consumptionByType.liquid)} km/L
                      </Text>
                    )}
                    {consumptionByType.gnv !== null && (
                      <Text className="text-lg font-semibold text-text text-center">
                        {formatConsumption(consumptionByType.gnv)} km/m³
                      </Text>
                    )}
                    {consumptionByType.electric !== null && (
                      <Text className="text-lg font-semibold text-text text-center">
                        {formatConsumption(consumptionByType.electric)} km/kWh
                      </Text>
                    )}
                    {consumptionByType.liquid === null &&
                      consumptionByType.gnv === null &&
                      consumptionByType.electric === null && (
                        <Text className="text-lg font-semibold text-textSecondary text-center">--</Text>
                      )}
                  </View>
                </View>

                <View className="bg-surface p-4 rounded-xl border border-border items-center">
                  <Text className="text-sm text-textSecondary mb-1 text-center">Próxima Manutenção</Text>
                  {nextMaintenance ? (
                    <Text className="text-lg font-semibold text-text text-center">
                      {nextMaintenance.kmDiff >= 0
                        ? `Faltam ${formatNumber(nextMaintenance.kmDiff)} km`
                        : `Vencida há ${formatNumber(Math.abs(nextMaintenance.kmDiff))} km`}
                    </Text>
                  ) : (
                    <Text className="text-lg font-semibold text-textSecondary text-center">--</Text>
                  )}
                </View>
              </View>

              {/* TCO Realista Breakdown Card */}
              {(currentMonthTco || allTimeTco) && (
                <View className="m-4 p-4 bg-surface rounded-xl border border-border">
                  <TouchableOpacity
                    onPress={() => setShowTcoDetails(!showTcoDetails)}
                    className="flex-row items-center justify-between gap-2"
                  >
                    <View className="flex-row items-center gap-2 flex-1">
                      <Ionicons name="analytics-outline" size={22} color="#60A5FA" />
                      <Text className="text-lg font-semibold text-text">Detalhamento do TCO Realista</Text>
                    </View>
                    <View className="flex-row items-center gap-1">
                      <Text className="text-xs font-medium text-blue-400">
                        {showTcoDetails ? 'Ocultar' : 'Detalhes'}
                      </Text>
                      <Ionicons name={showTcoDetails ? 'chevron-up' : 'chevron-down'} size={18} color="#60A5FA" />
                    </View>
                  </TouchableOpacity>

                  {!showTcoDetails && (
                    <Text className="text-xs text-textSecondary mt-2">
                      {`Mês: ${currentMonthTco ? `R$ ${formatTcoPerKm(currentMonthTco.totalTcoPerKm)}/km` : '--'}  •  Geral: ${allTimeTco ? `R$ ${formatTcoPerKm(allTimeTco.totalTcoPerKm)}/km` : '--'}`}
                    </Text>
                  )}

                  {showTcoDetails && (
                    <View className="mt-3 space-y-3">
                      {(
                        [
                          { key: 'month', label: 'Mês Atual', tco: currentMonthTco },
                          { key: 'all', label: 'Todo Período', tco: allTimeTco },
                        ] as Array<{ key: string; label: string; tco: RealisticTcoBreakdown | null }>
                      )
                        .filter((item): item is { key: string; label: string; tco: RealisticTcoBreakdown } => item.tco !== null)
                        .map(({ key, label, tco }) => (
                          <View key={key} className="p-3 bg-white rounded-lg border border-slate-200">
                            <Text className="text-xs font-medium text-slate-600 uppercase tracking-wider mb-2">
                              {label}
                            </Text>
                            <View className="space-y-1.5">
                              <View className="flex-row items-center justify-between gap-2">
                                <Text className="flex-1 text-sm text-slate-700">Custo Variável Observado (Comb. + Manut.)</Text>
                                <Text className="shrink-0 text-sm font-semibold text-slate-800" numberOfLines={1}>
                                  R$ {formatTcoPerKm(tco.observedVariablePerKm)}/km
                                </Text>
                              </View>
                              <View className="flex-row items-center justify-between gap-2">
                                <Text className="flex-1 text-sm text-slate-700">Custos Fixos + Depreciação Estimados</Text>
                                <Text className="shrink-0 text-sm font-semibold text-slate-800" numberOfLines={1}>
                                  R$ {formatTcoPerKm(tco.estimatedFixedPerKm)}/km
                                </Text>
                              </View>
                              <View className="flex-row items-center justify-between gap-2">
                                <Text className="flex-1 text-sm text-slate-700">Provisão de Desgaste (sem dupla contagem)</Text>
                                <Text className="shrink-0 text-sm font-semibold text-slate-800" numberOfLines={1}>
                                  R$ {formatTcoPerKm(tco.estimatedWearProvisionPerKm)}/km
                                </Text>
                              </View>
                              <View className="flex-row items-center justify-between gap-2 border-t border-slate-200 pt-1.5 mt-1">
                                <Text className="flex-1 text-sm font-bold text-slate-900">TCO Total Realista</Text>
                                <Text className="shrink-0 text-sm font-bold text-primary" numberOfLines={1}>
                                  R$ {formatTcoPerKm(tco.totalTcoPerKm)}/km
                                </Text>
                              </View>
                              <View className="flex-row items-center justify-between gap-2 mt-1">
                                <Text className="text-xs text-slate-600 flex-1">
                                  FIPE usada: R$ {formatNumber(tco.fipeUsed)} ({tco.fipeSource === 'api' ? 'Oficial' : tco.fipeSource === 'manual' ? 'Manual' : 'Estimada'})
                                </Text>
                                <Text className="text-xs text-slate-600 shrink-0" numberOfLines={1}>
                                  Reserva sugerida: {formatCurrency(tco.suggestedReserveTotal)}
                                </Text>
                              </View>
                            </View>
                          </View>
                        ))}
                    </View>
                  )}
                </View>
              )}

              <View className="px-4 pb-6">
                <Text className="text-lg font-semibold text-text mb-3 text-center">Comparativo de Gastos (Mês Atual)</Text>
                <View className="bg-surface p-4 rounded-xl border border-border">
                  {chartData.fuel + chartData.maintenance === 0 ? (
                    <View className="items-center py-8">
                      <Ionicons name="bar-chart-outline" size={48} color="#9CA3AF" className="mb-3" />
                      <Text className="text-textSecondary text-center">Nenhum gasto neste mês</Text>
                    </View>
                  ) : (
                    <View className="space-y-4">
                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-sm font-medium text-text">Abastecimento</Text>
                          <Text className="text-sm font-semibold text-text">
                            {formatCurrency(chartData.fuel)} ({chartData.fuelPct.toFixed(0)}%)
                          </Text>
                        </View>
                        <View className="h-6 bg-slate-200 rounded-full overflow-hidden">
                          <View
                            className="h-full bg-primary rounded-full"
                            style={{ width: `${chartData.fuelPct}%` }}
                          />
                        </View>
                      </View>

                      <View>
                        <View className="flex-row justify-between mb-1">
                          <Text className="text-sm font-medium text-text">Manutenção</Text>
                          <Text className="text-sm font-semibold text-text">
                            {formatCurrency(chartData.maintenance)} ({chartData.maintenancePct.toFixed(0)}%)
                          </Text>
                        </View>
                        <View className="h-6 bg-slate-200 rounded-full overflow-hidden">
                          <View
                            className="h-full bg-orange-500 rounded-full"
                            style={{ width: `${chartData.maintenancePct}%` }}
                          />
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              </View>

              {/* Daily Earnings List */}
              <View className="px-4 pb-4">
                <View className="flex-row items-center justify-between mb-3">
                  <Text className="text-lg font-semibold text-text">Ganhos Diários</Text>
                  <TouchableOpacity
                    onPress={() => setShowEarningsList(!showEarningsList)}
                    className="flex-row items-center gap-1"
                  >
                    <Text className="text-sm font-medium text-blue-400">{showEarningsList ? 'Ocultar' : 'Mostrar'} lista</Text>
                    <Ionicons name={showEarningsList ? 'chevron-up' : 'chevron-down'} size={20} color="#60A5FA" />
                  </TouchableOpacity>
                </View>

                {showEarningsList && earningsList.length > 0 && (
                  <View className="bg-surface rounded-xl border border-border divide-y divide-border">
                    {earningsList.map((earning) => (
                      <View key={earning.id} className="p-3 flex-row items-center justify-between">
                        <View className="flex-1">
                          <View className="flex-row items-center gap-2 flex-wrap">
                            <Text className="font-medium text-text">{earning.platform || 'App'}</Text>
                            <Text className="text-xs text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                              {new Date(earning.date).toLocaleDateString('pt-BR')}
                            </Text>
                          </View>
                          <View className="flex-row items-center gap-3 mt-1 text-sm">
                            <Text className="text-emerald-400 font-semibold">{formatCurrency(earning.amount || 0)}</Text>
                            {earning.kmDriven > 0 && (
                              <Text className="text-textSecondary">{formatNumber(earning.kmDriven)} km</Text>
                            )}
                          </View>
                        </View>
                        <TouchableOpacity
                          onPress={() => handleDeleteEarning(earning)}
                          className="p-2"
                        >
                          <Ionicons name="trash-outline" size={22} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                {showEarningsList && earningsList.length === 0 && (
                  <View className="bg-surface rounded-xl border border-border p-6 items-center">
                    <Ionicons name="cash-outline" size={32} color="#9CA3AF" className="mb-2" />
                    <Text className="text-textSecondary text-center">Nenhum ganho cadastrado para este veículo</Text>
                  </View>
                )}
              </View>

              <View className="px-4 pb-6 space-y-3">
                <TouchableOpacity
                  onPress={handleExportCsv}
                  disabled={exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0)}
                  className={`w-full py-3 rounded-xl border border-border flex-row items-center justify-center gap-2 ${
                    exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0)
                      ? 'bg-surface opacity-60'
                      : 'bg-surface'
                  }`}
                >
                  <Ionicons
                    name={exporting ? 'cloud-download-outline' : 'document-outline'}
                    size={22}
                    color={exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0) ? '#9CA3AF' : '#60A5FA'}
                    spin={exporting}
                  />
                  <Text
                    className={`font-medium ${
                      exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0)
                        ? 'text-textSecondary'
                        : 'text-blue-300'
                    }`}
                  >
                    {exporting ? 'Exportando...' : 'Exportar Planilha (CSV)'}
                  </Text>
                </TouchableOpacity>

                <View className="flex-row gap-3">
                  <TouchableOpacity
                    onPress={handleDownloadTemplate}
                    className="flex-1 py-3 rounded-xl border border-border bg-surface flex-row items-center justify-center gap-2"
                  >
                    <Ionicons name="document-text-outline" size={22} color="#60A5FA" />
                    <Text className="font-medium text-blue-300">Modelo CSV</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleImportCsv}
                    disabled={importing}
                    className="flex-1 py-3 rounded-xl border border-border bg-surface flex-row items-center justify-center gap-2"
                  >
                    <Ionicons
                      name={importing ? 'cloud-upload-outline' : 'cloud-upload-outline'}
                      size={22}
                      color={importing ? '#9CA3AF' : '#60A5FA'}
                      spin={importing}
                    />
                    <Text className={`font-medium ${importing ? 'text-textSecondary' : 'text-blue-300'}`}>
                      {importing ? 'Importando...' : 'Importar CSV'}
                    </Text>
                  </TouchableOpacity>

                  {lastImportBatch && lastImportBatch.length > 0 && (
                    <TouchableOpacity
                      onPress={handleUndoImport}
                      disabled={importing}
                      className="px-3 py-3 rounded-xl border border-amber-500/40 bg-amber-500/10 flex-row items-center justify-center gap-1.5"
                    >
                      <Ionicons name="arrow-undo-outline" size={20} color="#FBBF24" />
                      <Text className="font-medium text-amber-300">Desfazer</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {(fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0) && (
                  <Text className="text-xs text-textSecondary text-center mt-2">
                    Nenhum lançamento para exportar. Cadastre abastecimentos, manutenções ou ganhos.
                  </Text>
                )}
              </View>

              {/* Advanced Reports Section (PRO) */}
              <View className="mx-4 mb-6 p-4 bg-surface rounded-xl border border-border">
                <View className="flex-row items-center justify-between mb-3">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-lg font-semibold text-text">Relatórios Avançados (IR & TCO)</Text>
                    <View className="bg-amber-500/20 border border-amber-400/60 rounded-full px-2 py-0.5">
                      <Text className="text-amber-400 text-xs font-bold tracking-wider">PRO</Text>
                    </View>
                  </View>
                </View>
                <Text className="text-sm text-textSecondary mb-4">
                  Resumo financeiro para contador/IR, custo real/km e tarifa mínima recomendada.
                </Text>

                {/* Period Toggle */}
                <View className="flex-row gap-2 mb-4">
                  <TouchableOpacity
                    onPress={() => setReportPeriod('current_month')}
                    className={`flex-1 py-2 px-3 rounded-lg items-center justify-center border ${
                      reportPeriod === 'current_month'
                        ? 'bg-primary border-primary'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text className={`font-medium ${reportPeriod === 'current_month' ? 'text-white' : 'text-slate-800'}`}>
                      Mês Atual
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setReportPeriod('all_time')}
                    className={`flex-1 py-2 px-3 rounded-lg items-center justify-center border ${
                      reportPeriod === 'all_time'
                        ? 'bg-primary border-primary'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text className={`font-medium ${reportPeriod === 'all_time' ? 'text-white' : 'text-slate-800'}`}>
                      Todo o Período
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Action Buttons */}
                <View className="flex-row gap-3">
                  <TouchableOpacity
                    onPress={() => handleGenerateAdvancedReport('pdf')}
                    disabled={isGeneratingReport}
                    className={`flex-1 py-3 rounded-xl border border-border bg-surface flex-row items-center justify-center gap-2 ${
                      isGeneratingReport ? 'opacity-60' : ''
                    }`}
                  >
                    <Ionicons
                      name={isGeneratingReport ? 'cloud-download-outline' : 'document-text-outline'}
                      size={22}
                      color={isGeneratingReport ? '#9CA3AF' : '#60A5FA'}
                      spin={isGeneratingReport}
                    />
                    <Text className={`font-medium ${isGeneratingReport ? 'text-textSecondary' : 'text-blue-300'}`}>
                      {isGeneratingReport ? 'Gerando...' : 'Relatório PDF'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleGenerateAdvancedReport('csv')}
                    disabled={isGeneratingReport}
                    className={`flex-1 py-3 rounded-xl border border-border bg-surface flex-row items-center justify-center gap-2 ${
                      isGeneratingReport ? 'opacity-60' : ''
                    }`}
                  >
                    <Ionicons
                      name={isGeneratingReport ? 'cloud-download-outline' : 'document-outline'}
                      size={22}
                      color={isGeneratingReport ? '#9CA3AF' : '#60A5FA'}
                      spin={isGeneratingReport}
                    />
                    <Text className={`font-medium ${isGeneratingReport ? 'text-textSecondary' : 'text-blue-300'}`}>
                      {isGeneratingReport ? 'Gerando...' : 'Planilha Contador'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Import Modal for Native */}
              <Modal
                visible={importModalVisible}
                animationType="slide"
                transparent={false}
                onRequestClose={() => setImportModalVisible(false)}
              >
                <KeyboardAvoidingView
                  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                  style={{ flex: 1 }}
                  keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
                >
                  <View className="flex-1 bg-background">
                    <View className="p-4 border-b border-border flex-row items-center justify-between">
                      <Text className="text-lg font-semibold text-text">Importar CSV</Text>
                      <TouchableOpacity onPress={() => setImportModalVisible(false)}>
                        <Ionicons name="close-outline" size={28} color="#6B7280" />
                      </TouchableOpacity>
                    </View>
                    <ScrollView className="flex-1 p-4">
                      <Text className="text-sm text-textSecondary mb-3">
                        Cole o conteúdo do arquivo CSV abaixo. O formato esperado é o mesmo do modelo.
                      </Text>
                      <TextInput
                        multiline
                        numberOfLines={15}
                        value={importText}
                        onChangeText={handleImportTextChange}
                        placeholder="tipo;data;hodometro;km_rodados;litros;valor;categoria_combustivel;descricao_posto&#10;ABASTECIMENTO;15/11/2026;45200;;38,5;225,50;Gasolina;Posto Shell Centro"
                        className="bg-white border border-slate-300 rounded-lg p-3 text-base font-mono min-h-[200px] text-slate-900"
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                      {importResult?.errors.length && (
                        <View className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                          <Text className="text-sm font-medium text-red-800 mb-1">Erros encontrados no preview:</Text>
                          <Text className="text-xs text-red-700">{importResult.errors.slice(0, 3).join('\n')}</Text>
                        </View>
                      )}
                    </ScrollView>
                    <View className="p-4 border-t border-border bg-white">
                      <TouchableOpacity
                        onPress={() => {
                          processCsvText(importText);
                        }}
                        disabled={importing || !importText.trim()}
                        className={`w-full py-3 rounded-lg items-center justify-center ${
                          importing || !importText.trim()
                            ? 'bg-slate-200'
                            : 'bg-primary'
                        }`}
                      >
                        <Text
                          className={`font-semibold text-base ${
                            importing || !importText.trim()
                              ? 'text-slate-600'
                              : 'text-white'
                          }`}
                        >
                          {importing ? 'Importando...' : 'Confirmar Importação'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </KeyboardAvoidingView>
              </Modal>

              {/* Odometer Mismatch Warning Modal */}
              <Modal
                visible={showOdometerWarning}
                animationType="slide"
                transparent={false}
                onRequestClose={handleCancelImport}
              >
                <View className="flex-1 bg-background">
                  <View className="p-4 border-b border-border flex-row items-center justify-between">
                    <Text className="text-lg font-semibold text-text">Atenção: Quilometragem Divergente</Text>
                    <TouchableOpacity onPress={handleCancelImport}>
                      <Ionicons name="close-outline" size={28} color="#6B7280" />
                    </TouchableOpacity>
                  </View>
                  <ScrollView className="flex-1 p-4">
                    <View className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
                      <View className="flex-row items-start gap-3">
                        <Ionicons name="alert-circle-outline" size={28} color="#F59E0B" />
                        <View className="flex-1">
                          <Text className="text-lg font-semibold text-amber-900 mb-2">Quilometragem incompatível detectada</Text>
                          <Text className="text-amber-800 mb-3">
                            Um ou mais registros do CSV possuem quilometragem que difere em mais de{' '}
                            <Text className="font-bold">10.000 km</Text> da quilometragem atual do veículo ({formatNumber(selectedVehicle?.currentOdometer || 0)} km).
                          </Text>
                          <Text className="text-amber-800 mb-3">
                            Importar esses dados{' '}
                            <Text className="font-bold">distorcerá os cálculos de consumo, custo por km e TCO</Text>, pois o sistema usa a diferença entre odômetros para calcular distâncias percorridas.
                          </Text>
                          <Text className="text-amber-800">
                            Deseja prosseguir mesmo assim? Recomendamos cancelar e ajustar o CSV com quilometragens próximas à realidade do veículo.
                          </Text>
                        </View>
                      </View>
                    </View>
                    
                    <View className="bg-white border border-slate-200 rounded-lg p-3 max-h-40">
                      <Text className="text-xs font-medium text-slate-600 mb-2">Registros com quilometragem divergente:</Text>
                      {pendingImportRows?.map((row, index) => {
                        if (row.odometer !== undefined && row.odometer !== null) {
                          const currentOdo = selectedVehicle?.currentOdometer || 0;
                          const diff = Math.abs(row.odometer - currentOdo);
                          if (diff > 10000) {
                            return (
                              <Text key={index} className="text-xs text-red-700 mb-1 font-mono">
                                Linha {index + 1}: {row.type} - {formatNumber(row.odometer)} km (diferença: {formatNumber(diff)} km)
                              </Text>
                            );
                          }
                        }
                        return null;
                      })}
                    </View>
                  </ScrollView>
                  <View className="p-4 border-t border-border bg-white flex-row gap-3">
                    <TouchableOpacity
                      onPress={handleCancelImport}
                      className="flex-1 py-3 rounded-lg items-center justify-center border border-slate-300 bg-white"
                    >
                      <Text className="font-semibold text-slate-700">Cancelar Importação</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleConfirmImportDespiteMismatch}
                      className="flex-1 py-3 rounded-lg items-center justify-center bg-amber-500"
                    >
                      <Text className="font-semibold text-white">Importar Mesmo Assim</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </Modal>

              {/* Upgrade Pro Modal */}
              <UpgradeProModal
                visible={showUpgradeModal}
                onClose={() => setShowUpgradeModal(false)}
                initialReason={upgradeReason}
              />
            </>
          )}
        </>
      )}

      {/* Referral Card */}
      {referralData?.code && (
        <View className="mx-4 mb-6 p-4 bg-surface rounded-xl border border-border items-center">
          <View className="flex-row items-center gap-2 justify-center mb-1">
            <Ionicons name="gift-outline" size={24} color="#60A5FA" />
            <Text className="text-lg font-semibold text-text text-center">Indique e Ganhe Plano Pro</Text>
          </View>
          <Text className="text-sm text-textSecondary text-center mt-1 mb-4">
            A cada motorista ativo indicado, você ganha 1 mês grátis de Plano Pro.
          </Text>
          <Image
            source={{
              uri: `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(`https://manutcarv3.vercel.app?ref=${referralData.code}`)}`
            }}
            className="w-36 h-36 rounded-lg bg-white mb-3"
          />
          <View className="w-full items-center mb-3">
            <Text className="text-sm text-textSecondary">Seu código:</Text>
            <Text className="text-xl font-bold text-text font-mono">{referralData.code}</Text>
          </View>
          <View className="w-full items-center mb-4">
            <Text className="text-sm text-textSecondary">Indicados: {referralData.total} ({referralData.active} ativos)</Text>
          </View>
          {isProActive && referralData.proUntil && (
            <View className="w-full items-center mb-4">
              <View className="bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1">
                <Text className="text-sm font-medium text-emerald-700">
                  Plano Pro ativo até {new Date(referralData.proUntil).toLocaleDateString('pt-BR')}
                </Text>
              </View>
            </View>
          )}
          <TouchableOpacity
            onPress={handleShareReferral}
            className="w-full mt-4 py-3 rounded-xl bg-primary flex-row items-center justify-center gap-2"
          >
            <Ionicons name="share-social-outline" size={22} color="white" />
            <Text className="text-white font-semibold text-base">Compartilhar Link de Indicação</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Beta Feedback Card */}
      <View className="mx-4 mb-4 p-4 bg-surface rounded-xl border border-border">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <View className="flex-row items-center gap-2 mb-1">
              <Ionicons name="logo-whatsapp" size={18} color="#22C55E" />
              <Text className="text-sm font-semibold text-text">Beta Fechado • Feedback</Text>
            </View>
            <Text className="text-xs text-textSecondary">
              Encontrou um erro ou tem sugestão? Fale direto conosco.
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleOpenFeedback}
            className="bg-emerald-500/15 border border-emerald-500/40 rounded-lg py-2.5 px-4"
            accessibilityLabel="Enviar feedback ou reportar problema no WhatsApp"
          >
            <Text className="text-emerald-400 font-semibold text-sm">Enviar no WhatsApp</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Account / Logout Footer */}
      <View className="mx-4 mt-2 mb-6 p-4 bg-surface rounded-xl border border-border">
        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1">
            <Text className="text-xs text-textSecondary">Conectado como</Text>
            <Text className="text-sm font-medium text-text" numberOfLines={1}>
              {user.email}
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleLogout}
            disabled={loggingOut}
            className="px-4 py-2.5 rounded-lg border border-red-500/40 bg-red-500/10 flex-row items-center gap-2 disabled:opacity-50"
            accessibilityLabel="Sair da conta"
          >
            {loggingOut ? (
              <ActivityIndicator size="small" color="#F87171" />
            ) : (
              <Ionicons name="log-out-outline" size={18} color="#F87171" />
            )}
            <Text className="text-red-400 font-semibold text-sm">
              {loggingOut ? 'Saindo...' : 'Sair da conta'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 100,
  },
  chipsContainer: {
    paddingHorizontal: 4,
    gap: 8,
  },
});
