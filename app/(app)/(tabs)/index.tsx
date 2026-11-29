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
import { findVehicleTco } from '@/constants/vehicleCatalog';
import { exportToCsv } from '@/utils/exportCsv';

const FUEL_TYPES_LIQUID = ['Flex', 'Gasolina', 'Etanol', 'Diesel'];
const FUEL_TYPES_GNV = ['GNV'];
const FUEL_TYPES_ELECTRIC = ['Elétrico'];

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatNumber(value: number): string {
  return value.toLocaleString('pt-BR');
}

function formatConsumption(value: number): string {
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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

export default function Dashboard() {
  const router = useRouter();
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();

  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [vehiclesList, setVehiclesList] = useState<Vehicle[]>([]);
  const [fuelRecordsList, setFuelRecordsList] = useState<FuelRecord[]>([]);
  const [maintenanceRecordsList, setMaintenanceRecordsList] = useState<MaintenanceRecord[]>([]);
  const [profitMargin, setProfitMargin] = useState(80); // Default 80%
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
  const fuelRecordsQuery = useMemo(
    () =>
      selectedVehicleId
        ? database.collections.get<FuelRecord>('fuel_records').query(
            Q.where('vehicle_id', selectedVehicleId),
            Q.where('deleted_at', null),
            Q.sortBy('odometer', Q.asc)
          )
        : null,
    [database, selectedVehicleId]
  );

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
  const maintenanceRecordsQuery = useMemo(
    () =>
      selectedVehicleId
        ? database.collections.get<MaintenanceRecord>('maintenance_records').query(
            Q.where('vehicle_id', selectedVehicleId),
            Q.where('deleted_at', null),
            Q.sortBy('date', Q.desc)
          )
        : null,
    [database, selectedVehicleId]
  );

  // Subscribe to maintenance records
  useEffect(() => {
    if (!maintenanceRecordsQuery) {
      setMaintenanceRecordsList([]);
      return;
    }
    const subscription = maintenanceRecordsQuery.observeWithColumns([
      'id', 'date', 'odometer', 'cost', 'next_due_odometer'
    ]).subscribe(setMaintenanceRecordsList);
    return () => subscription.unsubscribe();
  }, [maintenanceRecordsQuery]);

  // Selected vehicle object
  const selectedVehicle = useMemo(
    () => vehiclesList.find((v: Vehicle) => v.id === selectedVehicleId) ?? null,
    [vehiclesList, selectedVehicleId]
  );

  // Calculations
  const currentMonthSpending = useMemo(() => {
    const { start, end } = getCurrentMonthRange();
    const fuelThisMonth = fuelRecordsList
      .filter((r: FuelRecord) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: FuelRecord) => sum + r.totalCost, 0);
    const maintenanceThisMonth = maintenanceRecordsList
      .filter((r: MaintenanceRecord) => isInCurrentMonth(r.date))
      .reduce((sum: number, r: MaintenanceRecord) => sum + r.cost, 0);
    return fuelThisMonth + maintenanceThisMonth;
  }, [fuelRecordsList, maintenanceRecordsList]);

  const costPerKm = useMemo(() => {
    if (fuelRecordsList.length < 2) return null;
    const odometers = fuelRecordsList.map((r: FuelRecord) => r.odometer);
    const minOdo = Math.min(...odometers);
    const maxOdo = Math.max(...odometers);
    const distance = maxOdo - minOdo;
    if (distance <= 0) return null;

    // Total cost in this range (fuel + maintenance)
    const fuelInRange = fuelRecordsList
      .filter((r: FuelRecord) => r.odometer >= minOdo && r.odometer <= maxOdo)
      .reduce((sum: number, r: FuelRecord) => sum + r.totalCost, 0);
    const maintenanceInRange = maintenanceRecordsList
      .filter((r: MaintenanceRecord) => r.odometer >= minOdo && r.odometer <= maxOdo)
      .reduce((sum: number, r: MaintenanceRecord) => sum + r.cost, 0);
    const totalCost = fuelInRange + maintenanceInRange;

    return totalCost / distance;
  }, [fuelRecordsList, maintenanceRecordsList]);

  const consumptionByType = useMemo(() => {
    if (fuelRecordsList.length < 2) return { liquid: null, gnv: null, electric: null };

    const liquidDeltas: number[] = [];
    const liquidLiters: number[] = [];
    const gnvDeltas: number[] = [];
    const gnvLiters: number[] = [];
    const electricDeltas: number[] = [];
    const electricKwh: number[] = [];

    for (let i = 1; i < fuelRecordsList.length; i++) {
      const prev = fuelRecordsList[i - 1];
      const curr = fuelRecordsList[i];
      const deltaKm = curr.odometer - prev.odometer;
      if (deltaKm <= 0) continue;

      if (FUEL_TYPES_LIQUID.includes(prev.fuelType) && prev.isFullTank) {
        liquidDeltas.push(deltaKm);
        liquidLiters.push(prev.liters);
      } else if (FUEL_TYPES_GNV.includes(prev.fuelType) && prev.isFullTank) {
        gnvDeltas.push(deltaKm);
        gnvLiters.push(prev.liters); // liters field stores m³ for GNV
      } else if (FUEL_TYPES_ELECTRIC.includes(prev.fuelType) && prev.isFullTank) {
        electricDeltas.push(deltaKm);
        electricKwh.push(prev.liters); // liters field stores kWh for Electric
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
    const currentOdo = selectedVehicle.currentOdometer;
    const withDue = maintenanceRecordsList.filter((r: MaintenanceRecord) => r.nextDueOdometer && r.nextDueOdometer > 0);
    if (withDue.length === 0) return null;

    // Find closest (smallest positive difference, or smallest negative if all overdue)
    let closest = withDue[0];
    let minDiff = closest.nextDueOdometer - currentOdo;

    for (const m of withDue) {
      const diff = m.nextDueOdometer - currentOdo;
      if (diff >= 0) {
        if (minDiff < 0 || diff < minDiff) {
          minDiff = diff;
          closest = m;
        }
      } else if (minDiff < 0 && diff > minDiff) {
        // Both overdue, pick the least overdue (closest to zero)
        minDiff = diff;
        closest = m;
      }
    }

    return {
      record: closest,
      kmDiff: minDiff,
    };
  }, [maintenanceRecordsList, selectedVehicle]);

  // Chart data
  const chartData = useMemo(() => {
    const { start, end } = getCurrentMonthRange();
    const fuel = fuelRecordsList
      .filter((r: FuelRecord) => r.date >= start && r.date <= end)
      .reduce((sum: number, r: FuelRecord) => sum + r.totalCost, 0);
    const maintenance = maintenanceRecordsList
      .filter((r: MaintenanceRecord) => r.date >= start && r.date <= end)
      .reduce((sum: number, r: MaintenanceRecord) => sum + r.cost, 0);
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
    );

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
    
    const hasData = fuelRecordsList.length > 0 || maintenanceRecordsList.length > 0;
    if (!hasData) {
      Alert.alert(
        'Nenhum dado para exportar',
        'Este veículo não possui abastecimentos nem manutenções cadastrados.',
        [{ text: 'OK' }]
      );
      return;
    }

    setExporting(true);
    try {
      await exportToCsv({
        vehicle: selectedVehicle,
        fuelRecords: fuelRecordsList,
        maintenanceRecords: maintenanceRecordsList,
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
          {/* Sync Status */}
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
            Cadastre seu primeiro veículo na aba Garagem para começar a acompanhar gastos e manutenções.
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
              {/* TCO + Margem Card */}
              {tcoData && (
                <View className="m-4 p-4 bg-surface rounded-xl border border-border">
                  <View className="flex-row justify-between items-center mb-3">
                    <Text className="text-lg font-semibold text-text">Meta de Corrida (TCO + Margem)</Text>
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
                <View className="bg-surface p-4 rounded-xl border border-border">
                  <Text className="text-sm text-textSecondary mb-1">Gasto no Mês Atual</Text>
                  <Text className="text-2xl font-bold text-text">{formatCurrency(currentMonthSpending)}</Text>
                </View>

                {/* Custo por Km */}
                <View className="bg-surface p-4 rounded-xl border border-border">
                  <Text className="text-sm text-textSecondary mb-1">Custo por Km</Text>
                  <Text className="text-2xl font-bold text-text">
                    {costPerKm !== null ? `R$ ${costPerKm.toFixed(2).replace('.', ',')}` : '--'}
                  </Text>
                </View>

                {/* Consumo Médio */}
                <View className="bg-surface p-4 rounded-xl border border-border">
                  <Text className="text-sm text-textSecondary mb-1">Consumo Médio</Text>
                  <View className="space-y-1">
                    {consumptionByType.liquid !== null && (
                      <Text className="text-lg font-semibold text-text">
                        {formatConsumption(consumptionByType.liquid)} km/L
                      </Text>
                    )}
                    {consumptionByType.gnv !== null && (
                      <Text className="text-lg font-semibold text-text">
                        {formatConsumption(consumptionByType.gnv)} km/m³
                      </Text>
                    )}
                    {consumptionByType.electric !== null && (
                      <Text className="text-lg font-semibold text-text">
                        {formatConsumption(consumptionByType.electric)} km/kWh
                      </Text>
                    )}
                    {consumptionByType.liquid === null &&
                      consumptionByType.gnv === null &&
                      consumptionByType.electric === null && (
                        <Text className="text-lg font-semibold text-textSecondary">--</Text>
                      )}
                  </View>
                </View>

                {/* Próxima Manutenção */}
                <View className="bg-surface p-4 rounded-xl border border-border">
                  <Text className="text-sm text-textSecondary mb-1">Próxima Manutenção</Text>
                  {nextMaintenance ? (
                    <Text className="text-lg font-semibold text-text">
                      {nextMaintenance.kmDiff >= 0
                        ? `Faltam ${formatNumber(nextMaintenance.kmDiff)} km`
                        : `Vencida há ${formatNumber(Math.abs(nextMaintenance.kmDiff))} km`}
                    </Text>
                  ) : (
                    <Text className="text-lg font-semibold text-textSecondary">--</Text>
                  )}
                </View>
              </View>

              {/* Chart Section */}
              <View className="px-4 pb-6">
                <Text className="text-lg font-semibold text-text mb-3">Comparativo de Gastos (Mês Atual)</Text>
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
                  disabled={exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0)}
                  className={`w-full py-3 rounded-xl border border-border flex-row items-center justify-center gap-2 ${
                    exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0)
                      ? 'bg-surface opacity-60'
                      : 'bg-surface'
                  }`}
                >
                  <Ionicons
                    name={exporting ? 'cloud-download-outline' : 'document-outline'}
                    size={22}
                    color={exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0) ? '#9CA3AF' : '#1E3A8A'}
                    spin={exporting}
                  />
                  <Text
                    className={`font-medium ${
                      exporting || (fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0)
                        ? 'text-textSecondary'
                        : 'text-primary'
                    }`}
                  >
                    {exporting ? 'Exportando...' : 'Exportar Planilha (CSV)'}
                  </Text>
                </TouchableOpacity>
                {(fuelRecordsList.length === 0 && maintenanceRecordsList.length === 0) && (
                  <Text className="text-xs text-textSecondary text-center mt-2">
                    Nenhum lançamento para exportar. Cadastre abastecimentos ou manutenções.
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
