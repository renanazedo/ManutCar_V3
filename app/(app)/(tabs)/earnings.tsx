import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Keyboard,
  FlatList,
  Platform,
} from 'react-native';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import Vehicle from '@/database/models/Vehicle';
import DailyEarning from '@/database/models/DailyEarning';

const PLATFORMS = ['Uber', '99', 'InDrive', 'Particular'] as const;
type PlatformType = typeof PLATFORMS[number];

const PLATFORM_STYLES: Record<PlatformType, string> = {
  Uber: 'bg-slate-900 border-slate-900',
  '99': 'bg-red-600 border-red-600',
  InDrive: 'bg-orange-500 border-orange-500',
  Particular: 'bg-emerald-600 border-emerald-600',
};

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatNumber(value: number): string {
  return value.toLocaleString('pt-BR');
}

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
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

export default function Earnings() {
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();

  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DailyEarning | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [platform, setPlatform] = useState<PlatformType>('Uber');
  const [amount, setAmount] = useState('');
  const [kmDriven, setKmDriven] = useState('');
  const [notes, setNotes] = useState('');
  const [vehiclesList, setVehiclesList] = useState<Vehicle[]>([]);
  const [earningsList, setEarningsList] = useState<DailyEarning[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [dbReady, setDbReady] = useState(false);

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
      'id', 'name', 'plate'
    ]).subscribe((vehicles) => {
      setVehiclesList(vehicles);
    });
    return () => subscription.unsubscribe();
  }, [vehiclesQuery]);

  useEffect(() => {
    if (vehiclesList.length === 0) {
      if (selectedVehicleId !== null) setSelectedVehicleId(null);
      return;
    }
    if (!vehiclesList.some(vehicle => vehicle.id === selectedVehicleId)) {
      setSelectedVehicleId(vehiclesList[0].id);
    }
  }, [vehiclesList, selectedVehicleId]);

  // Aguarda database pronto e depois subscreve earnings
  useEffect(() => {
    let mounted = true;

    const initializeEarnings = async () => {
      try {
        await database.collections.get<DailyEarning>('daily_earnings').query().fetchCount();
        if (!mounted) return;
        setDbReady(true);
      } catch (error) {
        console.error('[Earnings] Falha ao inicializar database:', error);
        if (mounted) {
          setErrorMsg('Erro ao preparar banco de dados. Reinicie o app.');
          setLoading(false);
        }
      }
    };

    initializeEarnings();

    return () => {
      mounted = false;
    };
  }, [database]);

  // Reactive earnings query for selected vehicle
  const earningsQuery = useMemo(() => {
    if (!selectedVehicleId || !dbReady) return null;
    const collection = database.collections.get<DailyEarning>('daily_earnings');
    if (!collection) return null;
    return collection.query(
      Q.where('vehicle_id', selectedVehicleId),
      Q.where('deleted_at', null),
      Q.sortBy('date', Q.desc)
    );
  }, [database, selectedVehicleId, dbReady]);

  // Subscribe to earnings
  useEffect(() => {
    if (!earningsQuery) {
      setEarningsList([]);
      setLoading(false);
      return;
    }
    const subscription = earningsQuery.observeWithColumns([
      'id', 'platform', 'amount', 'km_driven', 'date', 'notes'
    ]).subscribe(
      (earnings) => {
        setEarningsList(earnings);
        setLoading(false);
      },
      (error) => {
        console.error('[Earnings] Erro na subscription de earnings:', error);
        setErrorMsg(`Erro ao carregar ganhos: ${error instanceof Error ? error.message : String(error)}`);
        setLoading(false);
      }
    );
    return () => subscription.unsubscribe();
  }, [earningsQuery]);

  const selectedVehicle = useMemo(
    () => vehiclesList.find((v: Vehicle) => v.id === selectedVehicleId) ?? null,
    [vehiclesList, selectedVehicleId]
  );

  const handleSync = async () => {
    await syncNow();
  };

  const resetForm = () => {
    setEditingRecord(null);
    setPlatform('Uber');
    setAmount('');
    setKmDriven('');
    setNotes('');
    setShowForm(false);
    setErrorMsg('');
    Keyboard.dismiss();
  };

  const populateFormForEdit = (record: DailyEarning) => {
    setEditingRecord(record);
    setPlatform(record.platform as PlatformType);
    setAmount(record.amount.toString());
    setKmDriven(record.kmDriven != null ? record.kmDriven.toString() : '');
    setNotes((record.notes ?? '') as string);
    setShowForm(true);
    setErrorMsg('');
  };

  const validateForm = (): boolean => {
    if (!user?.id) {
      setErrorMsg('Usuário não autenticado. Faça login novamente.');
      return false;
    }
    if (!selectedVehicleId) {
      setErrorMsg('Nenhum veículo selecionado. Cadastre um veículo na aba Garagem.');
      return false;
    }
    if (!amount.trim()) {
      setErrorMsg('Informe o ganho líquido do turno.');
      return false;
    }
    const amountValue = parseFloat(amount.replace(',', '.'));
    if (isNaN(amountValue) || amountValue <= 0) {
      setErrorMsg('Ganho deve ser um valor positivo.');
      return false;
    }
    setErrorMsg('');
    return true;
  };

  const handleSave = useCallback(async () => {
    if (!validateForm()) return;

    const amountValue = parseFloat(amount.replace(',', '.'));
    const kmValue = kmDriven.trim() ? parseFloat(kmDriven.replace(',', '.')) : 0;
    const now = new Date();

    try {
      if (editingRecord) {
        await database.write(async () => {
          await editingRecord.update((record) => {
            record.platform = platform;
            record.amount = amountValue;
            record.kmDriven = kmValue;
            record.notes = notes.trim() || '';
            // updatedAt is @readonly - managed automatically by WatermelonDB
          });
        });
      } else {
        const earningsCollection = database.collections.get<DailyEarning>('daily_earnings');
        if (!earningsCollection) {
          const msg = 'Tabela de ganhos não disponível. Aguarde a inicialização do banco.';
          setErrorMsg(msg);
          Alert.alert('Erro', msg);
          return;
        }
        // Ensure vehicleId is set to the active vehicle's exact local id
        const vehicleId = selectedVehicleId!;
        if (!vehicleId) {
          setErrorMsg('Veículo não selecionado.');
          return;
        }
        await database.write(async () => {
          await earningsCollection.create((record) => {
            record.userId = user!.id;
            record.vehicleId = vehicleId;
            record.platform = platform;
            record.amount = amountValue;
            record.kmDriven = kmValue;
            record.date = now;
            record.notes = notes.trim() || '';
            // createdAt and updatedAt are @readonly - managed automatically
          });
        });
      }
      resetForm();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[Earnings] Erro ao salvar ganho:', error);
      const userMsg = `Não foi possível salvar: ${errorMessage}`;
      setErrorMsg(userMsg);
      Alert.alert('Erro ao Salvar', userMsg, [{ text: 'OK' }]);
    }
  }, [amount, kmDriven, notes, platform, editingRecord, selectedVehicleId, user?.id, database]);

  const handleDelete = async (record: DailyEarning) => {
    const confirmed = await confirmDelete('Deseja realmente excluir este registro de ganho?');
    if (!confirmed) return;

    try {
      // Optimistic update - remove from local list immediately
      setEarningsList(prev => prev.filter(e => e.id !== record.id));

      await database.write(async () => {
        await record.markAsDeleted();
      });

      // Trigger sync after deletion
      if (isOnline) {
        await syncNow();
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[Earnings] Erro ao excluir ganho:', error);
      Alert.alert('Erro ao Excluir', `Não foi possível excluir: ${errorMessage}`, [{ text: 'OK' }]);
      // Re-fetch would happen via subscription, but we could also re-add optimistically if needed
    }
  };

  const getPlatformColor = (platform: string): string => {
    switch (platform) {
      case 'Uber': return '#000000';
      case '99': return '#EA1D2C';
      case 'InDrive': return '#FF6B00';
      case 'Particular': return '#059669';
      default: return '#64748B';
    }
  };

  const getPlatformTextColor = (platform: string): string => {
    switch (platform) {
      case 'Uber': return '#FFFFFF';
      case '99': return '#FFFFFF';
      case 'InDrive': return '#FFFFFF';
      case 'Particular': return '#FFFFFF';
      default: return '#FFFFFF';
    }
  };

  if (!user) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-textSecondary">Carregando...</Text>
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Header */}
      <View className="flex-row items-center justify-between p-4 border-b border-border">
        <View className="flex-1">
          <Text className="text-2xl font-bold text-text">Ganhos Diários</Text>
          <Text className="text-sm text-textSecondary">{selectedVehicle?.name} - {selectedVehicle?.plate}</Text>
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
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Vehicle Selector */}
      {vehiclesList.length > 1 && (
        <View className="px-4 py-2">
          <FlatList<Vehicle>
            data={vehiclesList}
            keyExtractor={(item) => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 4, gap: 8 }}
            renderItem={({ item }: { item: Vehicle }) => (
              <TouchableOpacity
                onPress={() => {
                  setSelectedVehicleId(item.id);
                  setEditingRecord(null);
                  setShowForm(false);
                }}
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
      )}

      {/* Quick Form */}
      <TouchableOpacity
        onPress={() => {
          if (!editingRecord) {
            resetForm();
            setShowForm(true);
          }
        }}
        className={`m-4 p-4 rounded-xl border-2 border-dashed flex-row items-center justify-center gap-2 ${
          showForm || editingRecord ? 'hidden' : ''
        }`}
      >
        <Ionicons name="add-circle-outline" size={24} color="#1E3A8A" />
        <Text className="text-primary font-semibold">Lançar Ganho do Turno</Text>
      </TouchableOpacity>

      {showForm && (
        <View className="m-4 p-4 bg-surface rounded-xl border border-border">
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-lg font-semibold text-text">
              {editingRecord ? 'Editar Ganho' : 'Novo Ganho do Turno'}
            </Text>
            <TouchableOpacity onPress={resetForm}>
              <Ionicons name="close-outline" size={24} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Platform Chips */}
          <View className="mb-4">
            <Text className="text-sm font-medium text-text mb-2">Plataforma</Text>
            <View className="flex-row gap-2 flex-wrap">
              {PLATFORMS.map((p) => (
                <TouchableOpacity
                  key={p}
                  onPress={() => setPlatform(p)}
                  className={`px-4 py-2 rounded-lg border-2 items-center justify-center ${
                    platform === p
                      ? PLATFORM_STYLES[p]
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <Text
                    className={`font-semibold text-sm ${
                      platform === p ? 'text-white' : 'text-slate-800'
                    }`}
                  >
                    {p}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Vehicle Selector in Form (if multiple) */}
          {vehiclesList.length > 1 && (
            <View className="mb-4">
              <Text className="text-sm font-medium text-text mb-2">Veículo</Text>
              <View className="flex-row gap-2 flex-wrap">
                {vehiclesList.map((v) => (
                  <TouchableOpacity
                    key={v.id}
                    onPress={() => setSelectedVehicleId(v.id)}
                    className={`px-4 py-2 rounded-lg border-2 items-center justify-center ${
                      v.id === selectedVehicleId
                        ? 'border-primary bg-primary/10'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    <Text
                      className={`font-medium text-sm ${
                        v.id === selectedVehicleId ? 'text-primary' : 'text-slate-800'
                      }`}
                    >
                      {v.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Amount Input */}
          <View className="mb-4">
            <Text className="text-sm font-medium text-text mb-2">Ganho Líquido do Turno (R$) *</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="Ex: 150,00"
              placeholderTextColor="#64748B"
              style={{ color: '#0F172A' }}
              className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-lg font-medium"
              keyboardType="decimal-pad"
              autoFocus
            />
          </View>

          {/* Km Driven Input */}
          <View className="mb-4">
            <Text className="text-sm font-medium text-text mb-2">Km Rodados no Turno (opcional)</Text>
            <TextInput
              value={kmDriven}
              onChangeText={setKmDriven}
              placeholder="Ex: 85"
              placeholderTextColor="#64748B"
              style={{ color: '#0F172A' }}
              className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-lg font-medium"
              keyboardType="decimal-pad"
            />
          </View>

          {/* Notes Input */}
          <View className="mb-4">
            <Text className="text-sm font-medium text-text mb-2">Observações (opcional)</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Ex: Turno noite, chuva forte..."
              placeholderTextColor="#64748B"
              style={{ color: '#0F172A' }}
              className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-base"
              multiline
              numberOfLines={3}
            />
          </View>

          {/* Error Message */}
          {errorMsg && (
            <View className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg">
              <Text className="text-sm text-red-700 text-center">{errorMsg}</Text>
            </View>
          )}

          {/* Save Button */}
          <TouchableOpacity
            onPress={handleSave}
            className="w-full bg-primary py-3 rounded-lg flex-row items-center justify-center gap-2"
          >
            <Ionicons name={editingRecord ? 'save-outline' : 'cash-outline'} size={20} color="white" />
            <Text className="text-white font-semibold text-lg">
              {editingRecord ? 'Atualizar' : 'Salvar Ganho'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Earnings List */}
      <View className="px-4">
        {loading ? (
          <View className="items-center py-8">
            <Ionicons name="refresh-circle" size={32} color="#9CA3AF" />
            <Text className="text-textSecondary mt-2">Carregando ganhos...</Text>
          </View>
        ) : !dbReady ? (
          <View className="items-center py-8">
            <Ionicons name="refresh-circle" size={32} color="#9CA3AF" />
            <Text className="text-textSecondary mt-2">Preparando banco de dados...</Text>
          </View>
        ) : earningsList.length === 0 ? (
          <View className="items-center py-12">
            <Ionicons name="cash-outline" size={48} color="#9CA3AF" className="mb-3" />
            <Text className="text-lg font-medium text-textSecondary text-center">
              Nenhum ganho lançado
            </Text>
            <Text className="text-textSecondary text-center mt-1">
              Toque em "Lançar Ganho do Turno" para começar
            </Text>
          </View>
        ) : (
          earningsList.map((item) => (
            <View key={item.id} className="bg-white rounded-xl border border-slate-200 p-4 mb-3 shadow-sm">
              <View className="flex-row justify-between items-start mb-3">
                <View className="flex-row items-center gap-2">
                  <View
                    className="w-8 h-8 rounded-lg flex-row items-center justify-center"
                    style={{ backgroundColor: getPlatformColor(item.platform) }}
                  >
                    <Text className="text-xs font-bold" style={{ color: getPlatformTextColor(item.platform) }}>
                      {item.platform === 'Uber' ? 'UB' : item.platform === '99' ? '99' : item.platform === 'InDrive' ? 'ID' : 'PR'}
                    </Text>
                  </View>
                  <View>
                    <Text className="font-semibold text-text">{item.platform}</Text>
                    <Text className="text-xs text-textSecondary">{formatDate(item.date)}</Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-2">
                  <TouchableOpacity
                    onPress={() => populateFormForEdit(item)}
                    className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200"
                  >
                    <Text className="text-slate-700 font-semibold text-sm">Editar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDelete(item)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    className="bg-red-50 px-3 py-1.5 rounded-lg border border-red-200"
                  >
                    <Text className="text-red-600 font-semibold text-sm">Excluir</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-4">
                  <View className="flex-row items-center gap-1">
                    <Ionicons name="cash-outline" size={18} color="#059669" />
                    <Text className="text-xl font-bold text-emerald-700">{formatCurrency(item.amount)}</Text>
                  </View>
                  {item.kmDriven && item.kmDriven > 0 && (
                    <View className="flex-row items-center gap-1 border-l border-slate-200 pl-4">
                      <Ionicons name="speedometer-outline" size={18} color="#64748B" />
                      <Text className="text-slate-700 font-medium">{formatNumber(item.kmDriven)} km</Text>
                    </View>
                  )}
                </View>
              </View>

              {item.notes && (
                <View className="mt-3 pt-3 border-t border-slate-100">
                  <Text className="text-sm text-textSecondary">{item.notes}</Text>
                </View>
              )}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}
