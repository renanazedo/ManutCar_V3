import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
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
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import Vehicle from '@/database/models/Vehicle';
import DailyEarning from '@/database/models/DailyEarning';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { UpgradeProModal } from '@/src/components/UpgradeProModal';
import {
  parseEarningsText,
  parseEarningsPdfFile,
  ParsedEarningItem,
  EarningPlatform,
  EarningsParseResult,
} from '@/src/utils/earningsParser';

const PLATFORMS = ['Uber', '99', 'InDrive', 'Particular'] as const;
type PlatformType = typeof PLATFORMS[number];

const PLATFORM_STYLES: Record<PlatformType, string> = {
  Uber: 'bg-slate-900 border-slate-900',
  '99': 'bg-red-600 border-red-600',
  InDrive: 'bg-orange-500 border-orange-500',
  Particular: 'bg-emerald-600 border-emerald-600',
};

const IMPORT_PLATFORMS = ['Auto', 'Uber', '99'] as const;
type ImportPlatformType = typeof IMPORT_PLATFORMS[number];

// Type for observed earnings data (date can be Date or string from WatermelonDB)
interface ObservedEarning {
  id: string;
  platform: string;
  amount: number;
  km_driven: number | null;
  date: Date | string;
  notes: string | null;
}

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatNumber(value: number): string {
  return value.toLocaleString('pt-BR');
}

