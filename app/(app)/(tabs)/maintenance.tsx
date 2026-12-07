import { View, Text, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform, Alert, Modal } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDatabase } from '@nozbe/watermelondb/react';
import { Q } from '@nozbe/watermelondb';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSync } from '@/contexts/SyncContext';
import Vehicle from '@/database/models/Vehicle';
import MaintenanceRecord from '@/database/models/MaintenanceRecord';
import { scheduleDocumentReminder } from '@/src/utils/notifications';
import { formatDateDigitsInput, parseBrDateToTimestamp, formatTimestampToBrDate } from '@/src/utils/dateMask';
import {
  calcularImpostosVeiculo,
  getSavedVehicleUf,
  getDefaultUserUf,
  extractUfFromTaxText,
} from '@/src/utils/vehicleTaxes';

const SERVICE_TYPES = [
  'Óleo',
  'Pneu',
  'Freio',
  'Revisão',
  'CRLV / Licenciamento',
  'IPVA',
  'Seguro',
  'Vistoria GNV',
  'Outro',
  'CNH'
] as const;
type ServiceType = typeof SERVICE_TYPES[number];

const DOCUMENT_CATEGORIES: ServiceType[] = [
  'CRLV / Licenciamento',
  'IPVA',
  'Seguro',
  'Vistoria GNV',
  'CNH'
];

const INSTALLMENT_TYPES: ServiceType[] = ['IPVA', 'Seguro'];

const CNH_CATEGORIES = ['A', 'B', 'AB', 'C', 'D', 'E'] as const;
type CnhCategory = typeof CNH_CATEGORIES[number];

function parseCnhNote(note: string): { category: CnhCategory | null; hasEar: boolean } {
  const hasEar = /\bEAR\b|atividade\s+remunerada/i.test(note);
  const match = note.match(/(?:^|\s|categoria\s+)(AB|[ABCDE])(?:\s|$|-|,)/i);
  const category = match ? (match[1].toUpperCase() as CnhCategory) : null;
  return { category, hasEar };
}

function buildCnhNote(category: CnhCategory | null, hasEar: boolean): string {
  return [category, hasEar ? 'EAR' : ''].filter(Boolean).join(' ');
}

function isDocumentCategory(type: ServiceType): boolean {
  return DOCUMENT_CATEGORIES.includes(type);
}

function isInstallmentType(type: ServiceType): boolean {
  return INSTALLMENT_TYPES.includes(type);
}

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(date: number | Date): string {
  return new Date(date).toLocaleDateString('pt-BR');
}

function formatNumber(value: number): string {
  return value.toLocaleString('pt-BR');
}

function getServiceTypeColor(type: ServiceType): string {
  switch (type) {
    case 'Óleo':
      return 'bg-yellow-500';
    case 'Pneu':
      return 'bg-gray-500';
    case 'Freio':
      return 'bg-red-500';
    case 'Revisão':
      return 'bg-blue-500';
    case 'CRLV / Licenciamento':
      return 'bg-green-500';
    case 'IPVA':
      return 'bg-purple-500';
    case 'Seguro':
      return 'bg-indigo-500';
    case 'Vistoria GNV':
      return 'bg-orange-500';
    case 'CNH':
      return 'bg-teal-500';
    default:
      return 'bg-green-500';
  }
}

function parseParamValue(value: string | string[] | undefined): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

function parseInstallmentCount(value: string): number {
  if (!value || !value.trim()) return 1;
  const cleaned = value.replace(/[^\d]/g, '');
  const parsed = parseInt(cleaned, 10);
  if (isNaN(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 12);
}

function addMonths(date: Date, months: number): Date {
  const base = (date instanceof Date && date.getTime() > 0) ? date : new Date();
  const result = new Date(base);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() !== day) {
    result.setDate(0);
  }
  return result;
}

