import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  FlatList,
  StyleSheet,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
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

const FUEL_TYPES_LIQUID = ['Flex', 'Gasolina', 'Etanol', 'Diesel'];
const FUEL_TYPES_GNV = ['GNV'];
const FUEL_TYPES_ELECTRIC = ['Elétrico'];

// Tipos de documentos críticos que merecem destaque especial
const CRITICAL_DOCUMENT_TYPES = ['Seguro', 'IPVA', 'CRLV', 'Vistoria GNV', 'Licenciamento', 'DPVAT'];

function formatCurrency(value: number): string {
  return (value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatNumber(value: number): string {
  return (value || 0).toLocaleString('pt-BR');
}

function formatConsumption(value: number): string {
  return (value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
  if (time < 946684800000) return false; // antes de 01/01/2000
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

export default function Dashboard() {
  const router = useRouter();
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [vehiclesList, setVehiclesList] = useState<Vehicle[]>([]);
  const [fuelRecordsList, setFuelRecordsList] = useState<FuelRecord[]>([]);
  const [maintenanceRecordsList, setMaintenanceRecordsList] = useState<MaintenanceRecord[]>([]);
  const [earningsList, setEarningsList] = useState<DailyEarning[]>([]);
  const [profitMargin, setProfitMargin] = useState(80);
  const [exporting, setExporting] = useState(false);

  // Reactive vehicles query
  const vehiclesQuery = useMemo(
    () =>
      database.collections.get<Vehicle>('vehicles').query(
        Q.where('user_id', user?.id ?? ''),
        Q.where('deleted_at', null),
        Q.sortBy('created_at', Q.desc)
      ),
    [database, user?.id]
  );

  // Subscribe to vehicles
  useEffect(() => {
    const subscription = vehiclesQuery.observeWithColumns([
      'id', 'name', 'brand', 'model', 'plate', 'current_odometer', 'fuel_type'
    ]).subscribe(setVehiclesList);
    return () => subscription.unsubscribe();
  }, [vehiclesQuery]);

  // Auto-select first vehicle
  useEffect(() => {
    if (vehiclesList.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(vehiclesList[0].id);
    } else if (vehiclesList.length === 0) {
      setSelectedVehicleId(null);
    }
  }, [vehiclesList, selectedVehicleId]);

  // Reactive fuel records for selected vehicle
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

  // Subscribe to fuel records
  useEffect(() => {
    if (!fuelRecordsQuery) {
      setFuelRecordsList([]);
      return;
    }
    const subscription = fuelRecordsQuery.observeWithColumns([
      'id', 'date', 'odometer', 'liters', 'price_per_liter', 'total_cost', 'fuel_type', 'is_full_tank'
    ]).subscribe(setFuelRecordsList);
    return () => subscription.unsubscribe();
  }, [fuelRecordsQuery]);

  // Reactive maintenance records for selected vehicle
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

  // Subscribe to maintenance records
  useEffect(() => {
    if (!maintenanceRecordsQuery) {
      setMaintenanceRecordsList([]);
      return;
    }
    const subscription = maintenanceRecordsQuery.observeWithColumns([
      'id', 'date', 'odometer', 'cost', 'next_due_odometer', 'next_due_date', 'service_type', 'description'
    ]).subscribe(setMaintenanceRecordsList);
    return () => subscription.unsubscribe();
  }, [maintenanceRecordsQuery]);

  // Reactive earnings records for selected vehicle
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

  // Subscribe to earnings
  useEffect(() => {
    if (!earningsQuery) {
      setEarningsList([]);
      return;
    }
    const subscription = earningsQuery.observeWithColumns([
      'id', 'platform', 'amount', 'km_driven', 'date'
    ]).subscribe(setEarningsList);
    return () => subscription.unsubscribe();
  }, [earningsQuery]);

  // Selected vehicle object
  const selectedVehicle = useMemo(
    () => vehiclesList.find((v: Vehicle) => v.id === selectedVehicleId) ?? null,
    [vehiclesList, selectedVehicleId]
  );

  // Calculations
  const currentMonthSpending = useMemo(() => {
    const fuelThisMonth = (fuelRecordsList || [])
      .filter((r: FuelRecord) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
    const maintenanceThisMonth = (maintenanceRecordsList || [])
      .filter((r: MaintenanceRecord) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    return fuelThisMonth + maintenanceThisMonth;
  }, [fuelRecordsList, maintenanceRecordsList]);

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
    const maintenanceInRange = (maintenanceRecordsList || [])
      .filter((r: MaintenanceRecord) => (r.odometer || 0) >= minOdo && (r.odometer || 0) <= maxOdo)
      .reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    const totalCost = fuelInRange + maintenanceInRange;

    return totalCost / distance;
  }, [fuelRecordsList, maintenanceRecordsList]);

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

  // Alertas de Manutenção e Documentos
  const maintenanceAlerts = useMemo(() => {
    if (!selectedVehicle || !maintenanceRecordsList.length) return [];

    const currentOdo = selectedVehicle.currentOdometer || 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Agrupar por service_type e pegar o mais recente de cada tipo
    const latestByType = new Map<string, MaintenanceRecord>();
    
    for (const record of maintenanceRecordsList) {
      const type = record.serviceType || 'Manutenção';
      const existing = latestByType.get(type);
      if (!existing || new Date(record.date) > new Date(existing.date)) {
        latestByType.set(type, record);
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

      // Verificar por KM - ignorar se next_due_odometer for null, undefined ou <= 0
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

      // Verificar por Data - ignorar se next_due_date for null, undefined, string vazia, 0, ou anterior a 2000
      if (isValidDueDate(record.nextDueDate)) {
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

      // Verificar alertas especiais para documentos críticos (Seguro, IPVA, CRLV, Vistoria GNV, etc.)
      let criticalAlert = null;
      let criticalDaysDiff: number | undefined;
      if (isValidDueDate(record.nextDueDate)) {
        const dueDate = new Date(record.nextDueDate);
        criticalDaysDiff = daysUntil(dueDate);
        criticalAlert = getCriticalDocumentAlert(type, criticalDaysDiff);
      }

      // Se houver alerta crítico de documento, ele tem prioridade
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
        // Priorizar o mais urgente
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

    // Ordenar: urgentes primeiro, depois por proximidade
    // Documentos críticos urgentes vêm primeiro
    return alerts.sort((a, b) => {
      // Críticos urgentes primeiro
      if (a.isCriticalDocument && a.status === 'urgent' && (!b.isCriticalDocument || b.status !== 'urgent')) return -1;
      if (b.isCriticalDocument && b.status === 'urgent' && (!a.isCriticalDocument || a.status !== 'urgent')) return 1;
      
      // Depois urgentes normais
      if (a.status === 'urgent' && b.status !== 'urgent') return -1;
      if (a.status !== 'urgent' && b.status === 'urgent') return 1;
      
      // Se ambos mesmo status, ordenar por kmDiff ou daysDiff menor
      const aVal = a.kmDiff ?? a.daysDiff ?? Infinity;
      const bVal = b.kmDiff ?? b.daysDiff ?? Infinity;
      return aVal - bVal;
    });
  }, [maintenanceRecordsList, selectedVehicle]);

  // Chart data
  const chartData = useMemo(() => {
    const fuel = (fuelRecordsList || [])
      .filter((r: FuelRecord) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
    const maintenance = (maintenanceRecordsList || [])
      .filter((r: MaintenanceRecord) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    const total = fuel + maintenance;
    if (total === 0) return { fuel: 0, maintenance: 0, fuelPct: 0, maintenancePct: 0 };
    return {
      fuel,
      maintenance,
      fuelPct: (fuel / total) * 100,
      maintenancePct: (maintenance / total) * 100,
    };
  }, [fuelRecordsList, maintenanceRecordsList]);

  // TCO Realista + Margem de Lucro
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

  // Lucro Líquido Real - Mês Atual
  const currentMonthProfit = useMemo(() => {
    const earningsThisMonth = (earningsList || [])
      .filter((r: DailyEarning) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: DailyEarning) => sum + (r.amount || 0), 0);
    
    const kmDrivenThisMonth = (earningsList || [])
      .filter((r: DailyEarning) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: DailyEarning) => sum + (r.kmDriven || 0), 0);
    
    const spendingThisMonth = currentMonthSpending;
    
    let suggestedReserve = 0;
    let reservePerKm = 0;
    if (tcoData && kmDrivenThisMonth > 0) {
      reservePerKm = tcoData.tcoEstimado;
      suggestedReserve = kmDrivenThisMonth * reservePerKm;
    } else if (tcoData && (fuelRecordsList || []).length >= 2) {
      const odometers = (fuelRecordsList || [])
        .filter((r: FuelRecord) => isInCurrentMonth(r.date))
        .map((r: FuelRecord) => r.odometer || 0);
      if (odometers.length >= 2) {
        const kmInMonth = Math.max(...odometers) - Math.min(...odometers);
        if (kmInMonth > 0) {
          reservePerKm = tcoData.tcoEstimado;
          suggestedReserve = kmInMonth * reservePerKm;
        }
      }
    }
    
    const netProfit = earningsThisMonth - spendingThisMonth - suggestedReserve;
    
    return {
      earnings: earningsThisMonth,
      spending: spendingThisMonth,
      netProfit,
      kmDriven: kmDrivenThisMonth,
      suggestedReserve,
      reservePerKm,
    };
  }, [earningsList, fuelRecordsList, currentMonthSpending, tcoData]);

  // Lucro Líquido Real - Total (todo o período)
  const totalProfit = useMemo(() => {
    const totalEarnings = (earningsList || []).reduce((sum: number, r: DailyEarning) => sum + (r.amount || 0), 0);
    const totalKmDriven = (earningsList || []).reduce((sum: number, r: DailyEarning) => sum + (r.kmDriven || 0), 0);
    
    const totalFuel = (fuelRecordsList || []).reduce((sum: number, r: FuelRecord) => sum + (r.totalCost || 0), 0);
    const totalMaintenance = (maintenanceRecordsList || []).reduce((sum: number, r: MaintenanceRecord) => sum + (r.cost || 0), 0);
    const totalSpending = totalFuel + totalMaintenance;
    
    let suggestedReserve = 0;
    let reservePerKm = 0;
    if (tcoData && totalKmDriven > 0) {
      reservePerKm = tcoData.tcoEstimado;
      suggestedReserve = totalKmDriven * reservePerKm;
    } else if (tcoData && (fuelRecordsList || []).length >= 2) {
      const odometers = (fuelRecordsList || []).map((r: FuelRecord) => r.odometer || 0);
      const totalKm = Math.max(...odometers) - Math.min(...odometers);
      if (totalKm > 0) {
        reservePerKm = tcoData.tcoEstimado;
        suggestedReserve = totalKm * reservePerKm;
      }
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
  }, [earningsList, fuelRecordsList, maintenanceRecordsList, tcoData]);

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
      });
    } catch (error) {
      console.error('Erro ao exportar CSV:', error);
      Alert.alert('Erro', 'Não foi possível exportar a planilha. Tente novamente.');
    } finally {
      setExporting(false);
    }
  };

  const profitMarginOptions = [50, 80, 100];

  if (!user) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-textSecondary">Carregando...</Text>
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={styles.content}>
      {/* Header */}
      <View className="flex-row items-center justify-between p-4 border-b border-border">
        <View className="flex-1">
          <Text className="text-2xl font-bold text-text">Dashboard</Text>
          <Text className="text-sm text-textSecondary">{user.email}</Text>
        </View>
        <View className="flex-row items-center gap-2">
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
              color={isOnline ? '#1E3A8A' : '#9CA3AF'}
              spin={isSyncing}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Vehicle Selector or Welcome */}
      {vehiclesList.length === 0 ? (
        <View className="m-4 p-6 bg-surface rounded-xl border border-border items-center">
          <Ionicons name="car-outline" size={48} color="#9CA3AF" className="mb-3" />
          <Text className="text-lg font-semibold text-text text-center mb-2">Nenhum veículo cadastrado</Text>
          <Text className="text-textSecondary text-center mb-4">
            Cadastre seu primeiro veículo na aba Garagem para começar a acompanhar gastos, manutenções e ganhos.
          </Text>
          <TouchableOpacity onPress={handleAddVehicle} className="bg-primary px-6 py-2 rounded-lg">
            <Text className="text-white font-semibold">Cadastrar Veículo</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          {/* Vehicle Chips */}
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
              {/* Alertas de Manutenção e Documentos */}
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
                          <View className={`flex-shrink-0 w-8 h-8 rounded-full flex-items-center justify-center ${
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
                                <Text className="text-xs text-textSecondary bg-slate-100 px-2 py-0.5 rounded">
                                  {alert.description}
                                </Text>
                              )}
                            </View>
                            <Text className={`text-sm mt-0.5 ${alert.status === 'urgent' ? 'text-red-600' : 'text-amber-700'}`}>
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
                    <View className="w-10 h-10 rounded-full bg-emerald-100 flex-items-center justify-center">
                      <Ionicons name="checkmark-circle-outline" size={24} color="#059669" />
                    </View>
                    <View className="flex-1">
                      <Text className="font-medium text-emerald-900">Manutenções e documentos em dia</Text>
                      <Text className="text-sm text-emerald-700 mt-0.5">Nenhum alerta pendente no momento</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Lucro Líquido Real Card - DESTAQUE */}
              <View className="m-4 p-4 bg-gradient-to-r from-emerald-50 to-teal-50 rounded-xl border border-emerald-200">
                <Text className="text-lg font-semibold text-emerald-900 mb-3 flex-row items-center gap-2">
                  <Ionicons name="cash-outline" size={22} color="#059669" />
                  Lucro Líquido Real
                </Text>
                
                {/* Mês Atual */}
                <View className="mb-4 p-3 bg-white rounded-lg border border-emerald-100">
                  <Text className="text-xs font-medium text-emerald-700 uppercase tracking-wider mb-2 text-center">Mês Atual</Text>
                  <View className="flex-row items-stretch justify-between">
                    <View className="flex-1 items-center justify-center px-1 border-r border-slate-200">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Ganhos</Text>
                      <Text className="text-base font-bold text-emerald-700 text-center mt-1">{formatCurrency(currentMonthProfit.earnings)}</Text>
                    </View>
                    <View className="flex-1 items-center justify-center px-1 border-r border-slate-200">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Gastos</Text>
                      <Text className="text-base font-bold text-red-600 text-center mt-1">{formatCurrency(currentMonthProfit.spending)}</Text>
                    </View>
                    <View className="flex-1 items-center justify-center px-1">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Lucro Líquido</Text>
                      <Text className={`text-base font-bold text-center mt-1 ${currentMonthProfit.netProfit >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                        {currentMonthProfit.netProfit >= 0 ? '+' : ''}{formatCurrency(currentMonthProfit.netProfit)}
                      </Text>
                    </View>
                  </View>
                  {currentMonthProfit.kmDriven > 0 && currentMonthProfit.suggestedReserve > 0 && (
                    <View className="mt-3 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <Ionicons name="car-outline" size={20} color="#059669" />
                        <View>
                          <Text className="text-xs text-emerald-700 font-medium">Reserva Sugerida do Carro</Text>
                          <Text className="text-sm text-emerald-900">
                            {formatNumber(currentMonthProfit.kmDriven)} km × R$ {currentMonthProfit.reservePerKm.toFixed(2).replace('.', ',')}/km
                          </Text>
                          <Text className="text-xs text-emerald-600 mt-0.5">(já descontada do lucro)</Text>
                        </View>
                      </View>
                      <Text className="text-lg font-bold text-emerald-700">{formatCurrency(currentMonthProfit.suggestedReserve)}</Text>
                    </View>
                  )}
                </View>

                {/* Total */}
                <View className="p-3 bg-white rounded-lg border border-teal-100">
                  <Text className="text-xs font-medium text-teal-700 uppercase tracking-wider mb-2 text-center">Total (Todo Período)</Text>
                  <View className="flex-row items-stretch justify-between">
                    <View className="flex-1 items-center justify-center px-1 border-r border-slate-200">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Ganhos</Text>
                      <Text className="text-base font-bold text-teal-700 text-center mt-1">{formatCurrency(totalProfit.earnings)}</Text>
                    </View>
                    <View className="flex-1 items-center justify-center px-1 border-r border-slate-200">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Gastos</Text>
                      <Text className="text-base font-bold text-red-600 text-center mt-1">{formatCurrency(totalProfit.spending)}</Text>
                    </View>
                    <View className="flex-1 items-center justify-center px-1">
                      <Text className="text-xs text-slate-600 text-center" numberOfLines={1}>Lucro Líquido</Text>
                      <Text className={`text-base font-bold text-center mt-1 ${totalProfit.netProfit >= 0 ? 'text-teal-600' : 'text-red-500'}`}>
                        {totalProfit.netProfit >= 0 ? '+' : ''}{formatCurrency(totalProfit.netProfit)}
                      </Text>
                    </View>
                  </View>
                  {totalProfit.kmDriven > 0 && totalProfit.suggestedReserve > 0 && (
                    <View className="mt-3 bg-teal-50 border border-teal-200 rounded-lg p-3 flex-row items-center justify-between">
                      <View className="flex-row items-center gap-2">
                        <Ionicons name="car-outline" size={20} color="#0D9488" />
                        <View>
                          <Text className="text-xs text-teal-700 font-medium">Reserva Sugerida do Carro</Text>
                          <Text className="text-sm text-teal-900">
                            {formatNumber(totalProfit.kmDriven)} km × R$ {totalProfit.reservePerKm.toFixed(2).replace('.', ',')}/km
                          </Text>
                          <Text className="text-xs text-teal-600 mt-0.5">(já descontada do lucro)</Text>
                        </View>
                      </View>
                      <Text className="text-lg font-bold text-teal-700">{formatCurrency(totalProfit.suggestedReserve)}</Text>
                    </View>
                  )}
                </View>
              </View>

              {/* TCO + Margem Card */}
              {tcoData && (
                <View className="m-4 p-4 bg-surface rounded-xl border border-border">
                  <View className="flex-row justify-center items-center w-full mb-3">
                    <Text className="text-lg font-semibold text-text text-center w-full" style={{ textAlign: 'center' }}>Meta de Corrida (TCO + Margem)</Text>
                  </View>
                  <View className="grid grid-cols-2 gap-3 mb-4">
                    <View className="bg-white p-3 rounded-lg border border-slate-200 items-center">
                      <Text className="text-xs text-textSecondary mb-1 text-center">Custo Total Estimado (TCO)</Text>
                      <Text className="text-xl font-bold text-slate-900 text-center">
                        R$ {tcoData.tcoEstimado.toFixed(2).replace('.', ',')} / km
                      </Text>
                    </View>
                    <View className="bg-white p-3 rounded-lg border border-slate-200 items-center">
                      <Text className="text-xs text-textSecondary mb-1 text-center">Aceite corridas acima de</Text>
                      <Text className="text-2xl font-bold text-primary text-center">
                        R$ {tcoData.minRatePerKm.toFixed(2).replace('.', ',')} / km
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
                          className={`flex-1 py-3 px-2 rounded-lg border items-center justify-center font-semibold ${
                            profitMargin === margin
                              ? 'bg-primary border-primary text-white'
                              : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        >
                          <Text className="text-lg" numberOfLines={1}>{margin}%</Text>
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

              {/* Main Indicators Grid 2x2 */}
              <View className="px-4 pb-4 grid grid-cols-2 gap-3">
                {/* Gasto no Mês Atual */}
                <View className="bg-surface p-4 rounded-xl border border-border items-center">
                  <Text className="text-sm text-textSecondary mb-1 text-center">Gasto no Mês Atual</Text>
                  <Text className="text-2xl font-bold text-text text-center">{formatCurrency(currentMonthSpending)}</Text>
                </View>

                {/* Custo por Km */}
                <View className="bg-surface p-4 rounded-xl border border-border items-center">
                  <Text className="text-sm text-textSecondary mb-1 text-center">Custo por Km</Text>
                  <Text className="text-2xl font-bold text-text text-center">
                    {costPerKm !== null ? `R$ ${costPerKm.toFixed(2).replace('.', ',')}` : '--'}
                  </Text>
                </View>

                {/* Consumo Médio */}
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

                {/* Próxima Manutenção */}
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

              {/* Chart Section */}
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
                      {/* Fuel Bar */}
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

                      {/* Maintenance Bar */}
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

              {/* Export CSV Button */}
              <View className="px-4 pb-6">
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
                    color={exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0) ? '#9CA3AF' : '#1E3A8A'}
                    spin={exporting}
                  />
                  <Text
                    className={`font-medium ${
                      exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0)
                        ? 'text-textSecondary'
                        : 'text-primary'
                    }`}
                  >
                    {exporting ? 'Exportando...' : 'Exportar Planilha (CSV)'}
                  </Text>
                </TouchableOpacity>
                {(fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0 && earningsList.length === 0) && (
                  <Text className="text-xs text-textSecondary text-center mt-2">
                    Nenhum lançamento para exportar. Cadastre abastecimentos, manutenções ou ganhos.
                  </Text>
                )}
              </View>
            </>
          )}
        </>
      )}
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
