import { synchronize, SyncDatabaseChangeSet, SyncPullArgs, SyncPushArgs } from '@nozbe/watermelondb/sync';
import { RawRecord, Q } from '@nozbe/watermelondb';
import { database } from './index';
import { supabase } from '@/lib/supabase';

const TABLES = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'] as const;
type TableName = (typeof TABLES)[number];

const DATE_FIELDS: Record<TableName, string[]> = {
  vehicles: ['created_at', 'updated_at', 'deleted_at'],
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
  if (uuidRegex.test(id)) {
    return id.toLowerCase();
  }

  let hex = '';
  for (let i = 0; i < id.length; i++) {
    hex += id.charCodeAt(i).toString(16).padStart(2, '0');
  }
  hex = hex.padEnd(32, '0').slice(0, 32);

  const part1 = hex.slice(0, 8);
  const part2 = hex.slice(8, 12);
  const part3 = '4' + hex.slice(13, 16);
  const part4 = '8' + hex.slice(17, 20);
  const part5 = hex.slice(20, 32);

  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
}

function formatSyncError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const errObj = error as { code?: string; message?: string; details?: string | null; hint?: string | null };
    const parts = [errObj.code, errObj.message, errObj.details, errObj.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(' - ');
    try {
      return JSON.stringify(error);
    } catch {
      return 'Erro desconhecido';
    }
  }
  return String(error);
}

function toRoundedInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : Math.round(num);
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function withRetry<T>(
  operation: () => Promise<T>,
  table: string,
  operationName: string,
  maxAttempts: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error | null = null;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(formatSyncError(error));
      const msg = lastError.message;
      
      if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
        throw lastError;
      }
      
      if (attempt < maxAttempts) {
        const delay = baseDelay * Math.pow(2, attempt - 1);
        console.warn(`[Sync] ${operationName} ${table} attempt ${attempt} failed, retrying in ${delay}ms:`, msg);
        await sleep(delay);
      }
    }
  }
  
  throw lastError;
}

function mapFuelRecordToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { total_cost, is_full_tank, ...rest } = record;
  return {
    ...rest,
    odometer: toRoundedInt(record.odometer) ?? 0,
    total_value: total_cost,
    full_tank: is_full_tank,
  };
}

function mapMaintenanceRecordToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { cost, next_due_odometer, ...rest } = record;
  return {
    ...rest,
    odometer: toRoundedInt(record.odometer) ?? 0,
    total_value: cost,
    next_change_km: toRoundedInt(next_due_odometer),
  };
}

function mapVehicleToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  return {
    ...record,
    year: toRoundedInt(record.year),
    current_odometer: toRoundedInt(record.current_odometer) ?? 0,
    plate: record.plate ?? '',
    brand: record.brand ?? '',
    model: record.model ?? '',
    fipe_value:
      record.fipe_value != null && !Number.isNaN(Number(record.fipe_value))
        ? Number(record.fipe_value)
        : null,
    fipe_source: record.fipe_source ?? null,
    fipe_updated_at: toRoundedInt(record.fipe_updated_at),
  };
}

function mapFuelRecordFromSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { total_value, full_tank, ...rest } = record;
  return {
    ...rest,
    total_cost: total_value,
    is_full_tank: full_tank,
    station_name: record.station_name ?? null,
    notes: record.notes ?? null,
  };
}

function mapMaintenanceRecordFromSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { total_value, next_change_km, ...rest } = record;
  return {
    ...rest,
    cost: total_value,
    next_due_odometer: next_change_km,
    description: record.description ?? null,
    next_due_date: record.next_due_date ?? null,
  };
}

function mapVehicleFromSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const brand = record.brand ?? '';
  const model = record.model ?? '';
  const fallbackName = [brand, model].filter(Boolean).join(' ') || 'Veiculo';
  const rawFipeUpdatedAt = record.fipe_updated_at;
  const parsedFipeUpdatedAt =
    rawFipeUpdatedAt == null
      ? null
      : toRoundedInt(rawFipeUpdatedAt) ?? toTimestamp(String(rawFipeUpdatedAt));
  return {
    ...record,
    name: record.name ?? fallbackName,
    fipe_value:
      record.fipe_value != null && !Number.isNaN(Number(record.fipe_value))
        ? Number(record.fipe_value)
        : null,
    fipe_source: record.fipe_source ?? null,
    fipe_updated_at: parsedFipeUpdatedAt,
  };
}

