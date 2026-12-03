import { synchronize, SyncDatabaseChangeSet, SyncPullArgs, SyncPushArgs } from '@nozbe/watermelondb/sync';
import { RawRecord, Q } from '@nozbe/watermelondb';
import { database } from './index';
import { supabase } from '@/lib/supabase';

const TABLES = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'] as const;
type TableName = (typeof TABLES)[number];

const DATE_FIELDS: Record<TableName, string[]> = {
  vehicles: ['created_at', 'updated_at', 'deleted_at', 'fipe_updated_at'],
  fuel_records: ['created_at', 'updated_at', 'deleted_at', 'date'],
  maintenance_records: ['created_at', 'updated_at', 'deleted_at', 'date', 'next_due_date'],
  daily_earnings: ['created_at', 'updated_at', 'deleted_at', 'date'],
};

const CHILD_TABLES: TableName[] = ['fuel_records', 'maintenance_records', 'daily_earnings'];

interface SyncCallbacks {
  onTableStart: (table: string) => void;
  onTableComplete: (table: string, recordsCount: number, duration: number) => void;
  onTableError: (table: string, error: string) => void;
  onTableSkipped: (table: string, reason: string) => void;
  signal: AbortSignal;
}

function toTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const date = new Date(value);
  return isNaN(date.getTime()) ? null : date.getTime();
}

function toISOString(value: Date | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return isNaN(date.getTime()) ? null : date.toISOString();
}

function toValidUuid(id: string): string {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (uuidRegex.test(id)) return id.toLowerCase();

  let hex = '';
  for (let i = 0; i < id.length; i++) {
    hex += id.charCodeAt(i).toString(16).padStart(2, '0');
  }
  hex = hex.padEnd(32, '0').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${'4' + hex.slice(13, 16)}-${'8' + hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function withRetry<T>(operation: () => Promise<T>, table: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('PGRST205') || message.includes('does not exist') || message.includes('404')) throw error;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 500 * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

function mapVehicleToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  return {
    ...record,
    current_odometer: record.current_odometer != null ? Math.round(Number(record.current_odometer)) : 0,
    plate: record.plate ?? '',
    brand: record.brand ?? '',
    model: record.model ?? '',
  };
}

function mapVehicleFromSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const brand = record.brand ?? '';
  const model = record.model ?? '';
  return { ...record, name: record.name ?? ([brand, model].filter(Boolean).join(' ') || 'Veiculo') };
}

function mapFuelRecordToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { total_cost, is_full_tank, ...rest } = record;
  return { ...rest, total_value: total_cost, full_tank: is_full_tank };
}

function mapFuelRecordFromSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { total_value, full_tank, ...rest } = record;
  return { ...rest, total_cost: total_value, is_full_tank: full_tank, station_name: record.station_name ?? null, notes: record.notes ?? null };
}

function mapMaintenanceRecordToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { cost, next_due_odometer, ...rest } = record;
  return { ...rest, total_value: cost, next_change_km: next_due_odometer };
}

function mapMaintenanceRecordFromSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { total_value, next_change_km, ...rest } = record;
  return { ...rest, cost: total_value, next_due_odometer: next_change_km, description: record.description ?? null, next_due_date: record.next_due_date ?? null };
}

async function findLocalRecordId(collection: any, supabaseId: string): Promise<string | undefined> {
  try {
    return (await collection.find(supabaseId)).id;
  } catch {
    return undefined;
  }
}

