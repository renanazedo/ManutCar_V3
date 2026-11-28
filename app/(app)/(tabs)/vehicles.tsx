import { View, Text, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import { useState, useEffect, useCallback } from 'react';
import Vehicle from '@/database/models/Vehicle';

export default function Vehicles() {
  const router = useRouter();
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [currentOdometer, setCurrentOdometer] = useState('');
  const [fuelType, setFuelType] = useState<'Flex' | 'Gasolina' | 'Etanol' | 'Diesel'>('Flex');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  const fuelTypes = ['Flex', 'Gasolina', 'Etanol', 'Diesel'] as const;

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
      .subscribe(setVehicles);

    return () => subscription.unsubscribe();
  }, [database, user?.id]);

  const formatOdometer = (value: number) => {
    return new Intl.NumberFormat('pt-BR').format(value) + ' km';
  };

  const handleSave = async () => {
    if (!user?.id) return;
    const trimmedName = name.trim();
    const odometer = Number(currentOdometer);

    if (!trimmedName) return;
    if (isNaN(odometer) || odometer < 0) return;

    setSaving(true);
    try {
      await database.write(async () => {
        await database.get<Vehicle>('vehicles').create((vehicle) => {
          vehicle.userId = user.id;
          vehicle.name = trimmedName;
          vehicle.plate = plate.trim().toUpperCase() || '';
          vehicle.currentOdometer = odometer;
          vehicle.fuelType = fuelType;
          vehicle.brand = '';
          vehicle.model = '';
          vehicle.year = new Date().getFullYear();
        });
      });
      setName('');
      setPlate('');
      setCurrentOdometer('');
      setFuelType('Flex');
      setShowForm(false);
      syncNow();
    } catch (error) {
      console.error('Erro ao salvar veículo:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (vehicle: Vehicle) => {
    if (confirmDeleteId === vehicle.id) {
      try {
        await database.write(async () => {
          await vehicle.update((v) => {
            v.deletedAt = new Date();
          });
        });
        syncNow();
      } catch (error) {
        console.error('Erro ao excluir veículo:', error);
      } finally {
        setConfirmDeleteId(null);
      }
    } else {
      setConfirmDeleteId(vehicle.id);
      setTimeout(() => setConfirmDeleteId(null), 3000);
    }
  };

  const renderVehicleCard = (vehicle: Vehicle) => (
    <View key={vehicle.id} className="bg-surface rounded-xl p-4 border border-border mb-3">
      <View className="flex-row justify-between items-start">
        <View className="flex-1">
          <Text className="text-lg font-bold text-text">{vehicle.name}</Text>
          {vehicle.plate && (
            <Text className="text-textSecondary mt-1">Placa: {vehicle.plate}</Text>
          )}
          <View className="flex-row flex-wrap gap-3 mt-2">
            <View className="flex-row items-center gap-1">
              <Ionicons name="flash" size={16} color="#1E3A8A" />
              <Text className="text-sm text-textSecondary">{vehicle.fuelType}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Ionicons name="speedometer" size={16} color="#1E3A8A" />
              <Text className="text-sm text-textSecondary">{formatOdometer(vehicle.currentOdometer)}</Text>
            </View>
          </View>
        </View>
        <TouchableOpacity
          onPress={() => handleDelete(vehicle)}
          className={`p-2 rounded-lg ${confirmDeleteId === vehicle.id ? 'bg-red-100' : 'bg-red-50'}`}
        >
          <Ionicons
            name={confirmDeleteId === vehicle.id ? 'checkmark-circle' : 'trash-bin-outline'}
            size={22}
            color={confirmDeleteId === vehicle.id ? '#dc2626' : '#ef4444'}
          />
        </TouchableOpacity>
      </View>
      {confirmDeleteId === vehicle.id && (
        <Text className="text-xs text-red-600 mt-2 text-center">Toque novamente para confirmar exclusão</Text>
      )}
    </View>
  );

  const renderForm = () => (
    <View className="bg-surface rounded-xl p-4 border border-border mb-4 animate-fade-in">
      <View className="flex-row justify-between items-center mb-4">
        <Text className="text-xl font-bold text-text">Novo Veículo</Text>
        <TouchableOpacity onPress={() => setShowForm(false)}>
          <Ionicons name="close" size={24} color="#64748B" />
        </TouchableOpacity>
      </View>

      <View className="space-y-3">
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ex: Onix 1.0"
          className="bg-background border border-border rounded-lg px-4 py-3 text-text placeholder-textSecondary"
          autoCapitalize="words"
          maxLength={50}
        />

        <TextInput
          value={plate}
          onChangeText={setPlate}
          placeholder="Ex: ABC1D23"
          className="bg-background border border-border rounded-lg px-4 py-3 text-text placeholder-textSecondary"
          autoCapitalize="characters"
          maxLength={8}
        />

        <TextInput
          value={currentOdometer}
          onChangeText={setCurrentOdometer}
          placeholder="Km atual (ex: 45000)"
          className="bg-background border border-border rounded-lg px-4 py-3 text-text placeholder-textSecondary"
          keyboardType="numeric"
          maxLength={10}
        />

        <View>
          <Text className="text-sm text-textSecondary mb-2">Combustível</Text>
          <View className="flex-row flex-wrap gap-2">
            {fuelTypes.map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setFuelType(type)}
                className={`px-4 py-2 rounded-full border ${
                  fuelType === type
                    ? 'bg-primary border-primary text-white'
                    : 'bg-background border-border text-text'
                }`}
              >
                <Text>{type}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity
          onPress={handleSave}
          disabled={saving}
          className="bg-primary py-3 rounded-lg flex-row items-center justify-center gap-2 mt-2"
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons name="save" size={20} color="#fff" />
          )}
          <Text className="text-white font-medium">
            {saving ? 'Salvando...' : 'Salvar Veículo'}
          </Text>
        </TouchableOpacity>
      </View>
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
              <Text className="text-2xl font-bold text-text">Meus Veículos</Text>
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
            <TouchableOpacity
              onPress={() => setShowForm(!showForm)}
              className="bg-primary p-3 rounded-full shadow-lg"
            >
              <Ionicons name={showForm ? 'remove' : 'add'} size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {showForm && renderForm()}

          {vehicles.length === 0 ? (
            <View className="bg-surface rounded-xl p-4 border border-border">
              <Text className="text-textSecondary text-center py-8">
                Nenhum veículo cadastrado ainda
              </Text>
              <TouchableOpacity
                onPress={() => setShowForm(true)}
                className="mt-4 flex-row items-center justify-center gap-2 bg-primary/10 p-3 rounded-lg border border-primary"
              >
                <Ionicons name="add-circle-outline" size={20} color="#1E3A8A" />
                <Text className="text-primary font-medium">Adicionar primeiro veículo</Text>
              </TouchableOpacity>
            </View>
          ) : (
            vehicles.map(renderVehicleCard)
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
