import { View, Text, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import { useState, useEffect, useMemo } from 'react';
import Vehicle from '@/database/models/Vehicle';
import FuelRecord from '@/database/models/FuelRecord';

export default function Fuel() {
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [fuelRecords, setFuelRecords] = useState<FuelRecord[]>([]);

  const [odometer, setOdometer] = useState('');
  const [liters, setLiters] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [fullTank, setFullTank] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) {
      setVehicles([]);
      return;
    }

    const subscription = database.get<Vehicle>('vehicles')
      .query(
        Q.where('user_id', user.id),
        Q.where('deleted_at', null),
        Q.sortBy('created_at', Q.desc)
      )
      .observe()
      .subscribe((vs) => {
        setVehicles(vs);
        if (vs.length > 0 && !selectedVehicleId) {
          setSelectedVehicleId(vs[0].id);
        }
      });

    return () => subscription.unsubscribe();
  }, [database, user?.id]);

  useEffect(() => {
    if (!selectedVehicleId) {
      setFuelRecords([]);
      return;
    }

    const subscription = database.get<FuelRecord>('fuel_records')
      .query(
        Q.where('vehicle_id', selectedVehicleId),
        Q.where('deleted_at', null),
        Q.sortBy('date', Q.desc)
      )
      .observe()
      .subscribe(setFuelRecords);

    return () => subscription.unsubscribe();
  }, [database, selectedVehicleId]);

  const selectedVehicle = useMemo(() => vehicles.find(v => v.id === selectedVehicleId), [vehicles, selectedVehicleId]);

  const parseNumber = (value: string) => {
    return Number(value.replace(',', '.'));
  };

  const pricePerLiter = useMemo(() => {
    const l = parseNumber(liters);
    const t = parseNumber(totalAmount);
    if (l > 0 && t > 0) {
      return (t / l).toFixed(2);
    }
    return null;
  }, [liters, totalAmount]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  const formatOdometer = (value: number) => {
    return new Intl.NumberFormat('pt-BR').format(value) + ' km';
  };

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  };

  const handleSave = async () => {
    if (!user?.id || !selectedVehicle) return;

    const odometerValue = parseNumber(odometer);
    const litersValue = parseNumber(liters);
    const totalAmountValue = parseNumber(totalAmount);

    if (isNaN(odometerValue) || odometerValue <= 0) return;
    if (isNaN(litersValue) || litersValue <= 0) return;
    if (isNaN(totalAmountValue) || totalAmountValue <= 0) return;

    setSaving(true);
    try {
      await database.write(async () => {
        await database.get<FuelRecord>('fuel_records').create((record) => {
          record.userId = user.id;
          record.vehicleId = selectedVehicle.id;
          record.date = new Date();
          record.odometer = odometerValue;
          record.liters = litersValue;
          record.totalCost = totalAmountValue;
          record.pricePerLiter = totalAmountValue / litersValue;
          record.fuelType = selectedVehicle.fuelType;
          record.isFullTank = fullTank;
          record.stationName = '';
          record.notes = '';
        });

        if (odometerValue > selectedVehicle.currentOdometer) {
          await selectedVehicle.update((v) => {
            v.currentOdometer = odometerValue;
          });
        }
      });

      setOdometer('');
      setLiters('');
      setTotalAmount('');
      setFullTank(true);
      void syncNow();
    } catch (error) {
      console.error('Erro ao salvar abastecimento:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (record: FuelRecord) => {
    if (confirmDeleteId === record.id) {
      try {
        await database.write(async () => {
          await record.update((r) => {
            r.deletedAt = new Date();
          });
        });
        void syncNow();
      } catch (error) {
        console.error('Erro ao excluir abastecimento:', error);
      } finally {
        setConfirmDeleteId(null);
      }
    } else {
      setConfirmDeleteId(record.id);
      setTimeout(() => setConfirmDeleteId(null), 3000);
    }
  };

  const renderVehicleChips = () => {
    if (vehicles.length <= 1) return null;

    return (
      <View className="mb-4">
        <Text className="text-sm text-textSecondary mb-2">Veículo</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row gap-2 pb-2">
          {vehicles.map((v) => (
            <TouchableOpacity
              key={v.id}
              onPress={() => setSelectedVehicleId(v.id)}
              className={`px-4 py-2 rounded-full border ${
                selectedVehicleId === v.id
                  ? 'bg-primary border-primary text-white'
                  : 'bg-background border-border text-text'
              }`}
            >
              <Text className="text-sm font-medium">{v.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderForm = () => {
    if (!selectedVehicle) return null;

    const currentOdometerHint = selectedVehicle.currentOdometer > 0
      ? `Atual: ${formatOdometer(selectedVehicle.currentOdometer)}`
      : 'Km atual (ex: 45000)';

    return (
      <View className="bg-surface rounded-xl p-4 border border-border mb-4">
        {renderVehicleChips()}

        <View className="space-y-3">
          <TextInput
            value={odometer}
            onChangeText={setOdometer}
            placeholder={currentOdometerHint}
            className="bg-background border border-border rounded-lg px-4 py-3 text-text placeholder-textSecondary"
            keyboardType="numeric"
            maxLength={10}
          />

          <View className="flex-row gap-3">
            <TextInput
              value={liters}
              onChangeText={setLiters}
              placeholder="Litros (ex: 35,5)"
              className="flex-1 bg-background border border-border rounded-lg px-4 py-3 text-text placeholder-textSecondary"
              keyboardType="decimal-pad"
              maxLength={10}
            />
            <TextInput
              value={totalAmount}
              onChangeText={setTotalAmount}
              placeholder="Valor Total R$ (ex: 210,00)"
              className="flex-1 bg-background border border-border rounded-lg px-4 py-3 text-text placeholder-textSecondary"
              keyboardType="decimal-pad"
              maxLength={12}
            />
          </View>

          {pricePerLiter && (
            <View className="bg-primary/10 border border-primary rounded-lg p-3 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Ionicons name="calculator" size={20} color="#1E3A8A" />
                <Text className="text-textSecondary">Preço por litro</Text>
              </View>
              <Text className="text-lg font-bold text-primary">R$ {pricePerLiter.replace('.', ',')}</Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => setFullTank(!fullTank)}
            className={`flex-row items-center justify-center gap-2 py-2 rounded-lg border ${
              fullTank ? 'bg-primary border-primary' : 'bg-background border-border'
            }`}
          >
            <Ionicons
              name={fullTank ? 'checkmark-circle' : 'ellipse-outline'}
              size={22}
              color={fullTank ? '#fff' : '#1E3A8A'}
            />
            <Text className={`font-medium ${fullTank ? 'text-white' : 'text-primary'}`}>Tanque Cheio</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            className="bg-primary py-3 rounded-lg flex-row items-center justify-center gap-2 mt-2"
          >
            {saving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="flash" size={20} color="#fff" />
            )}
            <Text className="text-white font-medium">
              {saving ? 'Salvando...' : 'Registrar Abastecimento'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEmptyState = () => {
    if (!user?.id) return null;

    if (vehicles.length === 0) {
      return (
        <View className="bg-surface rounded-xl p-4 border border-border">
          <View className="flex-row items-center gap-3 mb-3">
            <Ionicons name="car-outline" size={28} color="#64748B" />
            <Text className="text-lg font-medium text-text">Nenhum veículo cadastrado</Text>
          </View>
          <Text className="text-textSecondary text-center mb-4">
            Cadastre um veículo na aba <Text className="font-medium text-primary">Garagem</Text> para começar a registrar abastecimentos.
          </Text>
        </View>
      );
    }

    if (fuelRecords.length === 0) {
      return (
        <View className="bg-surface rounded-xl p-4 border border-border">
          <Text className="text-textSecondary text-center py-8">
            Nenhum abastecimento registrado para este veículo
          </Text>
        </View>
      );
    }

    return null;
  };

  const renderFuelRecord = (record: FuelRecord) => (
    <View key={record.id} className="bg-surface rounded-xl p-4 border border-border mb-3">
      <View className="flex-row justify-between items-start">
        <View className="flex-1">
          <View className="flex-row flex-wrap gap-3 mb-2">
            <View className="flex-row items-center gap-1">
              <Ionicons name="calendar" size={16} color="#64748B" />
              <Text className="text-sm text-textSecondary">{formatDate(record.date)}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Ionicons name="speedometer" size={16} color="#64748B" />
              <Text className="text-sm text-textSecondary">{formatOdometer(record.odometer)}</Text>
            </View>
          </View>
          <View className="flex-row flex-wrap gap-4">
            <View className="flex-row items-center gap-1">
              <Ionicons name="water" size={16} color="#1E3A8A" />
              <Text className="text-sm text-text">{record.liters.toFixed(1).replace('.', ',')} L</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Ionicons name="cash" size={16} color="#1E3A8A" />
              <Text className="text-sm text-text">{formatCurrency(record.totalCost)}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Ionicons name="calculator" size={16} color="#1E3A8A" />
              <Text className="text-sm text-text">R$ {record.pricePerLiter.toFixed(2).replace('.', ',')}/L</Text>
            </View>
          </View>
          {record.isFullTank && (
            <View className="mt-2 flex-row items-center gap-1">
              <Ionicons name="checkmark-circle" size={14} color="#16a34a" />
              <Text className="text-xs text-green-700">Tanque Cheio</Text>
            </View>
          )}
        </View>
        <TouchableOpacity
          onPress={() => handleDelete(record)}
          className={`p-2 rounded-lg ${confirmDeleteId === record.id ? 'bg-red-100' : 'bg-red-50'}`}
        >
          <Ionicons
            name={confirmDeleteId === record.id ? 'checkmark-circle' : 'trash-bin-outline'}
            size={22}
            color={confirmDeleteId === record.id ? '#dc2626' : '#ef4444'}
          />
        </TouchableOpacity>
      </View>
      {confirmDeleteId === record.id && (
        <Text className="text-xs text-red-600 mt-2 text-center">Toque novamente para confirmar exclusão</Text>
      )}
    </View>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-background"
      keyboardVerticalOffset={90}
    >
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 100 }}>
        <View className="p-4">
          <View className="flex-row justify-between items-center mb-4">
            <View className="flex-row items-center gap-3">
              <Text className="text-2xl font-bold text-text">Abastecimento Rápido</Text>
              <View className={`flex-row items-center gap-2 px-3 py-1 rounded-full ${
                isSyncing ? 'bg-blue-100' : isOnline ? 'bg-green-100' : 'bg-red-100'
              }`}>
                {isSyncing && <ActivityIndicator size="small" color="#1E3A8A" />}
                <Text className={`text-xs font-medium ${
                  isSyncing ? 'text-blue-700' : isOnline ? 'text-green-700' : 'text-red-700'
                }`}>
                  {isSyncing ? 'Sincronizando...' : isOnline ? 'Online' : 'Offline'}
                </Text>
              </View>
            </View>
          </View>

          {renderForm()}

          {renderEmptyState()}

          {fuelRecords.length > 0 && (
            <>
              <Text className="text-lg font-bold text-text mb-3">Últimos Abastecimentos</Text>
              {fuelRecords.map(renderFuelRecord)}
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