async function pullChanges(
  { lastPulledAt }: SyncPullArgs,
  callbacks: SyncCallbacks
): Promise<{ changes: SyncDatabaseChangeSet; timestamp: number }> {
  const localVehiclesCount = await database.collections.get('vehicles').query().fetchCount();
  const effectiveLastPulledAt = localVehiclesCount === 0 ? 0 : (lastPulledAt ?? 0);

  const changes: SyncDatabaseChangeSet = {
    vehicles: { created: [], updated: [], deleted: [] },
    fuel_records: { created: [], updated: [], deleted: [] },
    maintenance_records: { created: [], updated: [], deleted: [] },
    daily_earnings: { created: [], updated: [], deleted: [] },
  };

  const { data: authData } = await supabase.auth.getUser();
  const userId = authData.user?.id ?? '';
  if (!userId) throw new Error('Usuario nao autenticado');

  const typedChanges = changes as Record<TableName, { created: RawRecord[]; updated: RawRecord[]; deleted: string[] }>;
  const localVehicleMap = new Map<string, string>();

  for (const vehicle of await database.collections.get('vehicles').query().fetch()) {
    localVehicleMap.set(toValidUuid(vehicle.id), vehicle.id);
  }

  const deletedVehicleLocalIds = new Set<string>();

  for (const table of TABLES) {
    if (callbacks.signal.aborted) throw new Error('Sync aborted');
    callbacks.onTableStart(table);
    const tableStartTime = Date.now();

    try {
      const localCollection = database.collections.get(table);
      let query = supabase.from(table).select('*').eq('user_id', userId);

      if (effectiveLastPulledAt > 0) {
        const adjusted = Math.max(0, effectiveLastPulledAt - 300000);
        query = query.gt('updated_at', new Date(adjusted).toISOString());
      }

      let result: any;
      try {
        result = await withRetry(async () => await query, table);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('PGRST205') || message.includes('does not exist') || message.includes('404')) {
          callbacks.onTableSkipped(table, 'Tabela não existe no servidor');
          continue;
        }
        throw error;
      }

      if (result.error) throw result.error;

      let createdCount = 0;
      let updatedCount = 0;
      let deletedCount = 0;

      for (const record of result.data ?? []) {
        let converted: Record<string, unknown> = { ...record };
        for (const field of DATE_FIELDS[table]) {
          converted[field] = toTimestamp(record[field] as string | null);
        }

        if (table === 'fuel_records') converted = mapFuelRecordFromSupabase(converted);
        if (table === 'maintenance_records') converted = mapMaintenanceRecordFromSupabase(converted);
        if (table === 'vehicles') converted = mapVehicleFromSupabase(converted);

        const supabaseId = String(converted.id);
        const normalizedSupabaseId = toValidUuid(supabaseId);
        const isDeleted = converted.deleted_at !== null && converted.deleted_at !== undefined;

        if (table === 'vehicles' && isDeleted) {
          const localId = localVehicleMap.get(normalizedSupabaseId);
          if (localId) deletedVehicleLocalIds.add(localId);
        }

        if (isDeleted) {
          const localId = table === 'vehicles'
            ? localVehicleMap.get(normalizedSupabaseId)
            : await findLocalRecordId(localCollection, supabaseId);
          const finalId = localId ?? supabaseId;
          if (!typedChanges[table].deleted.includes(finalId)) {
            typedChanges[table].deleted.push(finalId);
            deletedCount++;
          }
        } else if (table === 'vehicles') {
          const localId = localVehicleMap.get(normalizedSupabaseId);
          if (localId) converted.id = localId;
          typedChanges.vehicles.updated.push(converted as RawRecord);
          updatedCount++;
          localVehicleMap.set(normalizedSupabaseId, String(converted.id));
        } else {
          const vehicleId = converted.vehicle_id as string | undefined;
          if (vehicleId) {
            const localVehicleId = localVehicleMap.get(toValidUuid(vehicleId));
            if (!localVehicleId || deletedVehicleLocalIds.has(localVehicleId)) continue;
            converted.vehicle_id = localVehicleId;
          }

          const localId = await findLocalRecordId(localCollection, supabaseId);
          if (localId) converted.id = localId;
          typedChanges[table].updated.push(converted as RawRecord);
          updatedCount++;
        }
      }

      for (const deletedVehicleLocalId of deletedVehicleLocalIds) {
        typedChanges.vehicles.deleted.push(deletedVehicleLocalId);
        deletedCount++;
        if (CHILD_TABLES.includes(table)) {
          const children = await localCollection.query(Q.where('vehicle_id', deletedVehicleLocalId)).fetch();
          for (const child of children) typedChanges[table].deleted.push(child.id);
        }
      }

      callbacks.onTableComplete(table, createdCount + updatedCount + deletedCount, Date.now() - tableStartTime);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      callbacks.onTableError(table, message);
      throw error;
    }
  }

  return { changes, timestamp: Date.now() };
}

