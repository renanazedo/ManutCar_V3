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
import { VEHICLE_CATALOG, VehicleModel, searchVehicles, getUberEligibilityLabel, findVehicleTco, findVehicleModel } from '@/constants/vehicleCatalog';
import {
  calcularImpostosVeiculo,
  getSavedFipe,
  saveFipeOverride,
  buscarFipeDetalhadaBrasilApi,
  FipeLookupResult,
  BrazilianUF,
  BRAZILIAN_UFS,
  DEFAULT_UF,
  isValidBrazilianUF,
  getSavedVehicleUfs,
  saveVehicleUf,
  getDefaultUserUf,
  saveDefaultUserUf,
} from '../../../src/utils/vehicleTaxes';
import { extractTextFromPdfFile, parseVehicleOrDriverDocument, ParsedCrlvData, ParsedDocumentResult } from '@/src/utils/documentParser';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UpgradeProModal } from '@/src/components/UpgradeProModal';
import { scheduleDocumentReminder } from '@/src/utils/notifications';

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

  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [vehicleYear, setVehicleYear] = useState('');
  const [defaultUf, setDefaultUf] = useState<BrazilianUF>(DEFAULT_UF);
  const [vehicleUf, setVehicleUf] = useState<BrazilianUF>(DEFAULT_UF);
  const [showUfPicker, setShowUfPicker] = useState(false);
  const [vehicleUfs, setVehicleUfs] = useState<Record<string, BrazilianUF>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);

  // CRLV Import states
  const [showPasteInput, setShowPasteInput] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importedCrlvNote, setImportedCrlvNote] = useState<string | null>(null);
  const [importedRawModel, setImportedRawModel] = useState<string | null>(null);
  const [crlvImportedNotice, setCrlvImportedNotice] = useState(false);
  const [fipePreviewLoading, setFipePreviewLoading] = useState(false);
  const [importedFipePreview, setImportedFipePreview] = useState<{
    brand: string;
    model: string;
    year: number;
    result: FipeLookupResult;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importSessionRef = useRef(0);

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

  const selectedVehicleInfo = useMemo(() => {
    if (!brand || !model) return null;
    const modelData = findVehicleModel(brand, model);
    const year = vehicleYear ? parseInt(vehicleYear, 10) : null;
    const tco = findVehicleTco(brand, model, fuelType) || 0;
    const uberLabel = year ? getUberEligibilityLabel(modelData, year) : 'Informe o ano para ver elegibilidade Uber';
    return { tco, uberLabel, modelData };
  }, [brand, model, vehicleYear, fuelType]);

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
    setBrand('');
    setModel('');
    setVehicleYear('');
    setVehicleUf(defaultUf);
    setShowUfPicker(false);
    setSearchQuery('');
    setShowSearchResults(false);
    importSessionRef.current += 1;
    setShowPasteInput(false);
    setPasteText('');
    setImportedCrlvNote(null);
    setImportedRawModel(null);
    setCrlvImportedNotice(false);
    setFipePreviewLoading(false);
    setImportedFipePreview(null);
    setEditingVehicle(null);
  };

  const populateFormForEdit = (vehicle: Vehicle) => {
    importSessionRef.current += 1;
    setEditingVehicle(vehicle);
    setName(vehicle.name);
    setPlate(vehicle.plate || '');
    setCurrentOdometer(String(vehicle.currentOdometer || 0));
    setFuelType((vehicle.fuelType as 'Flex' | 'Gasolina' | 'Etanol' | 'Diesel' | 'GNV' | 'Elétrico') || 'Flex');
    setBrand(vehicle.brand || '');
    setModel(vehicle.model || '');
    setVehicleYear(String(vehicle.year || ''));
    setVehicleUf(vehicleUfs[vehicle.id] || defaultUf);
    setShowUfPicker(false);
    setShowForm(true);
    setShowSearchResults(false);
    setShowPasteInput(false);
    setPasteText('');
    setImportedCrlvNote(null);
    setImportedRawModel(null);
    setCrlvImportedNotice(false);
    setFipePreviewLoading(false);
    setImportedFipePreview(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const showAlertMessage = (title: string, message: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message, [{ text: 'OK' }]);
    }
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
      showAlertMessage('Erro', 'Não foi possível ler o arquivo PDF. Tente colar o texto do CDT ou preencha manualmente.');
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
      showAlertMessage('Atenção', 'Cole o texto do CRLV Digital antes de continuar.');
      return;
    }

    setImportLoading(true);
    try {
      const result = parseVehicleOrDriverDocument(pasteText);
      handleParsedResult(result);
    } catch (error) {
      console.error('Erro ao processar texto:', error);
      showAlertMessage('Erro', 'Não foi possível processar o texto. Verifique se copiou o conteúdo completo do CRLV Digital.');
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
      showAlertMessage(
        'Documento não reconhecido',
        'Não foi possível identificar um CRLV Digital válido no arquivo/texto fornecido.\n\nVerifique se:\n• É um CRLV Digital (PDF do CDT)\n• O texto foi copiado completamente\n\nVocê pode preencher os dados manualmente.'
      );
      return;
    }

    const crlv = result as ParsedCrlvData;
    
    // Auto-fill form fields
    if (crlv.plate) {
      setPlate(crlv.plate);
    }
    if (crlv.uf && isValidBrazilianUF(crlv.uf)) {
      setVehicleUf(crlv.uf);
      setShowUfPicker(false);
    }
    if (crlv.year) {
      setVehicleYear(String(crlv.year));
    }
    if (crlv.brand) {
      setBrand(crlv.brand);
    }
    if (crlv.model) {
      setModel(crlv.model);
      
      // Auto-fill vehicle name if empty and we have a model from CRLV
      if (!name.trim() && crlv.model) {
        setName(crlv.model);
      }
    }

    // Preencher tipo de combustível se disponível no CRLV
    let resolvedFuelType = fuelType;
    if (crlv.fuelType) {
      const mappedFuelType = mapFuelType(crlv.fuelType);
      if (mappedFuelType) {
        resolvedFuelType = mappedFuelType;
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

    const sessionId = ++importSessionRef.current;
    setImportedRawModel(crlv.rawModel || null);
    setCrlvImportedNotice(true);
    setImportedFipePreview(null);

    // Trigger FIPE lookup if we have brand, model, year
    const finalBrand = crlv.brand || brand;
    const finalModel = crlv.model || model;
    const finalYear = crlv.year || (vehicleYear ? parseInt(vehicleYear, 10) : null);
    
    if (finalBrand && finalModel && finalYear) {
      setFipePreviewLoading(true);
      buscarFipeDetalhadaBrasilApi(finalBrand, finalModel, finalYear, resolvedFuelType, crlv.rawModel)
        .then((fipeResult) => {
          if (importSessionRef.current !== sessionId) return;
          if (fipeResult && fipeResult.valor > 0) {
            setImportedFipePreview({
              brand: finalBrand,
              model: finalModel,
              year: finalYear,
              result: fipeResult,
            });
          }
        })
        .catch(() => {
          // Silently ignore
        })
        .finally(() => {
          if (importSessionRef.current === sessionId) {
            setFipePreviewLoading(false);
          }
        });
    }

    // Show success feedback with rawSummary
    showAlertMessage(
      'CRLV Importado com Sucesso',
      `${crlv.rawSummary}\n\nOs campos foram preenchidos automaticamente. Como o CRLV costuma abreviar o modelo, confirme se marca, modelo e versão estão corretos antes de salvar.`
    );

    // Hide paste input after successful import
    setShowPasteInput(false);
    setPasteText('');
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

  const syncAutoDocTaxRecords = async (
    targetVehicle: Vehicle,
    uf: BrazilianUF,
    options?: {
      fipeOverride?: number | null;
      autoNoteExtra?: string | null;
      createIfMissing?: boolean;
      scheduleReminders?: boolean;
    }
  ) => {
    if (!user?.id || !targetVehicle.plate?.trim()) return;

    const normalizedPlate = targetVehicle.plate.trim().toUpperCase();
    const fipeValueToUse =
      options?.fipeOverride !== undefined
        ? (options.fipeOverride ?? undefined)
        : (targetVehicle.fipeValue ?? undefined);

    const taxInfo = calcularImpostosVeiculo({
      plate: normalizedPlate,
      model: targetVehicle.model,
      brand: targetVehicle.brand,
      year: targetVehicle.year,
      fuelType: targetVehicle.fuelType,
      uf,
      fipeOverride: fipeValueToUse,
    });

    const parseDueDate = (dayMonth: string) => {
      const fullStr = getNextDueDate(dayMonth);
      const [d, m, y] = fullStr.split('/').map(Number);
      return new Date(y, m - 1, d);
    };

    const crlvDueDate = parseDueDate(taxInfo.vencimentoCrlvEstimado);
    const ipvaDueDate = parseDueDate(taxInfo.vencimentoIpvaEstimado);

    const itemsToSync: Array<{
      serviceType: string;
      description: string;
      dueDate: Date;
      cost: number;
      createAllowed: boolean;
    }> = [
      {
        serviceType: 'CRLV / Licenciamento',
        description: `Licenciamento anual - Placa ${normalizedPlate} (${uf})`,
        dueDate: crlvDueDate,
        cost: taxInfo.licenciamentoEstimado,
        createAllowed: Boolean(options?.createIfMissing),
      },
      taxInfo.isentoIpva
        ? {
            serviceType: 'IPVA',
            description: `IPVA ${uf} (Isento) - Placa ${normalizedPlate}`,
            dueDate: ipvaDueDate,
            cost: 0,
            createAllowed: false,
          }
        : {
            serviceType: 'IPVA',
            description: `IPVA ${uf} (${taxInfo.aliquotaPercentual}%) - Placa ${normalizedPlate}`,
            dueDate: ipvaDueDate,
            cost: taxInfo.ipvaEstimado,
            createAllowed: Boolean(options?.createIfMissing),
          },
    ];

    const autoNote = options?.autoNoteExtra
      ? `[AUTO-DOC] ${options.autoNoteExtra}`
      : `[AUTO-DOC] Placa: ${normalizedPlate} | UF: ${uf}`;

    const existingRecords = await database
      .get<MaintenanceRecord>('maintenance_records')
      .query(
        Q.where('vehicle_id', targetVehicle.id),
        Q.where('deleted_at', null)
      )
      .fetch();

    await database.write(async () => {
      for (const item of itemsToSync) {
        const existing = existingRecords.find(
          (r) =>
            r.serviceType === item.serviceType &&
            !(r.notes || '').includes('[PAGO]') &&
            ((r.notes || '').includes('[AUTO-DOC]') ||
              (r.cost === 0 && r.nextDueDate && r.nextDueDate.getTime() > Date.now()))
        );
        if (existing) {
          const keepExistingAutoNote =
            (existing.notes || '').includes('[AUTO-DOC]') && !options?.autoNoteExtra;
          await existing.update((r) => {
            r.date = item.dueDate;
            r.description = item.description;
            r.cost = item.cost;
            r.nextDueDate = item.dueDate;
            r.notes = keepExistingAutoNote ? existing.notes : autoNote;
          });
        } else if (item.createAllowed) {
          await database.get<MaintenanceRecord>('maintenance_records').create((record) => {
            record.userId = user.id;
            record.vehicleId = targetVehicle.id;
            record.date = item.dueDate;
            record.serviceType = item.serviceType;
            record.description = item.description;
            record.odometer = 0;
            record.cost = item.cost;
            record.workshopName = '';
            record.nextDueOdometer = 0;
            record.nextDueDate = item.dueDate;
            record.notes = autoNote;
          });
        }
      }
    });

    if (options?.scheduleReminders) {
      try {
        for (const item of itemsToSync) {
          if (!item.createAllowed) continue;
          void scheduleDocumentReminder({
            title: `Vencimento próximo: ${item.serviceType}`,
            body: `${targetVehicle.name} - ${item.serviceType}`,
            dueDate: item.dueDate,
          });
        }
      } catch {
        // Silenciosamente ignora erros de agendamento de notificação
      }
    }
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
    const finalBrand = brand.trim();
    const finalModel = model.trim();
    const year = vehicleYear ? parseInt(vehicleYear, 10) : new Date().getFullYear();

    if (!trimmedName) return;
    if (isNaN(odometer) || odometer < 0) return;
    if (!finalBrand) return;
    if (!finalModel) return;

    const previewMatchesCurrent =
      importedFipePreview &&
      importedFipePreview.brand === finalBrand &&
      importedFipePreview.model === finalModel &&
      importedFipePreview.year === year;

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
            if (previewMatchesCurrent && v.fipeSource !== 'manual') {
              v.fipeValue = importedFipePreview.result.valor;
              v.fipeSource = 'api';
              v.fipeUpdatedAt = Date.now();
            }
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
            if (previewMatchesCurrent) {
              vehicle.fipeValue = importedFipePreview.result.valor;
              vehicle.fipeSource = 'api';
              vehicle.fipeUpdatedAt = Date.now();
            }
          });
        }
      });
      
      // Create or update CRLV and IPVA scheduled alerts when registering or editing a vehicle with plate
      if (savedVehicle && plate.trim()) {
        await syncAutoDocTaxRecords(savedVehicle, vehicleUf, {
          fipeOverride: previewMatchesCurrent
            ? importedFipePreview.result.valor
            : (savedVehicle.fipeValue ?? undefined),
          autoNoteExtra: importedCrlvNote,
          createIfMissing: !editingVehicle || Boolean(importedCrlvNote),
          scheduleReminders: !editingVehicle || Boolean(importedCrlvNote),
        });
      }
      
      if (savedVehicle && finalBrand && finalModel && year && !previewMatchesCurrent) {
        const vehicleId = savedVehicle.id;
        const currentSource = savedVehicle.fipeSource;

        if (currentSource !== 'manual') {
          buscarFipeDetalhadaBrasilApi(
            finalBrand,
            finalModel,
            year,
            fuelType,
            importedRawModel ?? undefined
          )
            .then(async (fipeResult) => {
              if (fipeResult && fipeResult.valor > 0) {
                try {
                  const updatedVehicle = await database.write(async () => {
                    const vehicle = await database.get<Vehicle>('vehicles').find(vehicleId);
                    await vehicle.update((v) => {
                      v.fipeValue = fipeResult.valor;
                      v.fipeSource = 'api';
                      v.fipeUpdatedAt = Date.now();
                    });
                    return vehicle;
                  });
                  await syncAutoDocTaxRecords(updatedVehicle, vehicleUf, {
                    fipeOverride: fipeResult.valor,
                    createIfMissing: false,
                  });
                  void syncNow();
                } catch (error) {
                  console.warn('Background FIPE update failed:', error);
                }
              }
            })
            .catch(() => {});
        }
      }
      
      if (savedVehicle) {
        await saveVehicleUf(savedVehicle.id, vehicleUf);
        await saveDefaultUserUf(vehicleUf);
        setDefaultUf(vehicleUf);
        setVehicleUfs((prev) => ({ ...prev, [savedVehicle.id]: vehicleUf }));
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
      showAlertMessage('Dados incompletos', 'Marca, modelo e ano são necessários para buscar a FIPE online.');
      return;
    }

    setBuscarLoading(prev => ({ ...prev, [vehicle.id]: true }));

    try {
      const fipeResult = await buscarFipeDetalhadaBrasilApi(
        vehicle.brand,
        vehicle.model,
        vehicle.year,
        vehicle.fuelType
      );
      
      if (fipeResult && fipeResult.valor > 0) {
        await database.write(async () => {
          await vehicle.update((v) => {
            (v as any).fipeValue = fipeResult.valor;
            (v as any).fipeSource = 'api';
            (v as any).fipeUpdatedAt = Date.now();
          });
        });
        await saveFipeOverride(vehicle.id, null);
        await syncAutoDocTaxRecords(vehicle, vehicleUfs[vehicle.id] || defaultUf, {
          fipeOverride: fipeResult.valor,
          createIfMissing: false,
        });
        void syncNow();
        const approxNote = fipeResult.aproximado
          ? '\n\nCorrespondência aproximada — se seu veículo for outra versão, toque em "Editar" para ajustar.'
          : '';
        showAlertMessage(
          'Sucesso',
          `FIPE oficial encontrada: ${formatCurrency(fipeResult.valor)}\nVersão FIPE: ${fipeResult.modelo}${approxNote}`
        );
      } else {
        showAlertMessage(
          'Não encontrado',
          'Não foi possível obter a FIPE online (pode estar offline ou modelo não cadastrado).\n\nVocê pode informar o valor manualmente usando o botão "Editar".'
        );
      }
    } catch (error) {
      console.error('Erro ao buscar FIPE:', error);
      showAlertMessage('Erro', 'Ocorreu um erro ao buscar a FIPE online. Tente novamente ou edite manualmente.');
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
      showAlertMessage('Valor inválido', 'Digite um valor numérico maior que zero.');
      return;
    }

    try {
      const updatedVehicle = await database.write(async () => {
        const vehicle = await database.get<Vehicle>('vehicles').find(editFipeVehicleId!);
        await vehicle.update((v) => {
          (v as any).fipeValue = valor;
          (v as any).fipeSource = valor !== null ? 'manual' : 'estimada';
          (v as any).fipeUpdatedAt = Date.now();
        });
        return vehicle;
      });
      await saveFipeOverride(editFipeVehicleId, null);
      await syncAutoDocTaxRecords(
        updatedVehicle,
        vehicleUfs[editFipeVehicleId] || defaultUf,
        { fipeOverride: valor, createIfMissing: false }
      );
      void syncNow();
      setEditFipeModalVisible(false);
      setEditFipeVehicleId(null);
      setEditFipeValue('');
      showAlertMessage('Salvo', valor ? `FIPE ajustada para ${formatCurrency(valor)}` : 'FIPE voltou para estimativa automática');
    } catch (error) {
      console.error('Erro ao salvar FIPE:', error);
      showAlertMessage('Erro', 'Não foi possível salvar o valor.');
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

  const formatOdometer = (value: number) => {
    return new Intl.NumberFormat('pt-BR').format(value || 0) + ' km';
  };

  const formatCurrency = (value: number): string => {
    return (value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  const formatCurrencyCompact = (value: number): string => {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
        presetAmount: String(taxes.licenciamentoEstimado),
        presetDueDate: dueDate,
      },
    });
  };

  const renderVehicleCard = (vehicle: Vehicle) => {
    const tco = findVehicleTco(vehicle.brand, vehicle.model, vehicle.fuelType) || 0;
    const uberLabel = getUberEligibilityLabel(
      findVehicleModel(vehicle.brand, vehicle.model),
      vehicle.year
    );

    const vehicleUfResolved = vehicleUfs[vehicle.id] || defaultUf;
    const fipeInfo = getFipeDisplayInfo(vehicle);
    const fipeOverride = fipeInfo.value;
    const taxInfo = calcularImpostosVeiculo({
      plate: vehicle.plate,
      model: vehicle.model,
      brand: vehicle.brand,
      year: vehicle.year,
      fuelType: vehicle.fuelType,
      fipeOverride: fipeOverride ?? undefined,
      uf: vehicleUfResolved,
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
              <Ionicons name="flash" size={16} color="#60A5FA" />
              <Text className="text-sm text-textSecondary">{vehicle.fuelType || 'Não informado'}</Text>
            </View>
            <View className="flex-row items-center gap-1">
              <Ionicons name="speedometer" size={16} color="#60A5FA" />
              <Text className="text-sm text-textSecondary">{formatOdometer(vehicle.currentOdometer)}</Text>
            </View>
            {(vehicle.brand || vehicle.model) && (
              <View className="flex-row items-center gap-1">
                <Ionicons name="car-outline" size={16} color="#60A5FA" />
                <Text className="text-sm text-textSecondary">
                  {vehicle.brand || ''} {vehicle.model || ''}
                </Text>
              </View>
            )}
          </View>
          <View className="mt-2 flex-row items-center gap-2 flex-wrap">
            <Ionicons name="cash-outline" size={16} color="#34D399" />
            <Text className="text-sm font-medium text-textSecondary">
              TCO base: {formatCurrency(tco)} / km
            </Text>
            <View className="w-px-1 h-4 bg-border mx-1" />
            <Ionicons name="car-sport-outline" size={16} color="#60A5FA" />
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
                {taxInfo.isentoIpva
                  ? `IPVA Est. (${taxInfo.uf}):`
                  : `IPVA Est. ${taxInfo.uf} (${taxInfo.aliquotaPercentual}%):`}
              </Text>
              <Text className="font-medium text-text">
                {taxInfo.isentoIpva
                  ? taxInfo.motivoIsencao === 'combustivel'
                    ? 'Isento (Combustível)'
                    : `Isento (+${taxInfo.anosIsencaoIpva} anos)`
                  : `R$ ${formatCurrencyCompact(taxInfo.ipvaEstimado)} (3x R$ ${formatCurrencyCompact(taxInfo.ipvaParcela3x)})`}
              </Text>
            </View>
            <View className="flex-row justify-between items-center text-sm mt-1">
              <Text className="text-textSecondary">Licenciamento Est. ({taxInfo.uf}):</Text>
              <Text className="font-medium text-text">
                R$ {formatCurrencyCompact(taxInfo.licenciamentoEstimado)}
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
          <Text className="text-xs text-red-400 mt-2 text-center">Toque novamente para confirmar exclusão</Text>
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
              onPress={() => {
                setBrand(item.brand);
                setModel(item.model.name);
                setShowSearchResults(false);
                setSearchQuery('');
              }}
              className="px-4 py-3 border-b border-slate-200 last:border-b-0"
            >
              <Text className="font-medium text-slate-900">{item.brand} {item.model.name}</Text>
              <Text className="text-sm text-slate-700">
                {item.model.category} • {item.model.uberTier}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>
    );
  };

  const renderCrlvImportBlock = () => (
    <View className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 mb-4">
      <View className="flex-row items-center gap-1.5 mb-2">
        <Ionicons name="document-text-outline" size={18} color="#60A5FA" />
        <Text className="text-sm font-medium text-blue-400">
          Importar CRLV Digital
        </Text>
      </View>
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
            <Text className={importLoading ? 'text-slate-600' : 'text-primary font-medium'}>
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
              className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
              multiline
              numberOfLines={4}
              maxLength={5000}
              placeholderTextColor="#475569"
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
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
          autoCapitalize="words"
          maxLength={50}
          placeholderTextColor="#475569"
          style={{ color: '#0F172A' }}
        />

        <TextInput
          value={plate}
          onChangeText={setPlate}
          placeholder="Ex: ABC1D23"
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
          autoCapitalize="characters"
          maxLength={8}
          placeholderTextColor="#475569"
          style={{ color: '#0F172A' }}
        />

        <TextInput
          value={currentOdometer}
          onChangeText={setCurrentOdometer}
          placeholder="Km atual (ex: 45000)"
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
          keyboardType="numeric"
          maxLength={10}
          placeholderTextColor="#475569"
          style={{ color: '#0F172A' }}
        />

        <TextInput
          value={searchQuery}
          onChangeText={(text) => {
            setSearchQuery(text);
            setShowSearchResults(text.length > 0);
          }}
          placeholder="Buscar carro (ex: Sandero 1.6, Onix, Civic)..."
          className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
          autoCapitalize="words"
          maxLength={50}
          placeholderTextColor="#475569"
          style={{ color: '#0F172A' }}
        />
        {renderSearchResults()}

        <View className="space-y-2">
          <Text className="text-sm text-textSecondary mb-2">Marca</Text>
          <TextInput
            value={brand}
            onChangeText={setBrand}
            placeholder="Ex: Renault, Volkswagen, Chevrolet"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
            autoCapitalize="words"
            maxLength={30}
            placeholderTextColor="#475569"
            style={{ color: '#0F172A' }}
          />
        </View>

        <View className="space-y-2">
          <Text className="text-sm text-textSecondary mb-2">Modelo</Text>
          <TextInput
            value={model}
            onChangeText={setModel}
            placeholder="Ex: Sandero Stepway, Onix 1.0, HB20"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
            autoCapitalize="words"
            maxLength={30}
            placeholderTextColor="#475569"
            style={{ color: '#0F172A' }}
          />
        </View>

        <View className="space-y-2">
          <Text className="text-sm text-textSecondary mb-2">Ano do Veículo</Text>
          <TextInput
            value={vehicleYear}
            onChangeText={(text) => setVehicleYear(text.replace(/\D/g, '').slice(0, 4))}
            placeholder="Ex: 2022"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
            keyboardType="numeric"
            maxLength={4}
            placeholderTextColor="#475569"
            style={{ color: '#0F172A' }}
          />
        </View>

        <View className="space-y-2">
          <Text className="text-sm text-textSecondary">Estado (UF — cálculo de IPVA)</Text>
          <TouchableOpacity
            onPress={() => setShowUfPicker((prev) => !prev)}
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 flex-row items-center justify-between"
          >
            <Text className="text-base text-slate-900 font-medium">UF: {vehicleUf}</Text>
            <Ionicons name={showUfPicker ? 'chevron-up' : 'chevron-down'} size={18} color="#64748B" />
          </TouchableOpacity>
          {showUfPicker && (
            <View className="flex-row flex-wrap gap-1.5 pt-1">
              {BRAZILIAN_UFS.map((uf) => {
                const isSelected = vehicleUf === uf;
                return (
                  <TouchableOpacity
                    key={uf}
                    onPress={() => {
                      setVehicleUf(uf);
                      setShowUfPicker(false);
                    }}
                    className={`px-3 py-1.5 rounded-lg border ${
                      isSelected ? 'bg-primary border-primary' : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text className={isSelected ? 'text-white font-semibold text-xs' : 'text-slate-800 text-xs'}>
                      {uf}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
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

        {crlvImportedNotice && (
          <View className="bg-amber-50 border border-amber-200 rounded-lg p-3 mt-1">
            {fipePreviewLoading ? (
              <View className="flex-row items-center gap-2">
                <ActivityIndicator size="small" color="#B45309" />
                <Text className="text-xs text-amber-800 flex-1">
                  Consultando versão na Tabela FIPE (BrasilAPI)...
                </Text>
              </View>
            ) : importedFipePreview ? (
              <View className="flex-row items-start gap-2">
                <Ionicons name="information-circle-outline" size={16} color="#B45309" />
                <Text className="text-xs text-amber-900 flex-1">
                  FIPE estimada: {formatCurrency(importedFipePreview.result.valor)} ({importedFipePreview.result.modelo}). O CRLV abrevia nomes — confirme se esta é a versão exata ou ajuste depois.
                </Text>
              </View>
            ) : (
              <View className="flex-row items-start gap-2">
                <Ionicons name="information-circle-outline" size={16} color="#B45309" />
                <Text className="text-xs text-amber-900 flex-1">
                  Campos preenchidos pelo CRLV. Como o documento abrevia modelos, confira Marca, Modelo e Ano antes de salvar.
                </Text>
              </View>
            )}
          </View>
        )}

        {selectedVehicleInfo && (
          <View className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 mt-2">
            <View className="flex-row items-center gap-2 mb-1">
              <Ionicons name="cash-outline" size={18} color="#34D399" />
              <Text className="text-sm font-medium text-text">
                TCO base: {formatCurrency(selectedVehicleInfo.tco)} / km
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Ionicons name="car-sport-outline" size={18} color="#60A5FA" />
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
            <Text className="text-white font-medium text-base">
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
            <Text className="text-lg font-bold text-slate-900">Ajustar FIPE</Text>
            <TouchableOpacity onPress={() => { setEditFipeModalVisible(false); setEditFipeVehicleId(null); setEditFipeValue(''); }}>
              <Ionicons name="close" size={24} color="#64748B" />
            </TouchableOpacity>
          </View>
          
          <Text className="text-sm text-slate-700 mb-3">
            Digite o valor exato da FIPE (ou deixe vazio para voltar à estimativa automática)
          </Text>
          
          <TextInput
            value={editFipeValue}
            onChangeText={(text) => setEditFipeValue(text.replace(/[^0-9.,]/g, '').replace(',', '.'))}
            placeholder="Ex: 85000 ou 85.000,00"
            className="bg-white border border-slate-300 rounded-lg px-4 py-3 text-base text-slate-900 placeholder:text-slate-600"
            keyboardType="decimal-pad"
            maxLength={15}
            placeholderTextColor="#475569"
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
    getDefaultUserUf().then((uf) => {
      setDefaultUf(uf);
      setVehicleUf((prev) => (prev === DEFAULT_UF ? uf : prev));
    });
  }, []);

  useEffect(() => {
    if (vehicles.length === 0) {
      setVehicleUfs({});
      return;
    }
    getSavedVehicleUfs(vehicles.map((v) => v.id)).then(setVehicleUfs);
  }, [vehicles]);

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
                className={`mt-4 flex-row items-center justify-center gap-2 bg-blue-500/10 p-3 rounded-lg border border-blue-500/50 ${!planReady ? 'opacity-50' : ''}`}
              >
                <Ionicons name="add-circle-outline" size={20} color="#60A5FA" />
                <Text className="text-blue-400 font-medium text-base">Adicionar primeiro veículo</Text>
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