function getInstallmentNote(type: ServiceType): string {
  if (type === 'Seguro') {
    return 'Atraso no seguro pode suspender a cobertura em caso de acidente. Todas as parcelas serão agendadas no alerta.';
  }
  if (type === 'IPVA') {
    return 'IPVA parcelado (ex: 3x). Todas as cotas serão agendadas no alerta para evitar multa e Dívida Ativa.';
  }
  return '';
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

function isDateTodayOrPast(dateValue: unknown): boolean {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return toTimestamp(dateValue) <= today.getTime();
}

function getEndOfTodayTimestamp(): number {
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return today.getTime();
}

function isInstallmentRecord(record: MaintenanceRecord): boolean {
  const desc = record.description || '';
  return desc.includes('Parcela ') || desc.includes('Cota ');
}

interface SplitInstallmentInfo {
  kind: 'Cota' | 'Parcela';
  index: number;
  total: number;
  baseDescription: string;
  groupKey: string;
}

function parseSplitInstallmentInfo(record: MaintenanceRecord): SplitInstallmentInfo | null {
  const desc = (record.description || '').trim();
  const match = desc.match(/^(Cota|Parcela)\s+(\d+)\/(\d+)(?:\s*-\s*(.*))?$/i);
  if (!match) return null;
  const kind = match[1].toLowerCase() === 'cota' ? 'Cota' : 'Parcela';
  const index = parseInt(match[2], 10);
  const total = parseInt(match[3], 10);
  if (isNaN(index) || isNaN(total) || total < 2) return null;
  const baseDescription = (match[4] || '').trim();
  const groupKey = `${record.vehicleId}::${record.serviceType}::${total}::${baseDescription.toLowerCase()}`;
  return { kind, index, total, baseDescription, groupKey };
}

type HistoryDisplayItem =
  | { type: 'single'; key: string; record: MaintenanceRecord }
  | {
      type: 'group';
      key: string;
      serviceType: string;
      kindLabel: 'cotas' | 'parcelas';
      baseDescription: string;
      workshopName: string;
      items: Array<{ record: MaintenanceRecord; info: SplitInstallmentInfo }>;
      paidCount: number;
      totalCount: number;
      totalAmount: number;
      remainingAmount: number;
      nextPendingDueDate: Date | null;
    };

function isSplitInstallmentRecord(record: MaintenanceRecord): boolean {
  const desc = (record.description || '').trim();
  return /^(?:Cota|Parcela)\s+\d+\/\d+/i.test(desc);
}

function isRecordPaid(record: MaintenanceRecord): boolean {
  return (record.notes || '').includes('[PAGO]');
}

function findInstallmentGroup(records: MaintenanceRecord[], targetRecord: MaintenanceRecord): MaintenanceRecord[] {
  const splitInfo = parseSplitInstallmentInfo(targetRecord);
  if (splitInfo) {
    return records.filter((r) => parseSplitInstallmentInfo(r)?.groupKey === splitInfo.groupKey);
  }

  if (!isInstallmentRecord(targetRecord)) return [targetRecord];

  const baseDesc = targetRecord.description ? targetRecord.description.split(' - ').slice(1).join(' - ') : '';
  const serviceType = targetRecord.serviceType;
  const cost = targetRecord.cost;
  const vehicleId = targetRecord.vehicleId;

  return records.filter(r =>
    r.vehicleId === vehicleId &&
    r.serviceType === serviceType &&
    Math.abs((r.cost || 0) - (cost || 0)) <= 0.02 &&
    (r.description?.includes('Parcela ') || r.description?.includes('Cota ')) &&
    (!baseDesc || r.description?.includes(baseDesc))
  );
}

export default function Maintenance() {
  const router = useRouter();
  const database = useDatabase();
  const { user } = useAuth();
  const { isOnline, isSyncing, syncNow } = useSync();
  const localSearchParams = useLocalSearchParams();

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
  const [editingRecord, setEditingRecord] = useState<MaintenanceRecord | null>(null);
  const [showFutureInstallments, setShowFutureInstallments] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [cascadeDueDate, setCascadeDueDate] = useState(true);
  const [recordToDelete, setRecordToDelete] = useState<MaintenanceRecord | null>(null);
  const [formData, setFormData] = useState({
    serviceType: 'Óleo' as ServiceType,
    description: '',
    odometer: '',
    totalAmount: '',
    nextDueOdometer: '',
    workshopName: '',
    dueDate: '',
    installment: '',
    insuranceNote: '',
  });

  const scrollRef = useRef<ScrollView>(null);
  const presetAppliedRef = useRef<string>('');
  const backfilledAutoDocIdsRef = useRef<Set<string>>(new Set());

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId]
  );

  const endOfToday = getEndOfTodayTimestamp();
  const filteredRecords = useMemo(() => {
    const mapped = maintenanceRecords.map((record) => ({
      id: record.id,
      rawDate: record.date,
      normalizedMs: toTimestamp(record.date),
      isFuture: toTimestamp(record.date) > endOfToday,
    }));
    console.log('[MaintenanceFilter]', {
      endOfToday,
      showFutureInstallments,
      records: mapped,
    });
    if (showFutureInstallments) return maintenanceRecords;
    return maintenanceRecords.filter((record) => toTimestamp(record.date) <= endOfToday);
  }, [maintenanceRecords, showFutureInstallments, endOfToday]);

  const futureRecordsCount = useMemo(
    () => maintenanceRecords.filter((record) => toTimestamp(record.date) > endOfToday).length,
    [maintenanceRecords, endOfToday]
  );

  const historyDisplayItems = useMemo<HistoryDisplayItem[]>(() => {
    const allGroupsMap = new Map<string, Array<{ record: MaintenanceRecord; info: SplitInstallmentInfo }>>();
    for (const record of maintenanceRecords) {
      const info = parseSplitInstallmentInfo(record);
      if (!info) continue;
      const list = allGroupsMap.get(info.groupKey);
      if (list) {
        list.push({ record, info });
      } else {
        allGroupsMap.set(info.groupKey, [{ record, info }]);
      }
    }
    for (const list of allGroupsMap.values()) {
      list.sort((a, b) => a.info.index - b.info.index);
    }

    const items: HistoryDisplayItem[] = [];
    const seenGroups = new Set<string>();

    for (const record of filteredRecords) {
      const info = parseSplitInstallmentInfo(record);
      if (!info) {
        items.push({ type: 'single', key: record.id, record });
        continue;
      }

      if (seenGroups.has(info.groupKey)) continue;
      seenGroups.add(info.groupKey);

      const groupItems = allGroupsMap.get(info.groupKey) || [{ record, info }];
      if (groupItems.length <= 1) {
        items.push({ type: 'single', key: record.id, record });
        continue;
      }

      const paidCount = groupItems.filter(({ record: r }) => isRecordPaid(r)).length;
      const totalCount = groupItems.length;
      const totalAmount = groupItems.reduce((sum, { record: r }) => sum + (r.cost || 0), 0);
      const remainingAmount = groupItems.reduce(
        (sum, { record: r }) => sum + (isRecordPaid(r) ? 0 : (r.cost || 0)),
        0
      );

      const pendingItems = groupItems.filter(({ record: r }) => !isRecordPaid(r));
      let nextPendingDueDate: Date | null = null;
      if (pendingItems.length > 0) {
        const sortedPending = [...pendingItems].sort((a, b) => {
          const aTs =
            toTimestamp(a.record.nextDueDate) > 0
              ? toTimestamp(a.record.nextDueDate)
              : toTimestamp(a.record.date);
          const bTs =
            toTimestamp(b.record.nextDueDate) > 0
              ? toTimestamp(b.record.nextDueDate)
              : toTimestamp(b.record.date);
          return aTs - bTs;
        });
        const firstPending = sortedPending[0].record;
        const dueTs =
          toTimestamp(firstPending.nextDueDate) > 0
            ? toTimestamp(firstPending.nextDueDate)
            : toTimestamp(firstPending.date);
        if (dueTs > 0) {
          nextPendingDueDate = new Date(dueTs);
        }
      }

      const workshopName =
        groupItems.find(({ record: r }) => Boolean(r.workshopName?.trim()))?.record.workshopName?.trim() || '';

      items.push({
        type: 'group',
        key: info.groupKey,
        serviceType: record.serviceType || 'Manutenção',
        kindLabel: info.kind === 'Cota' ? 'cotas' : 'parcelas',
        baseDescription: info.baseDescription || record.serviceType || 'Parcelamento',
        workshopName,
        items: groupItems,
        paidCount,
        totalCount,
        totalAmount,
        remainingAmount,
        nextPendingDueDate,
      });
    }

    return items;
  }, [maintenanceRecords, filteredRecords]);

  const installmentGroup = useMemo(() => {
    if (!recordToDelete) return [];
    return findInstallmentGroup(maintenanceRecords, recordToDelete);
  }, [recordToDelete, maintenanceRecords]);

  const subsequentUnpaidInstallments = useMemo(() => {
    if (!editingRecord) return [];
    const currentInfo = parseSplitInstallmentInfo(editingRecord);
    if (!currentInfo) return [];

    const matches: Array<{ record: MaintenanceRecord; info: SplitInstallmentInfo }> = [];
    for (const r of maintenanceRecords) {
      if (r.id === editingRecord.id) continue;
      if (isRecordPaid(r)) continue;
      const info = parseSplitInstallmentInfo(r);
      if (!info || info.groupKey !== currentInfo.groupKey) continue;
      if (info.index > currentInfo.index) {
        matches.push({ record: r, info });
      }
    }
    return matches.sort((a, b) => a.info.index - b.info.index);
  }, [editingRecord, maintenanceRecords]);

  useEffect(() => {
    if (!user) return;

    const vehiclesCollection = database.collections.get<Vehicle>('vehicles');
    const subscription = vehiclesCollection
      .query(Q.where('user_id', user.id), Q.where('deleted_at', null))
      .observe()
      .subscribe((v: Vehicle[]) => {
        setVehicles(v);
        if (v.length > 0 && !selectedVehicleId) {
          setSelectedVehicleId(v[0].id);
        }
      });

    return () => subscription.unsubscribe();
  }, [user?.id, selectedVehicleId]);

  // Ensure selectedVehicleId stays valid after vehicle deletion or sync
  useEffect(() => {
    if (vehicles.length === 0) {
      setSelectedVehicleId(null);
    } else if (!selectedVehicleId || !vehicles.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  useEffect(() => {
    if (!selectedVehicleId) {
      setMaintenanceRecords([]);
      return;
    }

    const maintenanceCollection = database.collections.get<MaintenanceRecord>('maintenance_records');
    const subscription = maintenanceCollection
      .query(
        Q.where('vehicle_id', selectedVehicleId),
        Q.where('deleted_at', null),
        Q.sortBy('date', Q.desc)
      )
      .observeWithColumns([
        'date',
        'odometer',
        'cost',
        'next_due_odometer',
        'next_due_date',
        'service_type',
        'description',
        'workshop_name',
        'notes',
      ])
      .subscribe((records: MaintenanceRecord[]) => {
        setMaintenanceRecords(records);
      });

    return () => subscription.unsubscribe();
  }, [selectedVehicleId]);

  useEffect(() => {
    if (!selectedVehicle || maintenanceRecords.length === 0) return;

    const endOfTodayMs = getEndOfTodayTimestamp();
    const candidates = maintenanceRecords.filter((r) => {
      if (backfilledAutoDocIdsRef.current.has(r.id)) return false;
      if (isRecordPaid(r)) return false;
      if ((r.cost || 0) !== 0) return false;
      if (r.serviceType !== 'IPVA' && r.serviceType !== 'CRLV / Licenciamento') return false;
      const isAutoDoc = (r.notes || '').includes('[AUTO-DOC]');
      const isLegacyAutoSchedule =
        toTimestamp(r.date) > endOfTodayMs &&
        ((r.description || '').startsWith('IPVA ') ||
          (r.description || '').startsWith('Licenciamento anual'));
      return isAutoDoc || isLegacyAutoSchedule;
    });

    if (candidates.length === 0) return;

    candidates.forEach((r) => backfilledAutoDocIdsRef.current.add(r.id));

    let cancelled = false;
    const backfillZeroCosts = async () => {
      try {
        const [savedUf, defaultUf] = await Promise.all([
          getSavedVehicleUf(selectedVehicle.id),
          getDefaultUserUf(),
        ]);

        const updates: Array<{ record: MaintenanceRecord; cost: number; addAutoTag: boolean }> = [];
        for (const record of candidates) {
          const uf =
            savedUf ||
            extractUfFromTaxText(record.description) ||
            extractUfFromTaxText(record.notes) ||
            defaultUf;

          const taxInfo = calcularImpostosVeiculo({
            plate: selectedVehicle.plate,
            model: selectedVehicle.model,
            brand: selectedVehicle.brand,
            year: selectedVehicle.year,
            fuelType: selectedVehicle.fuelType,
            uf,
            fipeOverride: selectedVehicle.fipeValue ?? undefined,
          });

          const estimatedCost =
            record.serviceType === 'IPVA'
              ? taxInfo.isentoIpva
                ? 0
                : taxInfo.ipvaEstimado
              : taxInfo.licenciamentoEstimado;

          if (estimatedCost > 0) {
            updates.push({
              record,
              cost: estimatedCost,
              addAutoTag: !(record.notes || '').includes('[AUTO-DOC]'),
            });
          }
        }

        if (cancelled || updates.length === 0) return;

        await database.write(async () => {
          for (const item of updates) {
            await item.record.update((r) => {
              r.cost = item.cost;
              if (item.addAutoTag) {
                r.notes = r.notes ? `[AUTO-DOC] ${r.notes}` : '[AUTO-DOC]';
              }
            });
          }
        });
        void syncNow();
      } catch (error) {
        console.warn('Erro ao preencher valores estimados de IPVA/CRLV:', error);
      }
    };

    void backfillZeroCosts();
    return () => {
      cancelled = true;
    };
  }, [selectedVehicle, maintenanceRecords, database, syncNow]);

  useEffect(() => {
    if (editingRecord) {
      const isDoc = isDocumentCategory(editingRecord.serviceType as ServiceType);
      let installmentStr = '';
      let insuranceNoteStr = '';
      let mechDescriptionStr = '';

      if (isDoc && editingRecord.description) {
        const parts = editingRecord.description.split(' - ');
        if (parts.length >= 2 && (parts[0].startsWith('Parcela ') || parts[0].startsWith('Cota '))) {
          installmentStr = parts[0].replace('Parcela ', '').replace('Cota ', '');
          insuranceNoteStr = parts.slice(1).join(' - ');
        } else {
          insuranceNoteStr = editingRecord.description;
        }
      } else if (!isDoc) {
        const splitInfo = parseSplitInstallmentInfo(editingRecord);
        if (splitInfo) {
          installmentStr = `${splitInfo.index}/${splitInfo.total}`;
          mechDescriptionStr = splitInfo.baseDescription;
        } else {
          mechDescriptionStr = editingRecord.description || '';
        }
      }

      const initialDueDate =
        isDoc
          ? toTimestamp(editingRecord.nextDueDate) > 0
            ? formatTimestampToBrDate(editingRecord.nextDueDate)
            : ''
          : isSplitInstallmentRecord(editingRecord)
            ? toTimestamp(editingRecord.nextDueDate) > 0
              ? formatTimestampToBrDate(editingRecord.nextDueDate)
              : toTimestamp(editingRecord.date) > 0
                ? formatTimestampToBrDate(editingRecord.date)
                : ''
            : '';

      setFormData({
        serviceType: editingRecord.serviceType as ServiceType,
        description: isDoc ? '' : mechDescriptionStr,
        odometer: isDoc ? '' : String(editingRecord.odometer || 0),
        totalAmount:
          editingRecord.serviceType === 'CNH' && (editingRecord.cost || 0) === 0
            ? ''
            : (editingRecord.cost || 0).toFixed(2).replace('.', ','),
        nextDueOdometer: isDoc ? '' : (editingRecord.nextDueOdometer > 0 ? String(editingRecord.nextDueOdometer) : ''),
        workshopName: isDoc ? '' : (editingRecord.workshopName || ''),
        dueDate: initialDueDate,
        installment: installmentStr,
        insuranceNote: insuranceNoteStr,
      });
      setCascadeDueDate(true);
      setShowForm(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [editingRecord]);

  useEffect(() => {
    const vehicleId = parseParamValue(localSearchParams.vehicleId);
    const presetType = parseParamValue(localSearchParams.presetType) as ServiceType | undefined;
    const presetAmount = parseParamValue(localSearchParams.presetAmount);
    const presetDueDate = parseParamValue(localSearchParams.presetDueDate);

    const presetKey = `${vehicleId || ''}-${presetType || ''}-${presetAmount || ''}-${presetDueDate || ''}`;

    if (!presetType && !presetDueDate) return;
    if (presetAppliedRef.current === presetKey) return;

    const targetVehicle = vehicleId ? vehicles.find((v) => v.id === vehicleId) : vehicles[0];
    if (!targetVehicle) return;

    const isDocType = presetType && isDocumentCategory(presetType);

    if (vehicleId && selectedVehicleId !== vehicleId) {
      setSelectedVehicleId(vehicleId);
    }

    if (!showForm) {
      setShowForm(true);
    }

    setFormData((prev) => {
      const updates: typeof prev = { ...prev };

      if (presetType && SERVICE_TYPES.includes(presetType)) {
        updates.serviceType = presetType;
      }

      if (presetAmount) {
        const amount = parseFloat(presetAmount.replace(',', '.'));
        if (!isNaN(amount) && amount > 0) {
          updates.totalAmount = amount.toFixed(2).replace('.', ',');
        }
      }

      if (presetDueDate) {
        updates.dueDate = formatDateDigitsInput(presetDueDate);
      }

      if (isDocType) {
        updates.description = '';
        updates.odometer = '';
        updates.nextDueOdometer = '';
        updates.workshopName = '';
        updates.installment = '';
        updates.insuranceNote = '';
      }

      return updates;
    });

    presetAppliedRef.current = presetKey;

    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }, 100);
  }, [localSearchParams.presetType, localSearchParams.presetDueDate, localSearchParams.vehicleId, localSearchParams.presetAmount, vehicles, selectedVehicleId, showForm]);

  const isDocCategory = selectedVehicle ? isDocumentCategory(formData.serviceType) : false;
  const isInstallmentCategory = selectedVehicle ? isInstallmentType(formData.serviceType) : false;
  const canSplitInstallments = selectedVehicle ? (!isDocCategory || isInstallmentCategory) : false;
  const isCnhCategory = selectedVehicle ? formData.serviceType === 'CNH' : false;
  const parsedCnh = isCnhCategory ? parseCnhNote(formData.insuranceNote) : { category: null, hasEar: false };
  const isEditingIndividualInstallment = Boolean(editingRecord && isSplitInstallmentRecord(editingRecord));

  if (!user) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-textSecondary">Carregando...</Text>
      </View>
    );
  }

  if (vehicles.length === 0) {
    return (
      <View className="flex-1 bg-background p-4">
        <View className="bg-surface rounded-xl p-6 border border-border">
          <Ionicons name="car-outline" size={48} color="#60A5FA" className="mb-4" />
          <Text className="text-xl font-bold text-text text-center mb-2">Nenhum veículo cadastrado</Text>
          <Text className="text-textSecondary text-center mb-6">
            Cadastre um veículo na aba <Text className="font-bold text-blue-400">Garagem</Text> para começar a registrar manutenções.
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/(app)/(tabs)/vehicles')}
            className="bg-primary p-3 rounded-lg shadow-lg"
          >
            <Text className="text-white font-medium text-base text-center">Ir para Garagem</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const handleVehicleSelect = (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    setShowForm(true);
  };

  const handleInputChange = (field: string, value: string) => {
    if (field === 'dueDate') {
      setFormData((prev) => ({ ...prev, [field]: formatDateDigitsInput(value) }));
    } else {
      setFormData((prev) => ({ ...prev, [field]: value }));
    }
  };

  const parseCurrency = (value: string): number => {
    const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.');
    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? 0 : parsed;
  };

  const parseNumber = (value: string): number => {
    const cleaned = value.replace(/[^\d]/g, '');
    const parsed = parseInt(cleaned, 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  const clearForm = () => {
    setFormData({
      serviceType: 'Óleo',
      description: '',
      odometer: '',
      totalAmount: '',
      nextDueOdometer: '',
      workshopName: '',
      dueDate: '',
      installment: '',
      insuranceNote: '',
    });
    setShowForm(false);
    setEditingRecord(null);
    setCascadeDueDate(true);
    presetAppliedRef.current = '';
  };

  const validateForm = (): boolean => {
    const isDoc = isDocumentCategory(formData.serviceType);

    if (isDoc) {
      if (!formData.dueDate) {
        Alert.alert('Atenção', 'Data de vencimento é obrigatória para documentos/taxas');
        return false;
      }
      const dueDateTs = parseBrDateToTimestamp(formData.dueDate);
      if (dueDateTs === 0) {
        Alert.alert('Atenção', 'Data de vencimento inválida. Use DD/MM/AAAA');
        return false;
      }
      const totalAmount = parseCurrency(formData.totalAmount);
      if (totalAmount < 0) {
        Alert.alert('Atenção', 'Valor total não pode ser negativo');
        return false;
      }
    } else {
      if (!formData.description.trim()) {
        Alert.alert('Atenção', 'Descrição é obrigatória');
        return false;
      }
      const odometer = parseNumber(formData.odometer);
      const allowZeroOdometer = Boolean(
        editingRecord && isSplitInstallmentRecord(editingRecord) && (editingRecord.odometer || 0) === 0
      );
      if (!allowZeroOdometer && odometer <= 0) {
        Alert.alert('Atenção', 'Quilometragem deve ser maior que zero');
        return false;
      }
      const totalAmount = parseCurrency(formData.totalAmount);
      if (totalAmount < 0) {
        Alert.alert('Atenção', 'Valor total não pode ser negativo');
        return false;
      }
      const mechInstallmentCount = !isEditingIndividualInstallment
        ? parseInstallmentCount(formData.installment)
        : 1;
      if (mechInstallmentCount > 1 || isEditingIndividualInstallment) {
        if (!formData.dueDate.trim()) {
          Alert.alert(
            'Atenção',
            isEditingIndividualInstallment
              ? 'Informe a data de vencimento da parcela (DD/MM/AAAA)'
              : 'Informe a data do 1º vencimento da fatura (DD/MM/AAAA)'
          );
          return false;
        }
        if (parseBrDateToTimestamp(formData.dueDate) === 0) {
          Alert.alert('Atenção', 'Data de vencimento inválida. Use DD/MM/AAAA');
          return false;
        }
      }
    }
    return true;
  };

  const previewInstallmentCount =
    canSplitInstallments && !isEditingIndividualInstallment
      ? parseInstallmentCount(formData.installment)
      : 1;
  const previewTotalAmount = parseCurrency(formData.totalAmount);
  const previewInstallmentValue =
    previewInstallmentCount > 1
      ? Math.round((previewTotalAmount / previewInstallmentCount) * 100) / 100
      : previewTotalAmount;

  const buildDescription = (installmentInfo?: string): string => {
    const isDoc = isDocumentCategory(formData.serviceType);
    if (!isDoc) {
      if (isEditingIndividualInstallment && formData.installment.trim()) {
        const base = formData.description.trim();
        return base ? `Parcela ${formData.installment.trim()} - ${base}` : `Parcela ${formData.installment.trim()}`;
      }
      return formData.description.trim();
    }

    let desc = '';
    if (installmentInfo) {
      desc += installmentInfo;
    } else if (formData.installment.trim()) {
      const prefix = formData.serviceType === 'IPVA' ? 'Cota' : 'Parcela';
      if (isInstallmentType(formData.serviceType) && !isEditingIndividualInstallment) {
        const count = parseInstallmentCount(formData.installment);
        if (count > 1) {
          desc += `${prefix} ${count}`;
        }
      } else {
        desc += `${prefix} ${formData.installment.trim()}`;
      }
    }
    if (formData.insuranceNote.trim()) {
      if (desc) desc += ' - ';
      desc += formData.insuranceNote.trim();
    }
    return desc || formData.serviceType;
  };

  const handleSubmit = async () => {
    if (!validateForm() || !selectedVehicle || !user) return;

    const isDoc = isDocumentCategory(formData.serviceType);
    const isInstallment = isInstallmentType(formData.serviceType);
    const canSplit = !isDoc || isInstallment;
    const odometer = isDoc ? 0 : parseNumber(formData.odometer);
    const totalAmount = parseCurrency(formData.totalAmount);
    const nextDueOdometer = isDoc ? 0 : (formData.nextDueOdometer ? parseNumber(formData.nextDueOdometer) : 0);
    const installmentCount =
      canSplit && !isEditingIndividualInstallment
        ? parseInstallmentCount(formData.installment)
        : 1;
    const installmentValue =
      installmentCount > 1
        ? Math.round((totalAmount / installmentCount) * 100) / 100
        : totalAmount;
    const dueDateTimestamp = formData.dueDate.trim() ? parseBrDateToTimestamp(formData.dueDate) : 0;

    try {
      await database.write(async () => {
        if (editingRecord && canSplit && !isEditingIndividualInstallment && installmentCount > 1) {
          const maintenanceCollection = database.collections.get<MaintenanceRecord>('maintenance_records');
          const baseDescription = isDoc ? formData.insuranceNote.trim() : formData.description.trim();
          const workshop = isDoc ? '' : formData.workshopName.trim();
          const endOfTodayMs = getEndOfTodayTimestamp();

          const baseDueDate =
            dueDateTimestamp > 0
              ? new Date(dueDateTimestamp)
              : isDoc && toTimestamp(editingRecord.nextDueDate) > 0
                ? new Date(toTimestamp(editingRecord.nextDueDate))
                : toTimestamp(editingRecord.date) > 0
                  ? new Date(toTimestamp(editingRecord.date))
                  : new Date();

          const firstDueDate = addMonths(baseDueDate, 0);
          const firstMainDate =
            dueDateTimestamp > 0
              ? firstDueDate
              : firstDueDate.getTime() > endOfTodayMs
                ? firstDueDate
                : toTimestamp(editingRecord.date) > 0
                  ? new Date(toTimestamp(editingRecord.date))
                  : firstDueDate;
          const firstLabel =
            formData.serviceType === 'IPVA'
              ? `Cota 1/${installmentCount}`
              : `Parcela 1/${installmentCount}`;
          const firstDescription = baseDescription ? `${firstLabel} - ${baseDescription}` : firstLabel;
          const firstNextDueDate = firstDueDate;

          await editingRecord.update((record: MaintenanceRecord) => {
            record.date = firstMainDate;
            record.serviceType = formData.serviceType;
            record.description = firstDescription;
            record.odometer = isDoc ? 0 : odometer;
            record.cost = installmentValue;
            record.workshopName = workshop;
            record.nextDueOdometer = isDoc ? 0 : nextDueOdometer;
            record.nextDueDate = firstNextDueDate;
            if ((editingRecord.notes || '').includes('[AUTO-DOC]')) {
              record.notes = (editingRecord.notes || '').replace(/\[AUTO-DOC\]\s*/g, '').trim();
            }
          });

          if (firstDueDate.getFullYear() >= 2000) {
            scheduleDocumentReminder({
              title: `Vencimento próximo: ${formData.serviceType}`,
              body: `${selectedVehicle.name} - ${firstDescription}`,
              dueDate: firstDueDate,
            });
          }

          for (let i = 2; i <= installmentCount; i++) {
            const installmentLabel =
              formData.serviceType === 'IPVA'
                ? `Cota ${i}/${installmentCount}`
                : `Parcela ${i}/${installmentCount}`;
            const description = baseDescription
              ? `${installmentLabel} - ${baseDescription}`
              : installmentLabel;
            const parcelDueDate = addMonths(baseDueDate, i - 1);

            await maintenanceCollection.create((record: MaintenanceRecord) => {
              record.userId = user.id;
              record.vehicleId = selectedVehicle.id;
              record.date = parcelDueDate;
              record.serviceType = formData.serviceType;
              record.description = description;
              record.odometer = 0;
              record.cost = installmentValue;
              record.workshopName = workshop;
              record.nextDueOdometer = 0;
              record.nextDueDate = parcelDueDate;
              record.notes = '';
            });

            if (parcelDueDate.getFullYear() >= 2000) {
              scheduleDocumentReminder({
                title: `Vencimento próximo: ${formData.serviceType}`,
                body: `${selectedVehicle.name} - ${description}`,
                dueDate: parcelDueDate,
              });
            }
          }
        } else if (editingRecord) {
          const description = buildDescription();
          await editingRecord.update((record: MaintenanceRecord) => {
            record.serviceType = formData.serviceType;
            record.description = description;
            record.odometer = odometer;
            record.cost = totalAmount;
            record.workshopName = isDoc ? '' : formData.workshopName.trim();
            record.nextDueOdometer = nextDueOdometer;
            if (isDoc && dueDateTimestamp > 0) {
              record.nextDueDate = new Date(dueDateTimestamp);
              if (
                !isRecordPaid(editingRecord) &&
                (isEditingIndividualInstallment || toTimestamp(editingRecord.date) > getEndOfTodayTimestamp())
              ) {
                record.date = new Date(dueDateTimestamp);
              }
            } else if (!isDoc && isEditingIndividualInstallment && dueDateTimestamp > 0) {
              record.nextDueDate = new Date(dueDateTimestamp);
              if (!isRecordPaid(editingRecord)) {
                record.date = new Date(dueDateTimestamp);
              }
            } else {
              record.nextDueDate =
                nextDueOdometer > 0 ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) : new Date(0);
            }
            if ((editingRecord.notes || '').includes('[AUTO-DOC]')) {
              record.notes = (editingRecord.notes || '').replace(/\[AUTO-DOC\]\s*/g, '').trim();
            }
          });

          // Agendar lembrete se for documento ou parcela com data de vencimento válida
          if (
            (isDoc || isEditingIndividualInstallment) &&
            editingRecord.nextDueDate &&
            toTimestamp(editingRecord.nextDueDate) > 0
          ) {
            const dueDate = new Date(toTimestamp(editingRecord.nextDueDate));
            if (dueDate.getFullYear() >= 2000) {
              scheduleDocumentReminder({
                title: `Vencimento próximo: ${editingRecord.serviceType}`,
                body: `${selectedVehicle.name} - ${editingRecord.description || editingRecord.serviceType}`,
                dueDate,
              });
            }
          }

          if (
            isEditingIndividualInstallment &&
            cascadeDueDate &&
            dueDateTimestamp > 0 &&
            subsequentUnpaidInstallments.length > 0
          ) {
            const currentInfo = parseSplitInstallmentInfo(editingRecord);
            if (currentInfo) {
              const baseNewDueDate = new Date(dueDateTimestamp);
              for (const item of subsequentUnpaidInstallments) {
                const monthOffset = item.info.index - currentInfo.index;
                const nextParcelDate = addMonths(baseNewDueDate, monthOffset);
                await item.record.update((r: MaintenanceRecord) => {
                  r.nextDueDate = nextParcelDate;
                  r.date = nextParcelDate;
                });
                if (nextParcelDate.getFullYear() >= 2000) {
                  scheduleDocumentReminder({
                    title: `Vencimento próximo: ${item.record.serviceType}`,
                    body: `${selectedVehicle.name} - ${item.record.description || item.record.serviceType}`,
                    dueDate: nextParcelDate,
                  });
                }
              }
            }
          }
        } else if (canSplit && installmentCount > 1) {
          const maintenanceCollection = database.collections.get<MaintenanceRecord>('maintenance_records');
          const baseDescription = isDoc ? formData.insuranceNote.trim() : formData.description.trim();
          const workshop = isDoc ? '' : formData.workshopName.trim();
          const launchDate = new Date();
          const endOfTodayMs = getEndOfTodayTimestamp();

          const baseDueDate = dueDateTimestamp > 0 ? new Date(dueDateTimestamp) : launchDate;

          for (let i = 1; i <= installmentCount; i++) {
            const installmentLabel = formData.serviceType === 'IPVA' ? `Cota ${i}/${installmentCount}` : `Parcela ${i}/${installmentCount}`;
            const description = baseDescription ? `${installmentLabel} - ${baseDescription}` : installmentLabel;
            const parcelDueDate = addMonths(baseDueDate, i - 1);

            const recordMainDate =
              dueDateTimestamp > 0
                ? parcelDueDate
                : i === 1 && baseDueDate.getTime() <= endOfTodayMs
                  ? launchDate
                  : parcelDueDate;
            const recordOdometer = !isDoc && i === 1 ? odometer : 0;
            const recordNextDueOdo = !isDoc && i === 1 ? nextDueOdometer : 0;
            const recordNextDueDate = parcelDueDate;

            await maintenanceCollection.create((record: MaintenanceRecord) => {
              record.userId = user.id;
              record.vehicleId = selectedVehicle.id;
              record.date = recordMainDate;
              record.serviceType = formData.serviceType;
              record.description = description;
              record.odometer = recordOdometer;
              record.cost = installmentValue;
              record.workshopName = workshop;
              record.nextDueOdometer = recordNextDueOdo;
              record.nextDueDate = recordNextDueDate;
              record.notes = '';
            });

            // Agendar lembrete para cada parcela/cota
            if (parcelDueDate.getFullYear() >= 2000) {
              scheduleDocumentReminder({
                title: `Vencimento próximo: ${formData.serviceType}`,
                body: `${selectedVehicle.name} - ${description}`,
                dueDate: parcelDueDate,
              });
            }
          }
        } else {
          const description = buildDescription();
          const maintenanceCollection = database.collections.get<MaintenanceRecord>('maintenance_records');
          const newRecord = await maintenanceCollection.create((record: MaintenanceRecord) => {
            record.userId = user.id;
            record.vehicleId = selectedVehicle.id;
            record.date = new Date();
            record.serviceType = formData.serviceType;
            record.description = description;
            record.odometer = odometer;
            record.cost = totalAmount;
            record.workshopName = isDoc ? '' : formData.workshopName.trim();
            record.nextDueOdometer = nextDueOdometer;
            record.nextDueDate = isDoc && dueDateTimestamp > 0 ? new Date(dueDateTimestamp) : (nextDueOdometer > 0 ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) : new Date(0));
            record.notes = '';
          });

          // Agendar lembrete se for documento com data de vencimento válida
          if (isDoc && newRecord.nextDueDate && toTimestamp(newRecord.nextDueDate) > 0) {
            const dueDate = new Date(toTimestamp(newRecord.nextDueDate));
            if (dueDate.getFullYear() >= 2000) {
              scheduleDocumentReminder({
                title: `Vencimento próximo: ${formData.serviceType}`,
                body: `${selectedVehicle.name} - ${description}`,
                dueDate,
              });
            }
          }
        }

        if (!isDoc && odometer > selectedVehicle.currentOdometer) {
          await selectedVehicle.update((v: Vehicle) => {
            v.currentOdometer = odometer;
          });
        }
      });

      if (installmentCount > 1 && dueDateTimestamp > getEndOfTodayTimestamp()) {
        setShowFutureInstallments(true);
      }
      clearForm();
      syncNow();
    } catch (error) {
      console.error('Erro ao salvar manutenção:', error);
      Alert.alert('Erro', 'Não foi possível salvar a manutenção');
    }
  };

  const handleEdit = (record: MaintenanceRecord) => {
    setEditingRecord(record);
  };

  const handleTogglePaid = async (record: MaintenanceRecord) => {
    const currentlyPaid = isRecordPaid(record);
    try {
      await database.write(async () => {
        await record.update((r: MaintenanceRecord) => {
          if (!currentlyPaid) {
            const cleaned = (record.notes || '')
              .replace(/\[AUTO-DOC\]\s*/g, '')
              .replace(/\[PAGO\]\s*/g, '')
              .trim();
            r.notes = cleaned ? `[PAGO] ${cleaned}` : '[PAGO]';
            r.date = new Date();
          } else {
            r.notes = (record.notes || '').replace(/\[PAGO\]\s*/g, '').trim();
            const dueTs = toTimestamp(record.nextDueDate);
            if (dueTs > 0 && new Date(dueTs).getFullYear() >= 2000) {
              r.date = new Date(dueTs);
            }
          }
        });
      });
      void syncNow();
    } catch (error) {
      console.error('Erro ao atualizar pagamento:', error);
      Alert.alert('Erro', 'Não foi possível atualizar o status do pagamento');
    }
  };

  const toggleGroupExpanded = (groupKey: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const renderRecordCard = (record: MaintenanceRecord, compact: boolean = false) => {
    const isDocRecord = isDocumentCategory(record.serviceType as ServiceType);
    const isCnhRecord = record.serviceType === 'CNH';
    const isSplitRecord = isSplitInstallmentRecord(record);
    const isPaid = isRecordPaid(record);
    const canTogglePaid = isDocRecord || isSplitRecord;
    const hasValidDueDate =
      (isDocRecord || isSplitRecord) &&
      Boolean(record.nextDueDate) &&
      toTimestamp(record.nextDueDate) > 0;

    return (
      <View
        key={record.id}
        className={
          compact
            ? 'bg-slate-50 rounded-lg p-2.5 border border-slate-200'
            : 'bg-white rounded-lg p-3 border border-slate-200'
        }
      >
        <View className="flex-row justify-between items-start mb-2">
          <View className="flex-row items-center gap-2 flex-wrap flex-1 pr-2">
            <View className={`w-2 h-2 rounded-full ${getServiceTypeColor(record.serviceType as ServiceType)}`} />
            <Text className="font-semibold text-slate-900">{record.serviceType || 'Manutenção'}</Text>
            {isPaid ? (
              <View className="px-1.5 py-0.5 bg-emerald-100 border border-emerald-200 rounded">
                <Text className="text-xs font-medium text-emerald-800">{isCnhRecord ? 'Renovada' : 'Quitada'}</Text>
              </View>
            ) : !isDateTodayOrPast(record.date) ? (
              <View className="px-1.5 py-0.5 bg-amber-100 border border-amber-200 rounded">
                <Text className="text-xs font-medium text-amber-800">Agendada</Text>
              </View>
            ) : null}
          </View>
          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => handleEdit(record)}
              className="bg-slate-200 px-3 py-1.5 rounded-lg border border-slate-300"
            >
              <Text className="text-slate-900 font-semibold text-sm">Editar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleDeletePress(record)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              className="p-1 rounded"
            >
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </TouchableOpacity>
          </View>
        </View>

        <Text className="text-slate-600 text-sm mb-1">{record.description || ''}</Text>

        {record.workshopName && (
          <View className="flex-row items-center gap-1 mb-1">
            <Ionicons name="storefront-outline" size={14} color="#1E3A8A" />
            <Text className="text-xs text-primary">{record.workshopName}</Text>
          </View>
        )}

        <View className="flex-row flex-wrap gap-4">
          <View className="flex-row items-center gap-1">
            <Ionicons name="calendar-outline" size={14} color="#475569" />
            <Text className="text-xs text-slate-700">
              {isPaid
                ? `Pago em ${formatDate(toTimestamp(record.date) || new Date())}`
                : formatDate(toTimestamp(record.date) || new Date())}
            </Text>
          </View>
          {record.odometer > 0 && (
            <View className="flex-row items-center gap-1">
              <Ionicons name="speedometer-outline" size={14} color="#475569" />
              <Text className="text-xs text-slate-700">{formatNumber(record.odometer)} km</Text>
            </View>
          )}
          {(!isCnhRecord || (record.cost || 0) > 0) && (
            <View className="flex-row items-center gap-1">
              <Ionicons name="cash-outline" size={14} color="#475569" />
              <Text className="text-xs font-semibold text-slate-900">
                {formatCurrency(record.cost || 0)}
                {(record.notes || '').includes('[AUTO-DOC]') && (record.cost || 0) > 0 && (
                  <Text className="text-xs font-normal text-slate-600"> (est.)</Text>
                )}
              </Text>
            </View>
          )}
        </View>

        {record.nextDueOdometer > 0 && (
          <View className="mt-2 pt-2 border-t border-slate-200">
            <View className="flex-row items-center gap-1">
              <Ionicons name="alert-circle-outline" size={14} color="#1E3A8A" />
              <Text className="text-xs text-slate-700">Próxima troca: {formatNumber(record.nextDueOdometer)} km</Text>
            </View>
          </View>
        )}

        {(hasValidDueDate || canTogglePaid) && (
          <View className="mt-2 pt-2 border-t border-slate-200 flex-row items-center justify-between gap-2">
            {hasValidDueDate ? (
              <View className="flex-row items-center gap-1 flex-1">
                <Ionicons
                  name={isPaid ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                  size={14}
                  color={isPaid ? '#059669' : '#1E3A8A'}
                />
                <Text className="text-xs text-slate-700">
                  Vencimento: {formatDate(toTimestamp(record.nextDueDate))}
                </Text>
              </View>
            ) : (
              <View className="flex-1" />
            )}
            {canTogglePaid && (
              isPaid ? (
                <TouchableOpacity
                  onPress={() => handleTogglePaid(record)}
                  className="bg-slate-100 border border-slate-300 px-2.5 py-1 rounded-lg flex-row items-center gap-1"
                >
                  <Ionicons name="arrow-undo-outline" size={14} color="#475569" />
                  <Text className="text-slate-700 font-medium text-xs">Desfazer</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => handleTogglePaid(record)}
                  className="bg-emerald-600 px-3 py-1.5 rounded-lg flex-row items-center gap-1"
                >
                  <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                  <Text className="text-white font-semibold text-xs">{isCnhRecord ? 'Renovada' : 'Quitar'}</Text>
                </TouchableOpacity>
              )
            )}
          </View>
        )}
      </View>
    );
  };

  const renderCascadeDueDateToggle = () => {
    if (!isEditingIndividualInstallment || subsequentUnpaidInstallments.length === 0) {
      return null;
    }

    const count = subsequentUnpaidInstallments.length;
    const isIpva = formData.serviceType === 'IPVA';
    const unitLabel = isIpva ? (count === 1 ? 'cota' : 'cotas') : (count === 1 ? 'parcela' : 'parcelas');
    const currentInfo = editingRecord ? parseSplitInstallmentInfo(editingRecord) : null;
    const lastItem = subsequentUnpaidInstallments[subsequentUnpaidInstallments.length - 1];
    const parsedTs = parseBrDateToTimestamp(formData.dueDate);
    const previewLastDate =
      cascadeDueDate && parsedTs > 0 && currentInfo
        ? addMonths(new Date(parsedTs), lastItem.info.index - currentInfo.index)
        : null;

    return (
      <TouchableOpacity
        onPress={() => setCascadeDueDate((prev) => !prev)}
        activeOpacity={0.7}
        className={`mt-2 p-2.5 rounded-lg border flex-row items-start gap-2 ${
          cascadeDueDate
            ? 'bg-emerald-50 border-emerald-300'
            : 'bg-white border-slate-300'
        }`}
      >
        <Ionicons
          name={cascadeDueDate ? 'checkbox' : 'square-outline'}
          size={20}
          color={cascadeDueDate ? '#059669' : '#64748B'}
        />
        <View className="flex-1">
          <Text className="text-xs font-semibold text-slate-900">
            Reajustar também {count === 1 ? 'a próxima' : `as próximas ${count}`} {unitLabel} em aberto
          </Text>
          {cascadeDueDate && previewLastDate ? (
            <Text className="text-xs text-emerald-800 mt-0.5">
              {count === 1
                ? `${isIpva ? 'Cota' : 'Parcela'} ${lastItem.info.index}/${lastItem.info.total} irá para ${formatDate(previewLastDate)}`
                : `Vencimentos mensais reajustados até ${formatDate(previewLastDate)} (${lastItem.info.index}/${lastItem.info.total})`}
            </Text>
          ) : (
            <Text className="text-xs text-slate-600 mt-0.5">
              Parcelas já quitadas não serão alteradas.
            </Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const handleCancelEdit = () => {
    clearForm();
  };

  const handleDeletePress = (record: MaintenanceRecord) => {
    setRecordToDelete(record);
  };

  const handleConfirmDelete = async (deleteAll: boolean = false) => {
    if (!recordToDelete) return;

    const recordsToDelete = deleteAll ? installmentGroup : [recordToDelete];
    const targetRecord = recordToDelete;
    setRecordToDelete(null);

    try {
      await database.write(async () => {
        for (const record of recordsToDelete) {
          await record.update((r: MaintenanceRecord) => {
            r.deletedAt = new Date();
          });
        }
      });
      syncNow();
    } catch (error) {
      console.error('Erro ao excluir:', error);
      Alert.alert('Erro', 'Não foi possível excluir o(s) registro(s)');
    }
  };

  const handleCancelDelete = () => {
    setRecordToDelete(null);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-background"
      keyboardVerticalOffset={0}
    >
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        <View className="p-4">
          <View className="flex-row justify-between items-center mb-4">
            <Text className="text-2xl font-bold text-text">Manutenções</Text>
            <TouchableOpacity
              onPress={() => { clearForm(); setShowForm(true); }}
              className="bg-primary p-3 rounded-full shadow-lg"
            >
              <Ionicons name="add" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {vehicles.length > 1 && (
            <View className="mb-4">
              <Text className="text-sm font-medium text-textSecondary mb-2">Veículo:</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="gap-2">
                {vehicles.map((vehicle: Vehicle) => (
                  <TouchableOpacity
                    key={vehicle.id}
                    onPress={() => handleVehicleSelect(vehicle.id)}
                    className={`px-4 py-2 rounded-full border ${
                      selectedVehicleId === vehicle.id
                        ? 'bg-primary border-primary'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    <Text className={`font-medium ${selectedVehicleId === vehicle.id ? 'text-white' : 'text-slate-800'}`}>
                      {vehicle.name} - {vehicle.plate}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          {selectedVehicle && (
            <View className="mb-4">
              <Text className="text-sm font-medium text-textSecondary mb-2">
                Selecionado: {selectedVehicle.name} - {selectedVehicle.plate}
              </Text>
              <Text className="text-sm text-textSecondary">
                Hodômetro atual: {formatNumber(selectedVehicle.currentOdometer || 0)} km
              </Text>
            </View>
          )}

          {showForm && selectedVehicle && (
            <View className="bg-surface rounded-xl p-4 border border-border mb-4">
              <View className="flex-row justify-between items-center mb-4">
                <Text className="text-lg font-bold text-text">
                  {isCnhCategory
                    ? editingRecord
                      ? 'Editar CNH'
                      : 'Cadastrar CNH'
                    : isDocCategory
                      ? editingRecord
                        ? 'Editar Documento'
                        : 'Novo Documento'
                      : editingRecord
                        ? 'Editar Manutenção'
                        : 'Nova Manutenção'}
                </Text>
                <TouchableOpacity onPress={handleCancelEdit}>
                  <Ionicons name="close" size={24} color="#64748B" />
                </TouchableOpacity>
              </View>

              <View className="mb-3">
                <Text className="text-sm font-medium text-textSecondary mb-1">Tipo</Text>
                <View className="flex-row flex-wrap gap-2">
                  {SERVICE_TYPES.map((type) => (
                    <TouchableOpacity
                      key={type}
                      onPress={() => {
                        handleInputChange('serviceType', type);
                        if (isDocumentCategory(type) !== isDocCategory) {
                          setFormData((prev) => ({
                            ...prev,
                            description: '',
                            odometer: '',
                            nextDueOdometer: '',
                            workshopName: '',
                            dueDate: '',
                            installment: '',
                            insuranceNote: '',
                          }));
                        }
                      }}
                      className={`px-3 py-1.5 rounded-full border ${
                        formData.serviceType === type
                          ? 'bg-primary border-primary'
                          : 'bg-white border-slate-300'
                      }`}
                    >
                      <Text className={`text-sm font-medium ${formData.serviceType === type ? 'text-white' : 'text-slate-800'}`}>
                        {type}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {isDocCategory ? (
                isCnhCategory ? (
                  <>
                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1">Data de Vencimento *</Text>
                      <TextInput
                        value={formData.dueDate}
                        onChangeText={(value) => handleInputChange('dueDate', value)}
                        placeholder="DD/MM/AAAA"
                        className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                        keyboardType="numeric"
                        maxLength={10}
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                    </View>

                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1.5">Categoria da CNH (opcional)</Text>
                      <View className="flex-row flex-wrap gap-2 mb-2.5">
                        {CNH_CATEGORIES.map((category) => {
                          const isSelected = parsedCnh.category === category;
                          return (
                            <TouchableOpacity
                              key={category}
                              onPress={() => {
                                const nextCategory = isSelected ? null : category;
                                handleInputChange('insuranceNote', buildCnhNote(nextCategory, parsedCnh.hasEar));
                              }}
                              className={`px-3.5 py-1.5 rounded-full border ${
                                isSelected ? 'bg-primary border-primary' : 'bg-white border-slate-300'
                              }`}
                            >
                              <Text className={`text-sm font-semibold ${isSelected ? 'text-white' : 'text-slate-800'}`}>
                                {category}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <TouchableOpacity
                        onPress={() => handleInputChange('insuranceNote', buildCnhNote(parsedCnh.category, !parsedCnh.hasEar))}
                        activeOpacity={0.75}
                        className={`px-3 py-2.5 rounded-lg border flex-row items-center gap-2 ${
                          parsedCnh.hasEar ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-slate-300'
                        }`}
                      >
                        <Ionicons
                          name={parsedCnh.hasEar ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={parsedCnh.hasEar ? '#059669' : '#64748B'}
                        />
                        <Text className={`text-sm font-medium flex-1 ${parsedCnh.hasEar ? 'text-emerald-900' : 'text-slate-800'}`}>
                          Possui EAR (Exerce Atividade Remunerada)
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1">Observações da CNH (opcional)</Text>
                      <TextInput
                        value={formData.insuranceNote}
                        onChangeText={(value) => handleInputChange('insuranceNote', value)}
                        placeholder="Ex: AB EAR"
                        className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                        maxLength={100}
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                    </View>

                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1">Taxa de renovação (opcional)</Text>
                      <TextInput
                        value={formData.totalAmount}
                        onChangeText={(value) => handleInputChange('totalAmount', value)}
                        placeholder="Ex: 0,00 (deixe vazio para apenas alertar)"
                        className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                        keyboardType="decimal-pad"
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1">Valor (R$) *</Text>
                      <TextInput
                        value={formData.totalAmount}
                        onChangeText={(value) => handleInputChange('totalAmount', value)}
                        placeholder="Ex: 280,00"
                        className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                        keyboardType="decimal-pad"
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                    </View>

                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1">Data de Vencimento *</Text>
                      <TextInput
                        value={formData.dueDate}
                        onChangeText={(value) => handleInputChange('dueDate', value)}
                        placeholder="DD/MM/AAAA"
                        className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                        keyboardType="numeric"
                        maxLength={10}
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                      {renderCascadeDueDateToggle()}
                    </View>

                    {isInstallmentCategory && (
                      <>
                        <View className="mb-3">
                          <Text className="text-sm font-medium text-textSecondary mb-1">Parcelas / Cotas *</Text>
                          {isEditingIndividualInstallment ? (
                            <View className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2.5">
                              <Text className="text-sm font-medium text-blue-900">
                                Editando {formData.serviceType === 'IPVA' ? 'Cota' : 'Parcela'} {formData.installment}
                              </Text>
                              <Text className="text-xs text-blue-700 mt-0.5">
                                {cascadeDueDate && subsequentUnpaidInstallments.length > 0
                                  ? `Valor e observação alteram apenas esta ${formData.serviceType === 'IPVA' ? 'cota' : 'parcela'}; o vencimento reajustará as próximas em aberto.`
                                  : `Alterações nesta tela atualizam apenas esta ${formData.serviceType === 'IPVA' ? 'cota' : 'parcela'}.`}
                              </Text>
                            </View>
                          ) : (
                            <>
                              <TextInput
                                value={formData.installment}
                                onChangeText={(value) => handleInputChange('installment', value)}
                                placeholder="Ex: 3, 6, 10 (máx 12)"
                                className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                                keyboardType="numeric"
                                maxLength={2}
                                placeholderTextColor="#475569"
                                style={{ color: '#0F172A' }}
                              />
                              {previewInstallmentCount > 1 && previewTotalAmount > 0 && (
                                <Text className="text-xs font-medium text-emerald-400 mt-1">
                                  Serão geradas {previewInstallmentCount} {formData.serviceType === 'IPVA' ? 'cotas' : 'parcelas'} de {formatCurrency(previewInstallmentValue)}
                                </Text>
                              )}
                              <Text className="text-xs text-textSecondary mt-1">
                                {getInstallmentNote(formData.serviceType)}
                              </Text>
                            </>
                          )}
                        </View>

                        <View className="mb-3">
                          <Text className="text-sm font-medium text-textSecondary mb-1">Seguradora / Observação (opcional)</Text>
                          <TextInput
                            value={formData.insuranceNote}
                            onChangeText={(value) => handleInputChange('insuranceNote', value)}
                            placeholder="Ex: Allianz, Porto Seguro, Observação..."
                            className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                            maxLength={100}
                            placeholderTextColor="#475569"
                            style={{ color: '#0F172A' }}
                          />
                        </View>
                      </>
                    )}

                    {!isInstallmentCategory && (
                      <>
                        <View className="mb-3">
                          <Text className="text-sm font-medium text-textSecondary mb-1">Parcela (opcional)</Text>
                          <TextInput
                            value={formData.installment}
                            onChangeText={(value) => handleInputChange('installment', value)}
                            placeholder="Ex: 1/3, 2/10, Cota Unica"
                            className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                            maxLength={20}
                            placeholderTextColor="#475569"
                            style={{ color: '#0F172A' }}
                          />
                        </View>

                        <View className="mb-3">
                          <Text className="text-sm font-medium text-textSecondary mb-1">Seguradora / Observação (opcional)</Text>
                          <TextInput
                            value={formData.insuranceNote}
                            onChangeText={(value) => handleInputChange('insuranceNote', value)}
                            placeholder="Ex: Allianz, Porto Seguro, Observação..."
                            className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                            maxLength={100}
                            placeholderTextColor="#475569"
                            style={{ color: '#0F172A' }}
                          />
                        </View>
                      </>
                    )}
                  </>
                )
              ) : (
                <>
                  <View className="mb-3">
                    <Text className="text-sm font-medium text-textSecondary mb-1">Descrição *</Text>
                    <TextInput
                      value={formData.description}
                      onChangeText={(value) => handleInputChange('description', value)}
                      placeholder="Ex: Troca de óleo 5W30 + filtro"
                      className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                      multiline
                      maxLength={200}
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  </View>

                  <View className="mb-3">
                    <Text className="text-sm font-medium text-textSecondary mb-1">Oficina / Local (opcional)</Text>
                    <TextInput
                      value={formData.workshopName}
                      onChangeText={(value) => handleInputChange('workshopName', value)}
                      placeholder="Ex: Auto Center Silva"
                      className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                      maxLength={100}
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  </View>

                  <View className="mb-3">
                    <Text className="text-sm font-medium text-textSecondary mb-1">
                      Quilometragem * (Atual: {formatNumber(selectedVehicle.currentOdometer || 0)} km)
                    </Text>
                    <TextInput
                      value={formData.odometer}
                      onChangeText={(value) => handleInputChange('odometer', value)}
                      placeholder="Ex: 45000"
                      className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                      keyboardType="numeric"
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  </View>

                  <View className="mb-3">
                    <Text className="text-sm font-medium text-textSecondary mb-1">Valor Total R$ *</Text>
                    <TextInput
                      value={formData.totalAmount}
                      onChangeText={(value) => handleInputChange('totalAmount', value)}
                      placeholder="Ex: 280,00 (ou 0,00 para apenas registrar)"
                      className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                      keyboardType="decimal-pad"
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  </View>

                  <View className="mb-3">
                    <Text className="text-sm font-medium text-textSecondary mb-1">Parcelas no cartão (opcional)</Text>
                    {isEditingIndividualInstallment ? (
                      <View className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2.5">
                        <Text className="text-sm font-medium text-blue-900">
                          Editando Parcela {formData.installment}
                        </Text>
                        <Text className="text-xs text-blue-700 mt-0.5">
                          {cascadeDueDate && subsequentUnpaidInstallments.length > 0
                            ? 'Valor e observação alteram apenas esta parcela; o vencimento reajustará as próximas em aberto.'
                            : 'Alterações nesta tela atualizam apenas esta parcela.'}
                        </Text>
                      </View>
                    ) : (
                      <>
                        <TextInput
                          value={formData.installment}
                          onChangeText={(value) => handleInputChange('installment', value)}
                          placeholder="Ex: 1 (à vista), 3, 6, 10, 12"
                          className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                          keyboardType="numeric"
                          maxLength={2}
                          placeholderTextColor="#475569"
                          style={{ color: '#0F172A' }}
                        />
                        {previewInstallmentCount > 1 && previewTotalAmount > 0 && (
                          <Text className="text-xs font-medium text-emerald-400 mt-1">
                            Serão geradas {previewInstallmentCount} parcelas de {formatCurrency(previewInstallmentValue)}
                          </Text>
                        )}
                      </>
                    )}
                  </View>

                  {(previewInstallmentCount > 1 || isEditingIndividualInstallment) && (
                    <View className="mb-3">
                      <Text className="text-sm font-medium text-textSecondary mb-1">
                        {isEditingIndividualInstallment
                          ? 'Data de Vencimento da Parcela *'
                          : '1º Vencimento da Fatura (Cartão) *'}
                      </Text>
                      <TextInput
                        value={formData.dueDate}
                        onChangeText={(value) => handleInputChange('dueDate', value)}
                        placeholder="DD/MM/AAAA (ex: dia de vencimento do cartão)"
                        className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                        keyboardType="numeric"
                        maxLength={10}
                        placeholderTextColor="#475569"
                        style={{ color: '#0F172A' }}
                      />
                      {renderCascadeDueDateToggle()}
                      {!isEditingIndividualInstallment && (
                        <Text className="text-xs text-textSecondary mt-1">
                          As demais parcelas serão lançadas no mesmo dia nos meses seguintes.
                        </Text>
                      )}
                    </View>
                  )}

                  <View className="mb-4">
                    <Text className="text-sm font-medium text-textSecondary mb-1">Próxima troca em Km (opcional)</Text>
                    <TextInput
                      value={formData.nextDueOdometer}
                      onChangeText={(value) => handleInputChange('nextDueOdometer', value)}
                      placeholder="Ex: 55000"
                      className="bg-white border border-slate-300 rounded-lg px-3 py-3 text-base text-slate-900 placeholder:text-slate-600"
                      keyboardType="numeric"
                      placeholderTextColor="#475569"
                      style={{ color: '#0F172A' }}
                    />
                  </View>
                </>
              )}

              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={handleSubmit}
                  className="flex-1 bg-primary p-3 rounded-lg shadow-lg"
                  disabled={isSyncing}
                >
                  <Text className="text-white font-medium text-base text-center">
                    {isSyncing
                      ? 'Salvando...'
                      : editingRecord
                        ? canSplitInstallments && !isEditingIndividualInstallment && previewInstallmentCount > 1
                          ? `Gerar ${previewInstallmentCount} ${formData.serviceType === 'IPVA' ? 'Cotas' : 'Parcelas'}`
                          : isCnhCategory
                            ? 'Atualizar CNH'
                            : isDocCategory
                              ? 'Atualizar Documento'
                              : 'Atualizar Manutenção'
                        : canSplitInstallments && previewInstallmentCount > 1
                          ? `Salvar em ${previewInstallmentCount}x`
                          : isCnhCategory
                            ? 'Salvar CNH'
                            : isDocCategory
                              ? 'Salvar Documento'
                              : 'Salvar Manutenção'}
                  </Text>
                </TouchableOpacity>
                {editingRecord && (
                  <TouchableOpacity
                    onPress={handleCancelEdit}
                    className="px-6 py-3 rounded-lg border border-slate-300 bg-white flex-row items-center justify-center gap-2"
                  >
                    <Ionicons name="close" size={20} color="#64748B" />
                    <Text className="text-slate-700 font-medium">Cancelar Edição</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          <View className="bg-surface rounded-xl p-4 border border-border">
            <View className="flex-row justify-between items-center mb-3">
              <Text className="text-lg font-bold text-text">Histórico</Text>
              <View className="flex-row items-center gap-2">
                {isSyncing && (
                  <View className="flex-row items-center gap-1">
                    <Ionicons name="refresh" size={16} color="#60A5FA" className="animate-spin" />
                    <Text className="text-xs text-blue-400">Sincronizando...</Text>
                  </View>
                )}
                {futureRecordsCount > 0 && (
                  <TouchableOpacity
                    onPress={() => setShowFutureInstallments(!showFutureInstallments)}
                    className="flex-row items-center gap-1 px-2 py-1 bg-amber-50 border border-amber-200 rounded-lg"
                  >
                    <Ionicons name={showFutureInstallments ? 'eye-off-outline' : 'eye-outline'} size={16} color="#F59E0B" />
                    <Text className="text-xs font-medium text-amber-800">
                      {showFutureInstallments ? 'Ocultar' : 'Mostrar'} parcelas futuras ({futureRecordsCount})
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {historyDisplayItems.length === 0 ? (
              <View className="py-8">
                <Text className="text-textSecondary text-center">
                  {showFutureInstallments ? 'Nenhuma manutenção registrada' : 'Nenhuma manutenção realizada até hoje'}
                </Text>
                {!showFutureInstallments && futureRecordsCount > 0 && (
                  <Text className="text-xs text-textSecondary text-center mt-1">
                    {futureRecordsCount} parcela{futureRecordsCount !== 1 ? 's' : ''} futura{futureRecordsCount !== 1 ? 's' : ''} agendada{futureRecordsCount !== 1 ? 's' : ''}
                  </Text>
                )}
                <TouchableOpacity
                  onPress={() => { clearForm(); setShowForm(true); }}
                  className="mt-3 flex-row items-center justify-center gap-2 bg-blue-500/10 p-3 rounded-lg border border-blue-500/50"
                >
                  <Ionicons name="add-circle-outline" size={20} color="#60A5FA" />
                  <Text className="text-blue-400 font-medium text-base">Registrar primeira manutenção</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View className="space-y-3">
                {historyDisplayItems.map((item) => {
                  if (item.type === 'single') {
                    return renderRecordCard(item.record, false);
                  }

                  const isExpanded = Boolean(expandedGroups[item.key]);
                  const allPaid = item.paidCount === item.totalCount;

                  return (
                    <View key={item.key} className="bg-white rounded-lg p-3 border border-slate-200">
                      <TouchableOpacity
                        onPress={() => toggleGroupExpanded(item.key)}
                        activeOpacity={0.7}
                      >
                        <View className="flex-row justify-between items-start mb-1.5">
                          <View className="flex-row items-center gap-2 flex-wrap flex-1 pr-2">
                            <View className={`w-2 h-2 rounded-full ${getServiceTypeColor(item.serviceType as ServiceType)}`} />
                            <Text className="font-semibold text-slate-900">{item.serviceType}</Text>
                            <View
                              className={`px-1.5 py-0.5 rounded border ${
                                allPaid
                                  ? 'bg-emerald-100 border-emerald-200'
                                  : 'bg-blue-50 border-blue-200'
                              }`}
                            >
                              <Text
                                className={`text-xs font-medium ${
                                  allPaid ? 'text-emerald-800' : 'text-blue-800'
                                }`}
                              >
                                {allPaid
                                  ? `Quitado (${item.paidCount}/${item.totalCount})`
                                  : `${item.paidCount}/${item.totalCount} ${item.kindLabel} quitadas`}
                              </Text>
                            </View>
                          </View>
                          <View className="flex-row items-center gap-1">
                            <Text className="text-xs font-medium text-primary">
                              {isExpanded ? 'Fechar' : 'Abrir'}
                            </Text>
                            <Ionicons
                              name={isExpanded ? 'chevron-up' : 'chevron-down'}
                              size={18}
                              color="#1E3A8A"
                            />
                          </View>
                        </View>

                        <Text className="text-slate-700 text-sm font-medium mb-1">
                          {item.baseDescription}
                        </Text>

                        {item.workshopName ? (
                          <View className="flex-row items-center gap-1 mb-1">
                            <Ionicons name="storefront-outline" size={14} color="#1E3A8A" />
                            <Text className="text-xs text-primary">{item.workshopName}</Text>
                          </View>
                        ) : null}

                        <View className="flex-row flex-wrap items-center gap-3 mt-0.5">
                          <View className="flex-row items-center gap-1">
                            <Ionicons name="cash-outline" size={14} color="#475569" />
                            <Text className="text-xs font-semibold text-slate-900">
                              Total: {formatCurrency(item.totalAmount)}
                            </Text>
                          </View>
                          {item.remainingAmount > 0 && item.paidCount > 0 && (
                            <Text className="text-xs text-slate-600">
                              Falta: {formatCurrency(item.remainingAmount)}
                            </Text>
                          )}
                          {item.nextPendingDueDate && (
                            <View className="flex-row items-center gap-1">
                              <Ionicons name="calendar-outline" size={14} color="#475569" />
                              <Text className="text-xs text-slate-700">
                                Próx. venc.: {formatDate(item.nextPendingDueDate)}
                              </Text>
                            </View>
                          )}
                        </View>
                      </TouchableOpacity>

                      {isExpanded && (
                        <View className="mt-3 pt-3 border-t border-slate-200 space-y-2">
                          {item.items.map(({ record }) => renderRecordCard(record, true))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={recordToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={handleCancelDelete}
      >
        <View className="flex-1 bg-black/50 justify-center items-center p-4">
          <View className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <View className="flex-row items-center gap-3 mb-4">
              <View className={`w-10 h-10 rounded-full bg-red-100 flex items-center justify-center`}>
                <Ionicons name="trash-outline" size={28} color="#EF4444" />
              </View>
              <View className="flex-1">
                <Text className="text-lg font-bold text-text">Confirmar exclusão</Text>
                <Text className="text-sm text-textSecondary mt-1">
                  {recordToDelete?.serviceType || 'Manutenção'} - {recordToDelete?.description || 'Sem descrição'}
                </Text>
              </View>
            </View>

            <View className="space-y-2">
              <TouchableOpacity
                onPress={() => handleConfirmDelete(false)}
                className="bg-red-50 border border-red-200 p-3 rounded-lg flex-row items-center justify-center gap-2"
              >
                <Ionicons name="trash-outline" size={20} color="#EF4444" />
                <Text className="text-red-700 font-medium">Excluir somente esta</Text>
              </TouchableOpacity>

              {installmentGroup.length > 1 && (
                <TouchableOpacity
                  onPress={() => handleConfirmDelete(true)}
                  className="bg-red-100 border border-red-300 p-3 rounded-lg flex-row items-center justify-center gap-2"
                >
                  <Ionicons name="trash-bin-outline" size={20} color="#DC2626" />
                  <Text className="text-red-800 font-medium">Excluir todas as parcelas ({installmentGroup.length})</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={handleCancelDelete}
                className="bg-slate-100 border border-slate-200 p-3 rounded-lg flex-row items-center justify-center gap-2 mt-2"
              >
                <Ionicons name="close-outline" size={20} color="#64748B" />
                <Text className="text-slate-700 font-medium">Cancelar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