async function findLocalRecordId(collection: any, supabaseId: string): Promise<string | undefined> {
  try {
    const record = await collection.find(supabaseId);
    return record.id;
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
  const localVehicles = await database.collections.get('vehicles').query().fetch();
  for (const v of localVehicles) {
    const localId = v.id;
    const supabaseId = toValidUuid(localId);
    localVehicleMap.set(supabaseId, localId);
  }

  const deletedVehicleLocalIds = new Set<string>();

  for (const table of TABLES) {
    if (callbacks.signal.aborted) {
      throw new Error('Sync aborted');
    }
    
    callbacks.onTableStart(table);
    const tableStartTime = Date.now();
    
    try {
      const localCollection = database.collections.get(table);
      
      let query = supabase.from(table).select('*').eq('user_id', userId);
      if (effectiveLastPulledAt > 0) {
        const skewBufferMs = 300000;
        const adjustedLastPulledAt = Math.max(0, effectiveLastPulledAt - skewBufferMs);
        query = query.gt('updated_at', new Date(adjustedLastPulledAt).toISOString());
      }

      const { data, error } = await withRetry(
        async () => await query,
        table,
        'pull query',
        3,
        500
      );

      if (error) {
        const msg = `${error.code ?? ''} ${error.message ?? ''}`;
        if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
          console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando pull.`);
          callbacks.onTableSkipped(table, 'Tabela não existe no servidor');
          continue;
        }
        throw error;
      }

      const records = data ?? [];
      let createdCount = 0;
      let updatedCount = 0;
      let deletedCount = 0;

      if (table === 'vehicles') {
        for (const record of records) {
          const deletedAt = toTimestamp(record.deleted_at as string | null);
          if (deletedAt !== null) {
            const supabaseId = toValidUuid(record.id as string);
            const localId = localVehicleMap.get(supabaseId);
            if (localId) {
              deletedVehicleLocalIds.add(localId);
            }
          }
        }
      }

      for (const deletedLocalId of deletedVehicleLocalIds) {
        for (const [supabaseId, localId] of localVehicleMap.entries()) {
          if (localId === deletedLocalId) {
            localVehicleMap.delete(supabaseId);
            break;
          }
        }
      }

      if (table === 'vehicles') {
        for (const localId of deletedVehicleLocalIds) {
          if (!typedChanges.vehicles.deleted.includes(localId)) {
            typedChanges.vehicles.deleted.push(localId);
            deletedCount++;
          }
        }
      }

      if (CHILD_TABLES.includes(table)) {
        for (const deletedVehicleLocalId of deletedVehicleLocalIds) {
          const childRecords = await localCollection
            .query(Q.where('vehicle_id', deletedVehicleLocalId))
            .fetch();
          
          for (const childRecord of childRecords) {
            if (!typedChanges[table].deleted.includes(childRecord.id)) {
              typedChanges[table].deleted.push(childRecord.id);
              deletedCount++;
            }
          }
        }
      }

      for (const record of records) {
        let converted = { ...record };
        for (const field of DATE_FIELDS[table]) {
          converted[field] = toTimestamp(record[field] as string | null);
        }

        if (table === 'fuel_records') {
          converted = mapFuelRecordFromSupabase(converted);
        } else if (table === 'maintenance_records') {
          converted = mapMaintenanceRecordFromSupabase(converted);
        } else if (table === 'vehicles') {
          converted = mapVehicleFromSupabase(converted);
        }

        const isDeleted = converted.deleted_at !== null && converted.deleted_at !== undefined;
        const createdAt = converted.created_at as number;
        const supabaseId = converted.id as string;
        const normalizedSupabaseId = toValidUuid(supabaseId);

        if (isDeleted) {
          let localId: string | undefined;
          if (table === 'vehicles') {
            localId = localVehicleMap.get(normalizedSupabaseId);
          } else {
            localId = await findLocalRecordId(localCollection, supabaseId);
          }
          const finalId = localId ?? supabaseId;
          if (!typedChanges[table].deleted.includes(finalId)) {
            typedChanges[table].deleted.push(finalId);
            deletedCount++;
          }
        } else {
          let localId: string | undefined;
          if (table === 'vehicles') {
            localId = localVehicleMap.get(normalizedSupabaseId);
          } else {
            localId = await findLocalRecordId(localCollection, supabaseId);
          }

          if (table === 'vehicles') {
            if (!typedChanges.vehicles.deleted.includes(normalizedSupabaseId)) {
              if (localId) {
                converted.id = localId;
              }
              typedChanges.vehicles.updated.push(converted as RawRecord);
              updatedCount++;
            }
          } else {
            const vehicleId = (converted as Record<string, unknown>).vehicle_id as string | undefined;
            if (vehicleId) {
              const normalizedVehicleId = toValidUuid(vehicleId);
              const localVehicleId = localVehicleMap.get(normalizedVehicleId);
              if (!localVehicleId || deletedVehicleLocalIds.has(localVehicleId)) {
                console.log(`[Sync] Skipping orphaned ${table} record ${supabaseId} - parent vehicle ${normalizedVehicleId} not found locally or deleted`);
                continue;
              }
              (converted as Record<string, unknown>).vehicle_id = localVehicleId;
            }

            if (localId) {
              converted.id = localId;
            }
            typedChanges[table].updated.push(converted as RawRecord);
            updatedCount++;
          }
        }
      }

      if (table === 'vehicles') {
        for (const changeType of ['created', 'updated'] as const) {
          for (const record of typedChanges[table][changeType]) {
            const supabaseId = (record as Record<string, unknown>).id as string;
            const localId = (record as Record<string, unknown>).id as string;
            const normalizedSupabaseId = toValidUuid(supabaseId);
            localVehicleMap.set(normalizedSupabaseId, localId);
          }
        }
      }

      const duration = Date.now() - tableStartTime;
      const totalRecords = createdCount + updatedCount + deletedCount;
      console.log(`[Sync] Pull ${table}: ${createdCount} criados, ${updatedCount} atualizados, ${deletedCount} deletados (${duration}ms)`);
      callbacks.onTableComplete(table, totalRecords, duration);
    } catch (error) {
      const duration = Date.now() - tableStartTime;
      const message = formatSyncError(error);
      console.error(`[Sync] Pull ${table} failed after ${duration}ms:`, JSON.stringify(error));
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
    if (callbacks.signal.aborted) {
      throw new Error('Sync aborted');
    }
    
    const tableChanges = (changes as Record<string, { created: RawRecord[]; updated: RawRecord[]; deleted: string[] }>)[table];
    if (!tableChanges) continue;

    const allRecords = [...tableChanges.created, ...tableChanges.updated];
    const tableStartTime = Date.now();
    callbacks.onTableStart(table);

    try {
      if (allRecords.length > 0) {
        let recordsToUpsert = allRecords.map((record) => {
          const { _status, _changed, ...cleanRecord } = record as Record<string, unknown>;
          let converted = { ...cleanRecord, user_id: user.id } as Record<string, unknown>;
          
          if (converted.id) {
            converted.id = toValidUuid(String(converted.id));
          }
          if (converted.vehicle_id) {
            converted.vehicle_id = toValidUuid(String(converted.vehicle_id));
          }
          
          if (table === 'fuel_records') {
            converted = mapFuelRecordToSupabase(converted);
          } else if (table === 'maintenance_records') {
            converted = mapMaintenanceRecordToSupabase(converted);
          } else if (table === 'vehicles') {
            converted = mapVehicleToSupabase(converted);
          }
          
          for (const field of DATE_FIELDS[table]) {
            converted[field] = toISOString(converted[field] as Date | number | null | undefined);
          }
          
          if (!converted.updated_at || new Date(converted.updated_at as string).getTime() < Date.now() - 60000) {
            converted.updated_at = nowIso;
          }
          
          return converted;
        });

        await withRetry(
          async () => {
            const { error } = await supabase.from(table).upsert(recordsToUpsert);
            
            if (error) {
              const msg = `${error.code ?? ''} ${error.message ?? ''}`;
              
              if (error.code === 'PGRST204' || /Could not find the '([^']+)' column/.test(msg)) {
                const columnMatch = msg.match(/Could not find the '([^']+)' column/);
                if (columnMatch && columnMatch[1]) {
                  const problematicColumn = columnMatch[1];
                  console.warn(`[Sync] Coluna "${problematicColumn}" não existe no Supabase. Removendo e tentando novamente...`);
                  
                  recordsToUpsert = recordsToUpsert.map(record => {
                    const { [problematicColumn]: _, ...rest } = record;
                    return rest;
                  });
                  
                  const { error: retryError } = await supabase.from(table).upsert(recordsToUpsert);
                  if (retryError) {
                    throw retryError;
                  }
                  return;
                }
              }
              
              if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
                console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando push.`);
                callbacks.onTableSkipped(table, 'Tabela não existe no servidor');
                return;
              }
              
              throw error;
            }
          },
          table,
          'push upsert',
          3,
          1000
        );

        const duration = Date.now() - tableStartTime;
        console.log(`[Sync] Push ${table}: ${tableChanges.created.length} criados, ${tableChanges.updated.length} atualizados (${duration}ms)`);
        callbacks.onTableComplete(table, allRecords.length, duration);
      }

      if (tableChanges.deleted.length > 0) {
        const deletedIds = tableChanges.deleted.map(id => toValidUuid(id));
        
        await withRetry(
          async () => {
            const { error } = await supabase
              .from(table)
              .update({ deleted_at: nowIso, updated_at: nowIso })
              .eq('user_id', user.id)
              .in('id', deletedIds);
            if (error) {
              throw error;
            }
          },
          table,
          'push delete',
          3,
          1000
        );

        const duration = Date.now() - tableStartTime;
        console.log(`[Sync] Push ${table}: ${tableChanges.deleted.length} deletados (soft) (${duration}ms)`);
        callbacks.onTableComplete(table, tableChanges.deleted.length, duration);
      }
    } catch (error) {
      const duration = Date.now() - tableStartTime;
      const message = formatSyncError(error);
      console.error('[Sync] Erro Supabase:', table, JSON.stringify(error, Object.getOwnPropertyNames(error)));
      console.error(`[Sync] Push ${table} failed after ${duration}ms:`, message);
      callbacks.onTableError(table, message);
      throw error;
    }
  }
}

export async function syncDatabase(
  userId: string,
  callbacks: SyncCallbacks
): Promise<void> {
  console.log('[Sync] Iniciando sincronização para usuário:', userId);
  await synchronize({
    database,
    pullChanges: (args) => pullChanges(args, callbacks),
    pushChanges: (args) => pushChanges(args, callbacks),
    migrationsEnabledAtVersion: 1,
    sendCreatedAsUpdated: true,
  });
  console.log('[Sync] Sincronização concluída');
}
