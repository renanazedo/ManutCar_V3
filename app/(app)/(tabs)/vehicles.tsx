import { View, Text, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, FlatList, Modal, Alert, AppState } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Vehicle from '@/database/models/Vehicle';
import FuelRecord from '@/database/models/FuelRecord';
import MaintenanceRecord from '@/database/models/MaintenanceRecord';
import DailyEarning from '@/database/models/DailyEarning';
import { VEHICLE_CATALOG, VehicleModel, searchVehicles, getUberEligibilityLabel, findVehicleTco } from '@/constants/vehicleCatalog';
import { calcularImpostosVeiculo, getSavedFipe, saveFipeOverride, buscarFipeBrasilApi } from '../../../src/utils/vehicleTaxes';
import { extractTextFromPdfFile, parseVehicleOrDriverDocument, ParsedCrlvData, ParsedDocumentResult } from '@/src/utils/documentParser';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UpgradeProModal } from '@/src/components/UpgradeProModal';

export default function Vehicles() {
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();
  const router = useRouter();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [currentOdometer, setCurrentOdometer] = useState('');
  const [fuelType, setFuelType] = useState<'Flex' | 'Gasolina' | 'Etanol' | 'Diesel' | 'GNV' | 'Elétrico'>('Flex');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  const [selectedBrand, setSelectedBrand] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [customBrand, setCustomBrand] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [vehicleYear, setVehicleYear] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);

  // CRLV Import states
  const [showPasteInput, setShowPasteInput] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importedCrlvNote, setImportedCrlvNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [buscarLoading, setBuscarLoading] = useState<Record<string, boolean>>({});
  const [editFipeModalVisible, setEditFipeModalVisible] = useState(false);
  const [editFipeVehicleId, setEditFipeVehicleId] = useState<string | null>(null);
  const [editFipeValue, setEditFipeValue] = useState('');

  // Freemium / Pro plan state
  const [proUntil, setProUntil] = useState<string | null>(null);
  const [planReady, setPlanReady] = useState(false);

  // UpgradeProModal state
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeInitialReason, setUpgradeInitialReason] = useState<string | undefined>(undefined);

  const scrollRef = useRef<ScrollView>(null);

  const fuelTypes = ['Flex', 'Gasolina', 'Etanol', 'Diesel', 'GNV', 'Elétrico'] as const;
  const brands = VEHICLE_CATALOG.map((b) => b.brand);
  const allBrands = [...brands, 'Outro'];

  const getModelsForBrand = (brand: string): string[] => {
    const brandData = VEHICLE_CATALOG.find((b) => b.brand === brand);
    if (!brandData) return [];
    return [...brandData.models.map((m) => m.name), 'Outro'];
  };

  const modelsForSelectedBrand = selectedBrand ? getModelsForBrand(selectedBrand) : [];

  const handleBrandSelect = (brand: string) => {
    if (brand === 'Outro') {
      setSelectedBrand(null);
      setCustomBrand('');
    } else {
      setSelectedBrand(brand);
      setCustomBrand(brand);
    }
    setSelectedModel(null);
    setCustomModel('');
    setVehicleYear('');
    setShowSearchResults(false);
  };

  const handleModelSelect = (model: string) => {
    if (model === 'Outro') {
      setSelectedModel(null);
      setCustomModel('');
    } else {
      setSelectedModel(model);
      setCustomModel(model);
    }
    setShowSearchResults(false);
  };

  const handleSearchSelect = (item: { brand: string; model: VehicleModel }) => {
    setSelectedBrand(item.brand);
    setCustomBrand(item.brand);
    setSelectedModel(item.model.name);
    setCustomModel(item.model.name);
    setShowSearchResults(false);
    setSearchQuery('');
  };

  const formatOdometer = (value: number) => {
    return new Intl.NumberFormat('pt-BR').format(value || 0) + ' km';
  };

  const formatCurrency = (value: number): string => {
    return (value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const formatCurrencyCompact = (value: number): string => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const getNextDueDate = (dayMonth: string): string => {
    const [day, month] = dayMonth.split('/').map(Number);
    const today = new Date();
    const currentYear = today.getFullYear();
    const dueDateThisYear = new Date(currentYear, month - 1, day);
    
    if (dueDateThisYear < today) {
      const nextYear = currentYear + 1;
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${nextYear}`;
    }
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${currentYear}`;
  };

  const handleLaunchIpva = (vehicle: Vehicle, taxes: ReturnType<typeof calcularImpostosVeiculo>) => {
    const dueDate = getNextDueDate(taxes.vencimentoIpvaEstimado);
    router.push({
      pathname: '/(app)/(tabs)/maintenance',
      params: {
        vehicleId: vehicle.id,
        presetType: 'IPVA',
        presetAmount: String(taxes.ipvaEstimado),
        presetDueDate: dueDate,
      },
    });
  };

  const handleLaunchCrlv = (vehicle: Vehicle, taxes: ReturnType<typeof calcularImpostosVeiculo>) => {
    const dueDate = getNextDueDate(taxes.vencimentoCrlvEstimado);
    router.push({
      pathname: '/(app)/(tabs)/maintenance',
      params: {
        vehicleId: vehicle.id,
        presetType: 'CRLV / Licenciamento',
        presetAmount: '',
        presetDueDate: dueDate,
      },
    });
  };

  const selectedVehicleInfo = useMemo(() => {
    if (!customBrand || !customModel) return null;
    const modelData = VEHICLE_CATALOG.find(b => b.brand === customBrand)?.models.find(m => m.name === customModel);
    const year = vehicleYear ? parseInt(vehicleYear, 10) : null;
    const tco = findVehicleTco(customBrand, customModel, fuelType) || 0;
    const uberLabel = year ? getUberEligibilityLabel(modelData, year) : 'Informe o ano para ver elegibilidade Uber';
    return { tco, uberLabel, modelData };
  }, [customBrand, customModel, vehicleYear, fuelType]);

  // Freemium: Pro active and vehicle creation permission
  const isProActive = useMemo(() => {
    return Boolean(proUntil && Date.parse(proUntil) > Date.now());
  }, [proUntil]);

  const canCreateVehicle = useMemo(() => {
    return isProActive || vehicles.length < 1;
  }, [isProActive, vehicles.length]);

  // Load referral / Pro data from cache and Supabase
  const loadPlanData = useCallback(async () => {
    if (!user?.id) {
      setProUntil(null);
      setPlanReady(true);
      return;
    }

    let cached: { proUntil: string | null } | null = null;
    try {
      const stored = await AsyncStorage.getItem(`@manutcar_referral_${user.id}`);
      if (stored) {
        cached = JSON.parse(stored);
        if (cached && typeof cached.proUntil === 'string') {
          setProUntil(cached.proUntil);
        }
      }
    } catch (error) {
      console.warn('Failed to load referral cache:', error);
    }

    if (!isOnline) {
      setPlanReady(true);
      return;
    }

    try {
      const { data, error } = await supabase.rpc('get_my_referral_summary');
      if (!error) {
        const row = Array.isArray(data) ? data[0] : data;
        const freshUntil = row?.pro_until && typeof row.pro_until === 'string' ? row.pro_until : null;
        setProUntil(freshUntil);
        try {
          await AsyncStorage.setItem(
            `@manutcar_referral_${user.id}`,
            JSON.stringify({ ...(cached || {}), proUntil: freshUntil })
          );
        } catch (e) {
          console.warn('Failed to save referral cache:', e);
        }
      }
    } catch (error) {
      console.warn('Failed to fetch referral data:', error);
    } finally {
      setPlanReady(true);
    }
  }, [user?.id, isOnline]);

  useEffect(() => {
    loadPlanData();
  }, [loadPlanData]);

  // Migrate legacy FIPE overrides to Vehicle records
  useEffect(() => {
    if (!user?.id || vehicles.length === 0) return;
    
    const migrateLegacyFipe = async () => {
      for (const vehicle of vehicles) {
        const hasLegacyOverride = await getSavedFipe(vehicle.id);
        const vehicleFipeValue = (vehicle as any).fipeValue;
        
        if (hasLegacyOverride !== null && (vehicleFipeValue === null || vehicleFipeValue === undefined)) {
          try {
            await database.write(async () => {
              await vehicle.update((v) => {
                (v as any).fipeValue = hasLegacyOverride;
                (v as any).fipeSource = 'manual';
                (v as any).fipeUpdatedAt = Date.now();
              });
            });
            await saveFipeOverride(vehicle.id, null);
          } catch (error) {
            console.warn(`Failed to migrate legacy FIPE for vehicle ${vehicle.id}:`, error);
          }
        }
      }
    };
    
    migrateLegacyFipe();
  }, [vehicles, user?.id, database]);

  // AppState and window focus listeners to refresh pro status after Stripe checkout
  useEffect(() => {
    if (!user?.id) return;

    const handleAppStateChange = (nextAppState: string) => {
      if (nextAppState === 'active') {
        loadPlanData();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    let visibilityHandler: (() => void) | null = null;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      visibilityHandler = () => {
        if (!document.hidden) {
          loadPlanData();
        }
      };
      document.addEventListener('visibilitychange', visibilityHandler);
    }

    return () => {
      subscription.remove();
      if (visibilityHandler && typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', visibilityHandler);
      }
    };
  }, [user?.id, loadPlanData]);

  const resetForm = () => {
    setName('');
    setPlate('');
    setCurrentOdometer('');
    setFuelType('Flex');
    setSelectedBrand(null);
    setSelectedModel(null);
    setCustomBrand('');
    setCustomModel('');
    setVehicleYear('');
    setSearchQuery('');
    setShowSearchResults(false);
    setShowPasteInput(false);
    setPasteText('');
    setImportedCrlvNote(null);
    setEditingVehicle(null);
  };

  const populateFormForEdit = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setName(vehicle.name);
    setPlate(vehicle.plate || '');
    setCurrentOdometer(String(vehicle.currentOdometer || 0));
    setFuelType((vehicle.fuelType as 'Flex' | 'Gasolina' | 'Etanol' | 'Diesel' | 'GNV' | 'Elétrico') || 'Flex');
    setCustomBrand(vehicle.brand || '');
    setCustomModel(vehicle.model || '');
    setSelectedBrand(vehicle.brand || null);
    setSelectedModel(vehicle.model || null);
    setVehicleYear(String(vehicle.year || ''));
    setShowForm(true);
    setShowSearchResults(false);
    setShowPasteInput(false);
    setPasteText('');
    setImportedCrlvNote(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const showFreeLimitAlert = () => {
    const message = 'O Plano Gratis permite 1 veiculo ativo. Indique um amigo na aba Inicio para ganhar +30 dias de Plano Pro gratis ou exclua o veiculo atual.';
    if (Platform.OS !== 'web') {
      Alert.alert('Limite do Plano Gratis', message, [
        { text: 'Fechar', style: 'cancel' },
        { text: 'Indicar amigo', onPress: () => router.push('/(app)/(tabs)') },
      ]);
    } else {
      if (window.confirm('Limite do Plano Gratis\n\n' + message)) {
        router.push('/(app)/(tabs)');
      }
    }
  };

  const handleAddVehiclePress = () => {
    if (!planReady) return;
    if (!canCreateVehicle) {
      setUpgradeInitialReason('No Plano Gratis voce pode cadastrar 1 veiculo ativo. Assine o Plano Pro para gerenciar veiculos ilimitados.');
      setShowUpgradeModal(true);
      return;
    }
    resetForm();
    setShowForm(true);
  };

  // CRLV Import handlers
  const handleFileImport = async (file: File) => {
    if (!editingVehicle && !canCreateVehicle) {
      setUpgradeInitialReason('No Plano Gratis voce pode cadastrar 1 veiculo ativo. Assine o Plano Pro para gerenciar veiculos ilimitados.');
      setShowUpgradeModal(true);
      return;
    }

    setImportLoading(true);
    try {
      const text = await extractTextFromPdfFile(file);
      const result = parseVehicleOrDriverDocument(text);
      handleParsedResult(result);
    } catch (error) {
      console.error('Erro ao importar PDF:', error);
      Alert.alert('Erro', 'Não foi possível ler o arquivo PDF. Tente colar o texto do CDT ou preencha manualmente.');
    } finally {
      setImportLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handlePasteImport = async () => {
    if (!editingVehicle && !canCreateVehicle) {
      setUpgradeInitialReason('No Plano Gratis voce pode cadastrar 1 veiculo ativo. Assine o Plano Pro para gerenciar veiculos ilimitados.');
      setShowUpgradeModal(true);
      return;
    }

    if (!pasteText.trim()) {
      Alert.alert('Atenção', 'Cole o texto do CRLV Digital antes de continuar.');
      return;
    }

    setImportLoading(true);
    try {
      const result = parseVehicleOrDriverDocument(pasteText);
      handleParsedResult(result);
    } catch (error) {
      console.error('Erro ao processar texto:', error);
      Alert.alert('Erro', 'Não foi possível processar o texto. Verifique se copiou o conteúdo completo do CRLV Digital.');
    } finally {
      setImportLoading(false);
    }
  };

  const mapFuelType = (crlvFuelType: string): 'Flex' | 'Gasolina' | 'Etanol' | 'Diesel' | 'GNV' | 'Elétrico' | null => {
    const normalized = crlvFuelType.toLowerCase().trim();
    
    if (normalized.includes('flex')) return 'Flex';
    if (normalized.includes('gasolina') && !normalized.includes('flex')) return 'Gasolina';
    if (normalized.includes('etanol') || normalized.includes('álcool') || normalized.includes('alcool')) return 'Etanol';
    if (normalized.includes('diesel')) return 'Diesel';
    if (normalized.includes('gnv') || normalized.includes('gás natural') || normalized.includes('gas natural')) return 'GNV';
    if (normalized.includes('elétric') || normalized.includes('eletric') || normalized.includes('ev') || normalized.includes('bateria')) return 'Elétrico';
    
    return null;
  };

  const handleParsedResult = (result: ParsedDocumentResult) => {
    if (!result || result.docType !== 'CRLV') {
      Alert.alert(
        'Documento não reconhecido',
        'Não foi possível identificar um CRLV Digital válido no arquivo/texto fornecido.\n\nVerifique se:\n• É um CRLV Digital (PDF do CDT)\n• O texto foi copiado completamente\n\nVocê pode preencher os dados manualmente.',
        [{ text: 'OK' }]
      );
      return;
    }

    const crlv = result as ParsedCrlvData;
    
    // Auto-fill form fields
    if (crlv.plate) {
      setPlate(crlv.plate);
    }
    if (crlv.year) {
      setVehicleYear(String(crlv.year));
    }
    if (crlv.brand) {
      const brandMatch = VEHICLE_CATALOG.find(b => 
        b.brand.toUpperCase() === crlv.brand?.toUpperCase()
      );
      if (brandMatch) {
        setSelectedBrand(brandMatch.brand);
        setCustomBrand(brandMatch.brand);
      } else {
        setCustomBrand(crlv.brand);
        setSelectedBrand(null);
      }
    }
    if (crlv.model) {
      if (crlv.brand) {
        const brandData = VEHICLE_CATALOG.find(b => b.brand === crlv.brand);
        const modelMatch = brandData?.models.find(m => 
          m.name.toUpperCase().includes(crlv.model!.toUpperCase()) ||
          crlv.model!.toUpperCase().includes(m.name.toUpperCase())
        );
        if (modelMatch) {
          setSelectedModel(modelMatch.name);
          setCustomModel(modelMatch.name);
        } else {
          setSelectedModel('Outro');
          setCustomModel(crlv.model);
        }
      } else {
        setCustomModel(crlv.model);
        setSelectedModel(null);
      }
      
      // Auto-fill vehicle name if empty and we have a model from CRLV
      if (!name.trim() && crlv.model) {
        setName(crlv.model);
      }
    }

    // Preencher tipo de combustível se disponível no CRLV
    if (crlv.fuelType) {
      const mappedFuelType = mapFuelType(crlv.fuelType);
      if (mappedFuelType) {
        setFuelType(mappedFuelType);
      }
    }

    // Build importedCrlvNote with plate and exercise year
    const noteParts: string[] = [];
    if (crlv.plate) noteParts.push(`Placa: ${crlv.plate}`);
    if (crlv.exerciseYear) noteParts.push(`Exercício: ${crlv.exerciseYear}`);
    if (crlv.renavam) noteParts.push(`Renavam: ${crlv.renavam}`);
    if (noteParts.length > 0) {
      setImportedCrlvNote(noteParts.join(' | '));
    }

    // Trigger FIPE lookup if we have brand, model, year
    const finalBrand = crlv.brand || customBrand;
    const finalModel = crlv.model || customModel;
    const finalYear = crlv.year || (vehicleYear ? parseInt(vehicleYear, 10) : null);
    
    if (finalBrand && finalModel && finalYear) {
      // Fire and forget FIPE lookup
      buscarFipeBrasilApi(finalBrand, finalModel, finalYear)
        .then(async (valor) => {
          if (valor && valor > 0) {
            try {
              // We don't have a vehicle ID yet for new vehicles, so we'll just let the save handle it
              // For editing, we could update immediately but let's keep it simple
              console.log('FIPE encontrada para preenchimento automático:', valor);
            } catch (error) {
              console.warn('Background FIPE update failed:', error);
            }
          }
        })
        .catch(() => {
          // Silently ignore
        });
    }

    // Show success feedback with rawSummary
    Alert.alert(
      'CRLV Importado com Sucesso',
      `${crlv.rawSummary}\n\nOs campos foram preenchidos automaticamente. Confira os dados e clique em Salvar.`,
      [{ text: 'OK' }]
    );

    // Hide paste input after successful import
    setShowPasteInput(false);
    setPasteText('');
  };

  const handleSave = async () => {
    if (!user?.id) return;
    
    if (!editingVehicle && (!planReady || !canCreateVehicle)) {
      setUpgradeInitialReason('No Plano Gratis voce pode cadastrar 1 veiculo ativo. Assine o Plano Pro para gerenciar veiculos ilimitados.');
      setShowUpgradeModal(true);
      return;
    }

    const trimmedName = name.trim();
    const odometer = Number(currentOdometer);
    const finalBrand = customBrand.trim() || selectedBrand || '';
    const finalModel = customModel.trim() || selectedModel || '';
    const year = vehicleYear ? parseInt(vehicleYear, 10) : new Date().getFullYear();

    if (!trimmedName) return;
    if (isNaN(odometer) || odometer < 0) return;
    if (!finalBrand) return;
    if (!finalModel) return;

    setSaving(true);
    try {
      const savedVehicle = await database.write(async () => {
        if (editingVehicle) {
          await editingVehicle.update((v) => {
            v.name = trimmedName;
            v.brand = finalBrand;
            v.model = finalModel;
            v.plate = plate.trim().toUpperCase() || '';
            v.currentOdometer = odometer;
            v.fuelType = fuelType;
            v.year = year;
          });
          return editingVehicle;
        } else {
          return await database.get<Vehicle>('vehicles').create((vehicle) => {
            vehicle.userId = user.id;
            vehicle.name = trimmedName;
            vehicle.brand = finalBrand;
            vehicle.model = finalModel;
            vehicle.plate = plate.trim().toUpperCase() || '';
            vehicle.currentOdometer = odometer;
            vehicle.fuelType = fuelType;
            vehicle.year = year;
          });
        }
      });
      
      // Create CRLV maintenance record if importedCrlvNote exists and plate is valid
      if (!editingVehicle && savedVehicle && importedCrlvNote && plate.trim()) {
        const taxInfo = calcularImpostosVeiculo({
          plate: plate.trim().toUpperCase(),
          model: finalModel,
          brand: finalBrand,
          year: year,
          fuelType: fuelType,
        });
        const dueDateStr = getNextDueDate(taxInfo.vencimentoCrlvEstimado);
        const [day, month, yearNum] = dueDateStr.split('/').map(Number);
        const dueDate = new Date(yearNum, month - 1, day).getTime();
        
        await database.write(async () => {
          await database.get<MaintenanceRecord>('maintenance_records').create((record) => {
            record.userId = user.id;
            record.vehicleId = savedVehicle.id;
            record.serviceType = 'CRLV / Licenciamento';
            record.cost = 0;
            record.status = 'scheduled';
            record.dueDate = dueDate;
            record.notes = importedCrlvNote;
          });
        });
      }
      
      if (savedVehicle && finalBrand && finalModel && year) {
        const vehicleId = savedVehicle.id;
        const currentSource = (savedVehicle as any).fipeSource;
        
        if (currentSource !== 'manual') {
          buscarFipeBrasilApi(finalBrand, finalModel, year)
            .then(async (valor) => {
              if (valor && valor > 0) {
                try {
                  await database.write(async () => {
                    const vehicle = await database.get<Vehicle>('vehicles').find(vehicleId);
                    await vehicle.update((v) => {
                      (v as any).fipeValue = valor;
                      (v as any).fipeSource = 'api';
                      (v as any).fipeUpdatedAt = Date.now();
                    });
                  });
                } catch (error) {
                  console.warn('Background FIPE update failed:', error);
                }
              }
            })
            .catch(() => {});
        }
      }
      
      resetForm();
      setShowForm(false);
      void syncNow();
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
          const now = new Date();
          
          await vehicle.update((v) => {
            v.deletedAt = now;
          });

          const fuelRecords = await database.get<FuelRecord>('fuel_records').query(Q.where('vehicle_id', vehicle.id)).fetch();
          for (const record of fuelRecords) {
            await record.update((r) => {
              (r as any).deletedAt = now;
            });
            await record.markAsDeleted();
          }

          const maintenanceRecords = await database.get<MaintenanceRecord>('maintenance_records').query(Q.where('vehicle_id', vehicle.id)).fetch();
          for (const record of maintenanceRecords) {
            await record.update((r) => {
              (r as any).deletedAt = now;
            });
            await record.markAsDeleted();
          }

          const dailyEarnings = await database.get<DailyEarning>('daily_earnings').query(Q.where('vehicle_id', vehicle.id)).fetch();
          for (const record of dailyEarnings) {
            await record.update((r) => {
              (r as any).deletedAt = now;
            });
            await record.markAsDeleted();
          }

          await vehicle.markAsDeleted();
        });
        await syncNow();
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

  const handleBuscarFipe = async (vehicle: Vehicle) => {
    if (!vehicle.brand || !vehicle.model || !vehicle.year) {
      Alert.alert('Dados incompletos', 'Marca, modelo e ano são necessários para buscar a FIPE online.');
      return;
    }

    setBuscarLoading(prev => ({ ...prev, [vehicle.id]: true }));

    try {
      const valor = await buscarFipeBrasilApi(vehicle.brand, vehicle.model, vehicle.year);
      
      if (valor && valor > 0) {
        await database.write(async () => {
          await vehicle.update((v) => {
            (v as any).fipeValue = valor;
            (v as any).fipeSource = 'api';
            (v as any).fipeUpdatedAt = Date.now();
          });
        });
        await saveFipeOverride(vehicle.id, null);
        Alert.alert('Sucesso', `FIPE oficial encontrada: ${formatCurrency(valor)}`);
      } else {
        Alert.alert(
          'Não encontrado',
          'Não foi possível obter a FIPE online (pode estar offline ou modelo não cadastrado).\n\nVocê pode informar o valor manualmente usando o botão "Editar".',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('Erro ao buscar FIPE:', error);
      Alert.alert('Erro', 'Ocorreu um erro ao buscar a FIPE online. Tente novamente ou edite manualmente.');
    } finally {
      setBuscarLoading(prev => ({ ...prev, [vehicle.id]: false }));
    }
  };

  const handleEditFipePress = (vehicle: Vehicle) => {
    const currentFipeValue = (vehicle as any).fipeValue;
    setEditFipeVehicleId(vehicle.id);
    setEditFipeValue(currentFipeValue ? String(currentFipeValue) : '');
    setEditFipeModalVisible(true);
  };

  const handleSaveEditFipe = async () => {
    if (!editFipeVehicleId) return;
    
    const valor = editFipeValue.trim() ? parseFloat(editFipeValue.replace(',', '.')) : null;
    
    if (valor !== null && (isNaN(valor) || valor <= 0)) {
      Alert.alert('Valor inválido', 'Digite um valor numérico maior que zero.');
      return;
    }

    try {
      await database.write(async () => {
        const vehicle = await database.get<Vehicle>('vehicles').find(editFipeVehicleId!);
        await vehicle.update((v) => {
          (v as any).fipeValue = valor;
          (v as any).fipeSource = valor !== null ? 'manual' : 'estimada';
          (v as any).fipeUpdatedAt = Date.now();
        });
      });
      await saveFipeOverride(editFipeVehicleId, null);
      setEditFipeModalVisible(false);
      setEditFipeVehicleId(null);
      setEditFipeValue('');
      Alert.alert('Salvo', valor ? `FIPE ajustada para ${formatCurrency(valor)}` : 'FIPE voltou para estimativa automática');
    } catch (error) {
      console.error('Erro ao salvar FIPE:', error);
      Alert.alert('Erro', 'Não foi possível salvar o valor.');
    }
  };

  const getFipeDisplayInfo = (vehicle: Vehicle) => {
    const fipeValue = (vehicle as any).fipeValue;
    const fipeSource = (vehicle as any).fipeSource;
    const fipeUpdatedAt = (vehicle as any).fipeUpdatedAt;
    
    if (fipeValue !== null && fipeValue !== undefined) {
      let label = '';
      if (fipeSource === 'api') label = 'FIPE Oficial';
      else if (fipeSource === 'manual') label = 'FIPE Manual';
      else label = 'FIPE';
      
      if (fipeUpdatedAt) {
        const date = new Date(fipeUpdatedAt);
        label += ` (${date.toLocaleDateString('pt-BR')})`;
      }
      return { value: fipeValue, label, source: fipeSource || 'estimada' };
    }
    
    return { value: null, label: 'FIPE Est.', source: 'estimada' };
  };

  const renderVehicleCard = (vehicle: Vehicle) => {
    const tco = findVehicleTco(vehicle.brand, vehicle.model, vehicle.fuelType) || 0;
    const uberLabel = getUberEligibilityLabel(
      VEHICLE_CATALOG.find(b => b.brand === vehicle.brand)?.models.find(m => m.name === vehicle.model),
      vehicle.year
    );

    const fipeInfo = getFipeDisplayInfo(vehicle);
    const fipeOverride = fipeInfo.value;
    const taxInfo = calcularImpostosVeiculo({
      plate: vehicle.plate,
      model: vehicle.model,
      brand: vehicle.brand,
      year: vehicle.year,
      fuelType: vehicle.fuelType,
      fipeOverride: fipeOverride ?? undefined,
    });

    const isBuscarLoading = buscarLoading[vehicle.id];

    return (
      <View key={vehicle.id} className="bg-surface rounded-xl p-4 border border-border mb-3">
        <View className="flex-1">
          <Text className="text-lg font-bold text-text">{vehicle.name}</Text>
          {vehicle.plate && (
            <Text className="text-textSecondary mt-1">Placa: {vehicle.plate}</Text>
          )}
          <View className="flex-row flex-wrap gap-3 mt-2">
            <View className="flex-row items-center gap-1">
              <Ionicons name="flash" size={16} color="#1E3A8A" />
              <Text className="text-sm text-textSecondary">{vehicle.fuelType || 'Não informado'}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Ionicons name="speedometer" size={16} color="#1E3A8A" />
              <Text className="text-sm text-textSecondary">{formatOdometer(vehicle.currentOdometer)}</Text>
            </View>
            {(vehicle.brand || vehicle.model) && (
              <View className="flex-row items-center gap-1">
                <Ionicons name="car-outline" size={16} color="#1E3A8A" />
                <Text className="text-sm text-textSecondary">
                  {vehicle.brand || ''} {vehicle.model || ''}
                </Text>
              </View>
            )}
          </View>
          <View className="mt-2 flex-row items-center gap-2 flex-wrap">
            <Ionicons name="cash-outline" size={16} color="#059669" />
            <Text className="text-sm font-medium text-textSecondary">
              TCO base: {formatCurrency(tco)} / km
            </Text>
            <View className="w-px-1 h-4 bg-border mx-1" />
            <Ionicons name="car-sport-outline" size={16} color="#1E3A8A" />
            <Text className="text-sm font-medium text-textSecondary">{uberLabel}</Text>
          </View>

          <View className="mt-3 pt-3 border-t border-border/50">
            <View className="flex-row justify-between items-center text-sm">
              <Text className="text-textSecondary">
                {fipeInfo.label}:
              </Text>
              <View className="flex-row items-center gap-2">
                <Text className="font-medium text-text">
                  {fipeInfo.value !== null ? `R$ ${formatCurrencyCompact(fipeInfo.value)}` : '—'}
                </Text>
                <TouchableOpacity
                  onPress={() => handleBuscarFipe(vehicle)}
                  disabled={isBuscarLoading || !vehicle.brand || !vehicle.model || !vehicle.year}
                  className="px-2 py-1 rounded border border-slate-300 bg-white"
                >
                  <Text className="text-xs font-medium text-slate-700">
                    {isBuscarLoading ? '...' : 'Buscar'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleEditFipePress(vehicle)}
                  className="px-2 py-1 rounded border border-slate-300 bg-white"
                >
                  <Text className="text-xs font-medium text-slate-700">Editar</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View className="flex-row justify-between items-center text-sm mt-1">
              <Text className="text-textSecondary">Final Placa:</Text>
              <Text className="font-medium text-text">{taxInfo.finalPlaca}</Text>
            </View>
            <View className="flex-row justify-between items-center text-sm mt-1">
              <Text className="text-textSecondary">
                {taxInfo.isentoIpva ? 'IPVA Est.:' : `IPVA Est. (${taxInfo.aliquotaPercentual}%):`}
              </Text>
              <Text className="font-medium text-text">
                {taxInfo.isentoIpva
                  ? 'Isento (+15 anos)'
                  : `R$ ${formatCurrencyCompact(taxInfo.ipvaEstimado)} (3x R$ ${formatCurrencyCompact(taxInfo.ipvaParcela3x)})`}
              </Text>
            </View>
            <View className="flex-row justify-between items-center text-sm mt-1">
              <Text className="text-textSecondary">Venc. Est.:</Text>
              <Text className="font-medium text-text">
                IPVA: {taxInfo.vencimentoIpvaEstimado} | CRLV: {taxInfo.vencimentoCrlvEstimado}
              </Text>
            </View>

            <View className="flex-row gap-2 mt-3 pt-2 border-t border-border/50">
              {!taxInfo.isentoIpva && (
                <TouchableOpacity
                  onPress={() => handleLaunchIpva(vehicle, taxInfo)}
                  className="flex-1 bg-blue-50 border border-blue-200 py-1.5 px-2 rounded-lg flex-row items-center justify-center gap-1"
                >
                  <Ionicons name="document-text-outline" size={16} color="#1E3A8A" />
                  <Text className="text-xs font-medium text-blue-700">+ Lançar IPVA</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => handleLaunchCrlv(vehicle, taxInfo)}
                className={`flex-1 bg-green-50 border border-green-200 py-1.5 px-2 rounded-lg flex-row items-center justify-center gap-1 ${taxInfo.isentoIpva ? '' : ''}`}
              >
                <Ionicons name="card-outline" size={16} color="#059669" />
                <Text className="text-xs font-medium text-green-700">+ Lançar CRLV</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View className="flex-row justify-end gap-2 mt-3 pt-3 border-t border-border">
            <TouchableOpacity
              onPress={() => populateFormForEdit(vehicle)}
              className="bg-slate-200 border border-slate-300 px-3 py-1.5 rounded-lg"
            >
              <Text className="text-slate-900 font-semibold text-sm">Editar</Text>
            </TouchableOpacity>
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
        </View>
        {confirmDeleteId === vehicle.id && (
          <Text className="text-xs text-red-600 mt-2 text-center">Toque novamente para confirmar exclusão</Text>
        )}
      </View>
    );
  };

  const renderBrandChips = () => (
    <View className="space-y-3">
      <Text className="text-sm text-textSecondary mb-2">Marca</Text>
      <View className="flex-row flex-wrap gap-2">
        {allBrands.map((brand) => {
          const isSelected = (selectedBrand === brand || customBrand === brand) && brand !== 'Outro';
          return (
            <TouchableOpacity
              key={brand}
              onPress={() => handleBrandSelect(brand)}
              className={`px-4 py-2 rounded-full border ${
                isSelected
                  ? 'bg-primary border-primary'
                  : 'bg-white border-slate-300'
              }`}
            >
              <Text className={isSelected ? 'text-white font-semibold' : 'text-slate-800'}>
                {brand}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {customBrand && (
        <TextInput
          value={customBrand}
          onChangeText={setCustomBrand}
          placeholder="Digite a marca"
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
          autoCapitalize="words"
          maxLength={30}
          placeholderTextColor="#64748B"
          style={{ color: '#0F172A' }}
        />
      )}
    </View>
  );

  const renderModelChips = () => {
    if (!selectedBrand && !customBrand) return null;

    return (
      <View className="space-y-3">
        <Text className="text-sm text-textSecondary mb-2">Modelo</Text>
        <View className="flex-row flex-wrap gap-2">
          {modelsForSelectedBrand.map((model) => {
            const isSelected = (selectedModel === model || customModel === model) && model !== 'Outro';
            return (
              <TouchableOpacity
                key={model}
                onPress={() => handleModelSelect(model)}
                className={`px-4 py-2 rounded-full border ${
                  isSelected
                    ? 'bg-primary border-primary'
                    : 'bg-white border-slate-300'
                }`}
              >
                <Text className={isSelected ? 'text-white font-semibold' : 'text-slate-800'}>
                  {model}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {customModel && (
          <TextInput
            value={customModel}
            onChangeText={setCustomModel}
            placeholder="Digite o modelo"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
            autoCapitalize="words"
            maxLength={30}
            placeholderTextColor="#64748B"
            style={{ color: '#0F172A' }}
          />
        )}
      </View>
    );
  };

  const renderSearchResults = () => {
    if (!showSearchResults || !searchQuery.trim()) return null;
    const results = searchVehicles(searchQuery);
    if (results.length === 0) return null;

    return (
      <View className="bg-white border border-slate-300 rounded-lg mt-2 max-h-60 overflow-hidden">
        <FlatList
          data={results}
          keyExtractor={(item) => `${item.brand}-${item.model.name}`}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => handleSearchSelect(item)}
              className="px-4 py-3 border-b border-slate-200 last:border-b-0"
            >
              <Text className="font-medium text-text">{item.brand} {item.model.name}</Text>
              <Text className="text-sm text-textSecondary">
                {item.model.category} • {item.model.uberTier}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>
    );
  };

  const renderCrlvImportBlock = () => (
    <View className="bg-primary/5 border border-primary/20 rounded-lg p-3 mb-4">
      <Text className="text-sm font-medium text-primary mb-2 flex-row items-center gap-1">
        <Ionicons name="document-text-outline" size={16} color="#1E3A8A" />
        Importar CRLV Digital
      </Text>
      <Text className="text-xs text-textSecondary mb-3">
        Preencha automaticamente marca, modelo, ano e placa importando seu CRLV Digital
      </Text>
      
      {Platform.OS === 'web' && (
        <View className="mb-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileImport(file);
            }}
          />
          <TouchableOpacity
            onPress={() => fileInputRef.current?.click()}
            disabled={importLoading}
            className="w-full bg-white border border-primary/30 py-2 px-3 rounded-lg flex-row items-center justify-center gap-2"
          >
            {importLoading ? (
              <ActivityIndicator size="small" color="#1E3A8A" />
            ) : (
              <Ionicons name="cloud-download-outline" size={18} color="#1E3A8A" />
            )}
            <Text className={importLoading ? 'text-slate-500' : 'text-primary font-medium'}>
              {importLoading ? 'Processando...' : 'Importar CRLV Digital (PDF)'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <View className="space-y-2">
        <TouchableOpacity
          onPress={() => setShowPasteInput(!showPasteInput)}
          className={`w-full bg-white border py-2 px-3 rounded-lg flex-row items-center justify-center gap-2 ${
            showPasteInput ? 'border-primary bg-primary/5' : 'border-slate-300'
          }`}
        >
          <Ionicons name={showPasteInput ? 'remove-circle-outline' : 'clipboard-outline'} size={18} color="#1E3A8A" />
          <Text className={showPasteInput ? 'text-primary font-medium' : 'text-slate-700 font-medium'}>
            {showPasteInput ? 'Ocultar colar texto' : 'Colar texto do CDT'}
          </Text>
        </TouchableOpacity>

        {showPasteInput && (
          <View className="space-y-2">
            <TextInput
              value={pasteText}
              onChangeText={setPasteText}
              placeholder="Cole aqui o texto copiado do CRLV Digital (CDT)..."
              className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
              multiline
              numberOfLines={4}
              maxLength={5000}
              placeholderTextColor="#64748B"
              style={{ color: '#0F172A' }}
            />
            <TouchableOpacity
              onPress={handlePasteImport}
              disabled={importLoading || !pasteText.trim()}
              className="w-full bg-primary py-2 px-3 rounded-lg flex-row items-center justify-center gap-2"
            >
              {importLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
              )}
              <Text className={importLoading || !pasteText.trim() ? 'text-white/70' : 'text-white font-medium'}>
                {importLoading ? 'Processando...' : 'Preencher dados'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );

  const renderForm = () => (
    <View className="bg-surface rounded-xl p-4 border border-border mb-4 animate-fade-in">
      <View className="flex-row justify-between items-center mb-4">
        <Text className="text-xl font-bold text-text">
          {editingVehicle ? 'Editar Veículo' : 'Novo Veículo'}
        </Text>
        <TouchableOpacity onPress={() => { resetForm(); setShowForm(false); }}>
          <Ionicons name="close" size={24} color="#64748B" />
        </TouchableOpacity>
      </View>

      {/* CRLV Import Block - only for new vehicles */}
      {!editingVehicle && renderCrlvImportBlock()}

      <View className="space-y-3">
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ex: Onix 1.0"
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
          autoCapitalize="words"
          maxLength={50}
          placeholderTextColor="#64748B"
          style={{ color: '#0F172A' }}
        />

        <TextInput
          value={plate}
          onChangeText={setPlate}
          placeholder="Ex: ABC1D23"
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
          autoCapitalize="characters"
          maxLength={8}
          placeholderTextColor="#64748B"
          style={{ color: '#0F172A' }}
        />

        <TextInput
          value={currentOdometer}
          onChangeText={setCurrentOdometer}
          placeholder="Km atual (ex: 45000)"
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
          keyboardType="numeric"
          maxLength={10}
          placeholderTextColor="#64748B"
          style={{ color: '#0F172A' }}
        />

        <TextInput
          value={searchQuery}
          onChangeText={(text) => {
            setSearchQuery(text);
            setShowSearchResults(text.length > 0);
          }}
          placeholder="Buscar carro (ex: Sandero 1.6, Onix, Civic)..."
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
          autoCapitalize="words"
          maxLength={50}
          placeholderTextColor="#64748B"
          style={{ color: '#0F172A' }}
        />
        {renderSearchResults()}

        {renderBrandChips()}
        {renderModelChips()}

        <View className="space-y-2">
          <Text className="text-sm text-textSecondary mb-2">Ano do Veículo</Text>
          <TextInput
            value={vehicleYear}
            onChangeText={(text) => setVehicleYear(text.replace(/\D/g, '').slice(0, 4))}
            placeholder="Ex: 2022"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
            keyboardType="numeric"
            maxLength={4}
            placeholderTextColor="#64748B"
            style={{ color: '#0F172A' }}
          />
        </View>

        <View>
          <Text className="text-sm text-textSecondary mb-2">Combustível</Text>
          <View className="flex-row flex-wrap gap-2">
            {fuelTypes.map((type) => {
              const isSelected = fuelType === type;
              return (
                <TouchableOpacity
                  key={type}
                  onPress={() => setFuelType(type)}
                  className={`px-4 py-2 rounded-full border ${
                    isSelected
                      ? 'bg-primary border-primary'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  <Text className={isSelected ? 'text-white font-semibold' : 'text-slate-800'}>
                    {type}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {selectedVehicleInfo && (
          <View className="bg-primary/5 border border-primary/20 rounded-lg p-3 mt-2">
            <View className="flex-row items-center gap-2 mb-1">
              <Ionicons name="cash-outline" size={18} color="#059669" />
              <Text className="text-sm font-medium text-text">
                TCO base: {formatCurrency(selectedVehicleInfo.tco)} / km
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Ionicons name="car-sport-outline" size={18} color="#1E3A8A" />
              <Text className="text-sm font-medium text-text">{selectedVehicleInfo.uberLabel}</Text>
            </View>
          </View>
        )}

        <View className="flex-row gap-2 mt-2">
          <TouchableOpacity
            onPress={handleSave}
            disabled={saving}
            className={`flex-1 py-3 rounded-lg flex-row items-center justify-center gap-2 ${
              saving ? 'bg-slate-300' : 'bg-primary'
            }`}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name="save" size={20} color="#fff" />
            )}
            <Text className="text-white font-medium">
              {saving ? 'Salvando...' : editingVehicle ? 'Atualizar Veículo' : 'Salvar Veículo'}
            </Text>
          </TouchableOpacity>
          {editingVehicle && (
            <TouchableOpacity
              onPress={() => resetForm()}
              className="flex-1 bg-white border border-slate-300 py-3 rounded-lg flex-row items-center justify-center gap-2"
            >
              <Ionicons name="close" size={20} color="#64748B" />
              <Text className="text-slate-900 font-medium">Cancelar Edição</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );

  const renderEditFipeModal = () => (
    <Modal visible={editFipeModalVisible} animationType="slide" transparent={true}>
      <View className="flex-1 bg-black/50 justify-center items-center p-4">
        <View className="bg-white rounded-xl p-4 w-full max-w-md shadow-xl">
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-lg font-bold text-text">Ajustar FIPE</Text>
            <TouchableOpacity onPress={() => { setEditFipeModalVisible(false); setEditFipeVehicleId(null); setEditFipeValue(''); }}>
              <Ionicons name="close" size={24} color="#64748B" />
            </TouchableOpacity>
          </View>
          
          <Text className="text-sm text-textSecondary mb-3">
            Digite o valor exato da FIPE (ou deixe vazio para voltar à estimativa automática)
          </Text>
          
          <TextInput
            value={editFipeValue}
            onChangeText={(text) => setEditFipeValue(text.replace(/[^0-9.,]/g, '').replace(',', '.'))}
            placeholder="Ex: 85000 ou 85.000,00"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-slate-900 placeholder:text-slate-500"
            keyboardType="decimal-pad"
            maxLength={15}
            placeholderTextColor="#64748B"
            style={{ color: '#0F172A' }}
          />
          
          <View className="flex-row gap-2 mt-4">
            <TouchableOpacity
              onPress={() => { setEditFipeModalVisible(false); setEditFipeVehicleId(null); setEditFipeValue(''); }}
              className="flex-1 bg-white border border-slate-300 py-3 rounded-lg flex-row items-center justify-center"
            >
              <Text className="text-slate-900 font-medium">Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleSaveEditFipe}
              className="flex-1 bg-primary py-3 rounded-lg flex-row items-center justify-center"
            >
              <Text className="text-white font-medium">Salvar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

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

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-background"
      keyboardVerticalOffset={90}
    >
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 100 }}
      >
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
              onPress={handleAddVehiclePress}
              disabled={!planReady}
              className={`bg-primary p-3 rounded-full shadow-lg ${!planReady ? 'opacity-50' : ''}`}
            >
              <Ionicons name={showForm ? 'remove' : 'add'} size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {showForm && renderForm()}

          {!isProActive && vehicles.length > 0 && (
            <View className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex-row items-center gap-3">
              <Ionicons name="information-circle-outline" size={24} color="#F59E0B" />
              <View className="flex-1">
                <Text className="text-sm font-medium text-amber-900">Plano Grátis Ativo</Text>
                <Text className="text-xs text-amber-800 mt-0.5">
                  {vehicles.length} de 1 veículo usado. 
                  {canCreateVehicle ? 'Pode adicionar mais 1.' : 'Limite atingido.'}
                  <Text className="text-amber-700 font-medium ml-1"> Indique motoristas para ganhar Plano Pro grátis.</Text>
                </Text>
              </View>
            </View>
          )}

          {isProActive && proUntil && (
            <View className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex-row items-center gap-3">
              <Ionicons name="checkmark-circle-outline" size={24} color="#059669" />
              <View className="flex-1">
                <Text className="text-sm font-medium text-emerald-900">Plano Pro Ativo</Text>
                <Text className="text-xs text-emerald-800 mt-0.5">
                  Válido até {new Date(proUntil).toLocaleDateString('pt-BR')}. Veículos ilimitados liberados.
                </Text>
              </View>
            </View>
          )}

          {vehicles.length === 0 ? (
            <View className="bg-surface rounded-xl p-4 border border-border">
              <Text className="text-textSecondary text-center py-8">
                Nenhum veículo cadastrado ainda
              </Text>
              <TouchableOpacity
                onPress={handleAddVehiclePress}
                disabled={!planReady}
                className={`mt-4 flex-row items-center justify-center gap-2 bg-primary/10 p-3 rounded-lg border border-primary ${!planReady ? 'opacity-50' : ''}`}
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
      
      {renderEditFipeModal()}
      
      <UpgradeProModal
        visible={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        initialReason={upgradeInitialReason}
      />
    </KeyboardAvoidingView>
  );
}