async function pushChanges(
  { changes }: SyncPushArgs,
  callbacks: SyncCallbacks
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuario nao autenticado');

  const nowIso = new Date().toISOString();

  for (const table of TABLES) {
    if (callbacks.signal.aborted) throw new Error('Sync aborted');

    const tableChanges = (changes as Record<string, { created: RawRecord[]; updated: RawRecord[]; deleted: string[] }>)[table];
    if (!tableChanges) continue;

    callbacks.onTableStart(table);
    const tableStartTime = Date.now();

    try {
      const allRecords = [...tableChanges.created, ...tableChanges.updated];

      if (allRecords.length > 0) {
        let recordsToUpsert = allRecords.map(record => {
          const { _status, _changed, ...cleanRecord } = record as Record<string, unknown>;
          let converted: Record<string, unknown> = { ...cleanRecord, user_id: user.id };

          if (converted.id) converted.id = toValidUuid(String(converted.id));
          if (converted.vehicle_id) converted.vehicle_id = toValidUuid(String(converted.vehicle_id));

          if (table === 'fuel_records') converted = mapFuelRecordToSupabase(converted);
          if (table === 'maintenance_records') converted = mapMaintenanceRecordToSupabase(converted);
          if (table === 'vehicles') converted = mapVehicleToSupabase(converted);

          for (const field of DATE_FIELDS[table]) {
            converted[field] = toISOString(converted[field] as Date | number | null | undefined);
          }

          if (!converted.updated_at) converted.updated_at = nowIso;
          return converted;
        });

        await withRetry(async () => {
          const { error } = await supabase.from(table).upsert(recordsToUpsert);
          if (!error) return;

          const message = `${error.code ?? ''} ${error.message ?? ''}`;
          const columnMatch = message.match(/Could not find the '([^']+)' column/);
          if (columnMatch?.[1]) {
            const problematicColumn = columnMatch[1];
            recordsToUpsert = recordsToUpsert.map(record => {
              const rest = { ...record }; delete rest[problematicColumn]; return rest;
            });
            const { error: retryError } = await supabase.from(table).upsert(recordsToUpsert);
            if (retryError) throw retryError;
            return;
          }

          if (message.includes('PGRST205') || message.includes('does not exist') || message.includes('404')) {
            callbacks.onTableSkipped(table, 'Tabela não existe no servidor');
            return;
          }
          throw error;
        }, table);

        callbacks.onTableComplete(table, allRecords.length, Date.now() - tableStartTime);
      }

      if (tableChanges.deleted.length > 0) {
        const deletedIds = tableChanges.deleted.map(id => toValidUuid(id));
        await withRetry(async () => {
          const { error } = await supabase.from(table)
            .update({ deleted_at: nowIso, updated_at: nowIso })
            .eq('user_id', user.id)
            .in('id', deletedIds);
          if (error) throw error;
        }, table);
        callbacks.onTableComplete(table, tableChanges.deleted.length, Date.now() - tableStartTime);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      callbacks.onTableError(table, message);
      throw error;
    }
  }
}

export async function syncDatabase(userId: string, callbacks: SyncCallbacks): Promise<void> {
  await synchronize({
    database,
    pullChanges: args => pullChanges(args, callbacks),
    pushChanges: args => pushChanges(args, callbacks),
    migrationsEnabledAtVersion: 1,
    sendCreatedAsUpdated: true,
  });
}