function formatDate(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getDateKey(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().split('T')[0];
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
  const [earningsList, setEarningsList] = useState<ObservedEarning[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [dbReady, setDbReady] = useState(false);

  // Import related state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importPlatform, setImportPlatform] = useState<ImportPlatformType>('Auto');
  const [importPreview, setImportPreview] = useState<(ParsedEarningItem & { isDuplicate?: boolean })[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState('');
  const [isPro, setIsPro] = useState(false);
  const [proChecked, setProChecked] = useState(false);
  const [monthlyImportCount, setMonthlyImportCount] = useState(0);
  const [lastImportedIds, setLastImportedIds] = useState<string[]>([]);
  const [showUndoBanner, setShowUndoBanner] = useState(false);
  const [upgradeModalVisible, setUpgradeModalVisible] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  // Sync selectedVehicleId with vehicles list
  useEffect(() => {
    if (vehiclesList.length === 0) {
      setSelectedVehicleId(null);
    } else if (!selectedVehicleId || !vehiclesList.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(vehiclesList[0].id);
    }
  }, [vehiclesList, selectedVehicleId]);

  // Check daily_earnings collection availability
  useEffect(() => {
    const collection = database.collections.get<DailyEarning>('daily_earnings');
    if (collection) {
      setDbReady(true);
    }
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
        setEarningsList(earnings as unknown as ObservedEarning[]);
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

  // Freemium check - same pattern as vehicles.tsx
  useEffect(() => {
    if (!user) return;
    let mounted = true;

    const checkProStatus = async () => {
      try {
        const cacheKey = `@manutcar_referral_${user.id}`;
        const cached = await AsyncStorage.getItem(cacheKey);
        let proUntil: string | null = null;

        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            proUntil = parsed.proUntil ?? null;
          } catch {
            proUntil = null;
          }
        }

        // Silent refresh from Supabase
        try {
          const { data, error } = await supabase
            .from('profiles')
            .select('pro_until')
            .eq('id', user.id)
            .maybeSingle();

          if (!error && data?.pro_until) {
            proUntil = data.pro_until;
            await AsyncStorage.setItem(cacheKey, JSON.stringify({ proUntil }));
          }
        } catch {
          // Ignore network errors, use cache
        }

        if (mounted) {
          const isProNow = proUntil ? new Date(proUntil) > new Date() : false;
          setIsPro(isProNow);
          setProChecked(true);
        }
      } catch {
        if (mounted) {
          setIsPro(false);
          setProChecked(true);
        }
      }
    };

    checkProStatus();
    return () => { mounted = false; };
  }, [user]);

  // Monthly import count
  useEffect(() => {
    if (!user || !proChecked) return;
    const now = new Date();
    const monthKey = `${now.getFullYear()}_${String(now.getMonth() + 1).padStart(2, '0')}`;
    const storageKey = `@manutcar_earnings_imports_${user.id}_${monthKey}`;

    AsyncStorage.getItem(storageKey).then((val) => {
      const count = val ? parseInt(val, 10) : 0;
      setMonthlyImportCount(count);
    });
  }, [user, proChecked]);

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
      setEarningsList(prev => prev.filter(e => e.id !== record.id));

      await database.write(async () => {
        await record.markAsDeleted();
      });

      if (isOnline) {
        await syncNow();
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[Earnings] Erro ao excluir ganho:', error);
      Alert.alert('Erro ao Excluir', `Não foi possível excluir: ${errorMessage}`, [{ text: 'OK' }]);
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

  // Import functionality
  const checkImportLimit = (): boolean => {
    if (isPro) return true;
    return monthlyImportCount < 5;
  };

  const openImportModal = () => {
    if (!selectedVehicleId) {
      Alert.alert('Atenção', 'Selecione um veículo antes de importar ganhos.');
      return;
    }
    if (!checkImportLimit()) {
      setUpgradeModalVisible(true);
      return;
    }
    setImportText('');
    setImportPlatform('Auto');
    setImportPreview([]);
    setImportError('');
    setShowImportModal(true);
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    setImportText('');
    setImportPreview([]);
    setImportError('');
  };

  const parseImportText = async () => {
    if (!importText.trim()) {
      setImportError('Cole o texto do resumo ou selecione um arquivo.');
      return;
    }
    setImportLoading(true);
    setImportError('');

    try {
      const preferredPlatform = importPlatform === 'Auto' ? undefined : importPlatform;
      const result: EarningsParseResult = parseEarningsText(importText, preferredPlatform, true);
      
      if (result.items.length === 0) {
        setImportError('Nenhum ganho identificado. Verifique o formato do texto.');
        setImportPreview([]);
      } else {
        // Check for duplicates against existing earnings
        const existingMap = new Map<string, ObservedEarning>();
        earningsList.forEach(e => {
          const key = `${getDateKey(e.date)}|${e.platform}|${Math.round(e.amount * 100)}`;
          existingMap.set(key, e);
        });

        const itemsWithDupCheck = result.items.map(item => {
          const itemDate = item.date.split('T')[0];
          const key = `${itemDate}|${item.platform}|${Math.round(item.amount * 100)}`;
          return { ...item, isDuplicate: existingMap.has(key) };
        });

        setImportPreview(itemsWithDupCheck);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao analisar texto';
      setImportError(msg);
      setImportPreview([]);
    } finally {
      setImportLoading(false);
    }
  };

  const handleFileSelect = async (file: File) => {
    setImportLoading(true);
    setImportError('');

    try {
      let result: EarningsParseResult;
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        result = await parseEarningsPdfFile(file);
      } else {
        const text = await file.text();
        const preferredPlatform = importPlatform === 'Auto' ? undefined : importPlatform;
        result = parseEarningsText(text, preferredPlatform, true);
      }

      if (result.items.length === 0) {
        setImportError('Nenhum ganho identificado no arquivo.');
        setImportPreview([]);
      } else {
        const existingMap = new Map<string, ObservedEarning>();
        earningsList.forEach(e => {
          const key = `${getDateKey(e.date)}|${e.platform}|${Math.round(e.amount * 100)}`;
          existingMap.set(key, e);
        });

        const itemsWithDupCheck = result.items.map(item => {
          const itemDate = item.date.split('T')[0];
          const key = `${itemDate}|${item.platform}|${Math.round(item.amount * 100)}`;
          return { ...item, isDuplicate: existingMap.has(key) };
        });

        setImportPreview(itemsWithDupCheck);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao processar arquivo';
      setImportError(msg);
      setImportPreview([]);
    } finally {
      setImportLoading(false);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
    // Reset input to allow selecting same file again
    if (e.target) e.target.value = '';
  };

  const updatePreviewItem = (index: number, field: 'amount' | 'kmDriven', value: string) => {
    setImportPreview(prev => {
      const next = [...prev];
      const numValue = field === 'amount' ? parseFloat(value.replace(',', '.')) : parseFloat(value.replace(',', '.'));
      next[index] = { ...next[index], [field]: isNaN(numValue) ? 0 : numValue };
      return next;
    });
  };

  const removePreviewItem = (index: number) => {
    setImportPreview(prev => prev.filter((_, i) => i !== index));
  };

  const confirmImport = async () => {
    if (!selectedVehicleId || !user?.id) return;
    if (importPreview.length === 0) {
      setImportError('Nenhum item para importar.');
      return;
    }

    const validItems = importPreview.filter(item => item.amount > 0);
    if (validItems.length === 0) {
      setImportError('Todos os itens têm valor zero.');
      return;
    }

    setImportLoading(true);
    setImportError('');

    try {
      const now = new Date();
      const createdIds: string[] = [];

      await database.write(async () => {
        const earningsCollection = database.collections.get<DailyEarning>('daily_earnings');
        if (!earningsCollection) throw new Error('Tabela de ganhos não disponível');

        for (const item of validItems) {
          const record = await earningsCollection.create((r) => {
            r.userId = user!.id;
            r.vehicleId = selectedVehicleId!;
            r.platform = item.platform;
            r.amount = item.amount;
            r.kmDriven = item.kmDriven || 0;
            r.date = new Date(item.date);
            r.notes = item.notes || '';
          });
          createdIds.push(record.id);
        }
      });

      // Update monthly import count
      const nowDate = new Date();
      const monthKey = `${nowDate.getFullYear()}_${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
      const storageKey = `@manutcar_earnings_imports_${user.id}_${monthKey}`;
      const newCount = monthlyImportCount + 1;
      await AsyncStorage.setItem(storageKey, String(newCount));
      setMonthlyImportCount(newCount);

      setLastImportedIds(createdIds);
      setShowUndoBanner(true);
      closeImportModal();

      // Auto-hide undo banner after 10 seconds
      setTimeout(() => setShowUndoBanner(false), 10000);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao importar ganhos';
      setImportError(msg);
      Alert.alert('Erro na Importação', msg, [{ text: 'OK' }]);
    } finally {
      setImportLoading(false);
    }
  };

  const undoLastImport = async () => {
    if (lastImportedIds.length === 0) return;

    const confirmed = await confirmDelete(`Desfazer importação de ${lastImportedIds.length} registro(s)?`);
    if (!confirmed) return;

    try {
      await database.write(async () => {
        for (const id of lastImportedIds) {
          const record = await database.collections.get<DailyEarning>('daily_earnings').find(id);
          await record.markAsDeleted();
        }
      });

      // Decrement import count
      const nowDate = new Date();
      const monthKey = `${nowDate.getFullYear()}_${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
      const storageKey = `@manutcar_earnings_imports_${user?.id}_${monthKey}`;
      const newCount = Math.max(0, monthlyImportCount - 1);
      await AsyncStorage.setItem(storageKey, String(newCount));
      setMonthlyImportCount(newCount);

      setLastImportedIds([]);
      setShowUndoBanner(false);

      if (isOnline) {
        await syncNow();
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Erro ao desfazer importação';
      Alert.alert('Erro', msg, [{ text: 'OK' }]);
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

      {/* Import Button & Quick Form Row */}
      <View className="px-4 mb-2 flex-row items-center gap-2">
        {selectedVehicleId && (
          <TouchableOpacity
            onPress={openImportModal}
            className="flex-1 bg-slate-100 border border-slate-300 rounded-xl py-3 px-4 flex-row items-center justify-center gap-2"
            disabled={importLoading}
          >
            <Ionicons name="download-outline" size={20} color="#1E3A8A" />
            <Text className="text-primary font-semibold text-sm">Importar Uber / 99</Text>
            {!isPro && monthlyImportCount > 0 && (
              <View className="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full">
                {monthlyImportCount}/5
              </View>
            )}
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => {
            if (!editingRecord) {
              resetForm();
              setShowForm(true);
            }
          }}
          className={`flex-1 p-4 rounded-xl border-2 border-dashed border-blue-400/60 bg-surface flex-row items-center justify-center gap-2 ${
            showForm || editingRecord ? 'hidden' : ''
          }`}
        >
          <Ionicons name="add-circle-outline" size={24} color="#60A5FA" />
          <Text className="text-blue-400 font-semibold text-base">Lançar Ganho</Text>
        </TouchableOpacity>
      </View>

      {/* Undo Banner */}
      {showUndoBanner && lastImportedIds.length > 0 && (
        <View className="mx-4 mb-3 p-3 bg-amber-50 border border-amber-200 rounded-lg flex-row items-center justify-between">
          <Text className="text-sm text-amber-800">
            {lastImportedIds.length} ganho(s) importado(s)
          </Text>
          <TouchableOpacity onPress={undoLastImport} className="text-amber-700 font-semibold text-sm">
            Desfazer
          </TouchableOpacity>
        </View>
      )}

      {/* Quick Form */}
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
                        ? 'border-primary bg-primary'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    <Text
                      className={`font-medium text-sm ${
                        v.id === selectedVehicleId ? 'text-white' : 'text-slate-800'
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
              placeholderTextColor="#475569"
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
              placeholderTextColor="#475569"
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
              placeholderTextColor="#475569"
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

      {/* Import Modal */}
      <Modal visible={showImportModal} animationType="slide" transparent={true} onRequestClose={closeImportModal}>
        <View className="flex-1 bg-black/50 justify-center items-center p-4">
          <View className="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl max-h-[90vh]">
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 100 }}
              showsVerticalScrollIndicator={false}
            >
              <View className="flex-row justify-between items-start mb-4">
                <Text className="text-2xl font-bold text-slate-900">Importar Ganhos Uber / 99</Text>
                <TouchableOpacity onPress={closeImportModal} className="p-2">
                  <Text className="text-2xl text-slate-600">×</Text>
                </TouchableOpacity>
              </View>

              {/* Platform Selector for Import */}
              <View className="mb-4">
                <Text className="text-sm font-medium text-slate-700 mb-2">Plataforma de origem</Text>
                <View className="flex-row gap-2">
                  {IMPORT_PLATFORMS.map((p) => (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setImportPlatform(p)}
                      className={`flex-1 px-3 py-2 rounded-lg border-2 items-center justify-center ${
                        importPlatform === p
                          ? 'bg-primary border-primary'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      <Text
                        className={`font-semibold text-sm ${
                          importPlatform === p ? 'text-white' : 'text-slate-800'
                        }`}
                      >
                        {p}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* File Input (Web only) */}
              {Platform.OS === 'web' && (
                <View className="mb-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.csv"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                  />
                  <TouchableOpacity
                    onPress={triggerFileInput}
                    className="w-full bg-slate-100 border-2 border-dashed border-slate-300 rounded-xl py-4 px-4 flex-row items-center justify-center gap-2"
                    disabled={importLoading}
                  >
                    <Ionicons name="document-outline" size={24} color="#64748B" />
                    <Text className="text-slate-600 font-medium">Selecionar PDF (Resumo Fiscal Uber) ou CSV</Text>
                  </TouchableOpacity>
                  <Text className="text-xs text-slate-600 text-center mt-2">
                    PDF: Resumo Fiscal Mensal Uber | CSV: Extrato Uber/99
                  </Text>
                </View>
              )}

              {/* Text Input Area */}
              <View className="mb-4">
                <Text className="text-sm font-medium text-slate-700 mb-2">
                  Ou cole o resumo do app Uber Driver / 99 Motorista
                </Text>
                <TextInput
                  value={importText}
                  onChangeText={setImportText}
                  placeholder="Cole aqui o texto do resumo diário/semanal ou CSV..."
                  placeholderTextColor="#475569"
                  style={{ color: '#0F172A' }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-4 py-3 text-base"
                  multiline
                  numberOfLines={6}
                />
              </View>

              {/* Analyze Button */}
              <TouchableOpacity
                onPress={parseImportText}
                disabled={importLoading || !importText.trim()}
                className="w-full bg-primary py-3 rounded-lg flex-row items-center justify-center gap-2 mb-4 disabled:opacity-50"
              >
                {importLoading ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <>
                    <Ionicons name="search-outline" size={20} color="white" />
                    <Text className="text-white font-semibold">Analisar</Text>
                  </>
                )}
              </TouchableOpacity>

              {/* Error Message */}
              {importError && (
                <View className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <Text className="text-sm text-red-700 text-center">{importError}</Text>
                </View>
              )}

              {/* Preview List */}
              {importPreview.length > 0 && (
                <View className="mb-4 max-h-60 overflow-y-auto">
                  <View className="flex-row justify-between items-center mb-2">
                    <Text className="font-semibold text-slate-800">Pré-visualização ({importPreview.length} itens)</Text>
                    {importPreview.some(i => (i as any).isDuplicate) && (
                      <View className="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full">
                        Possíveis duplicatas detectadas
                      </View>
                    )}
                  </View>
                  {importPreview.map((item, index) => (
                    <View key={`${item.id}-${index}`} className="bg-slate-50 border border-slate-200 rounded-lg p-3 mb-2">
                      <View className="flex-row justify-between items-start mb-2">
                        <View className="flex-row items-center gap-2">
                          <View
                            className="w-7 h-7 rounded-lg flex-row items-center justify-center"
                            style={{ backgroundColor: getPlatformColor(item.platform) }}
                          >
                            <Text className="text-xs font-bold" style={{ color: getPlatformTextColor(item.platform) }}>
                              {item.platform === 'Uber' ? 'UB' : item.platform === '99' ? '99' : item.platform === 'InDrive' ? 'ID' : 'PR'}
                            </Text>
                          </View>
                          <View>
                            <Text className="font-semibold text-slate-900">{item.platform}</Text>
                            <Text className="text-xs text-slate-600">{formatDateShort(item.date)}</Text>
                          </View>
                        </View>
                        {(item as any).isDuplicate && (
                          <View className="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full">
                            Duplicata
                          </View>
                        )}
                      </View>

                      <View className="flex-row items-center gap-4 mb-2">
                        <View className="flex-1">
                          <Text className="text-xs text-slate-600 mb-1">Valor (R$)</Text>
                          <TextInput
                            value={item.amount.toFixed(2).replace('.', ',')}
                            onChangeText={(v) => updatePreviewItem(index, 'amount', v)}
                            style={{ color: '#0F172A' }}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-base font-medium text-right"
                            keyboardType="decimal-pad"
                          />
                        </View>
                        <View className="flex-1">
                          <Text className="text-xs text-slate-600 mb-1">Km</Text>
                          <TextInput
                            value={item.kmDriven ? item.kmDriven.toString() : ''}
                            onChangeText={(v) => updatePreviewItem(index, 'kmDriven', v)}
                            style={{ color: '#0F172A' }}
                            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-base font-medium text-right"
                            keyboardType="decimal-pad"
                          />
                        </View>
                      </View>

                      {item.notes && (
                        <View className="mb-2">
                          <Text className="text-xs text-slate-600 mb-1">Observação</Text>
                          <Text className="text-sm text-slate-700">{item.notes}</Text>
                        </View>
                      )}

                      <TouchableOpacity
                        onPress={() => removePreviewItem(index)}
                        className="text-red-600 text-sm font-medium"
                      >
                        Remover item
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {/* Confirm Import Button */}
              {importPreview.length > 0 && (
                <TouchableOpacity
                  onPress={confirmImport}
                  disabled={importLoading}
                  className="w-full bg-emerald-600 py-3 rounded-lg flex-row items-center justify-center gap-2 disabled:opacity-50"
                >
                  {importLoading ? (
                    <ActivityIndicator color="white" size="small" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle-outline" size={20} color="white" />
                      <Text className="text-white font-semibold">Confirmar Importação ({importPreview.filter(i => i.amount > 0).length} itens)</Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Upgrade Pro Modal */}
      <UpgradeProModal
        visible={upgradeModalVisible}
        onClose={() => setUpgradeModalVisible(false)}
        initialReason="Limite de 5 importações/mês atingido no Plano Grátis. Upgrade para importações ilimitadas."
      />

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
              Toque em "Lançar Ganho do Turno" ou "Importar Uber / 99" para começar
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
                    <Text className="font-semibold text-slate-900">{item.platform}</Text>
                    <Text className="text-xs text-slate-600">{formatDate(item.date)}</Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-2">
                  <TouchableOpacity
                    onPress={() => populateFormForEdit(item as unknown as DailyEarning)}
                    className="bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200"
                  >
                    <Text className="text-slate-700 font-semibold text-sm">Editar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleDelete(item as unknown as DailyEarning)}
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
                  {item.km_driven && item.km_driven > 0 && (
                    <View className="flex-row items-center gap-1 border-l border-slate-200 pl-4">
                      <Ionicons name="speedometer-outline" size={18} color="#64748B" />
                      <Text className="text-slate-700 font-medium">{formatNumber(item.km_driven)} km</Text>
                    </View>
                  )}
                </View>
              </View>

              {item.notes && (
                <View className="mt-3 pt-3 border-t border-slate-100">
                  <Text className="text-sm text-slate-700">{item.notes}</Text>
                </View>
              )}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}
