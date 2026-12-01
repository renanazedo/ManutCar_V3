import { synchronize, SyncDatabaseChangeSet, SyncPullArgs, SyncPushArgs } from '@nozbe/watermelondb/sync';
import { RawRecord } from '@nozbe/watermelondb';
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
    return id;
  }
  throw new Error(`ID inválido ou legado sem vínculo remoto estável: ${id}`);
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
      lastError = error instanceof Error ? error : new Error(String(error));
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
    total_value: total_cost,
    full_tank: is_full_tank,
  };
}

function mapMaintenanceRecordToSupabase(record: Record<string, unknown>): Record<string, unknown> {
  const { cost, next_due_odometer, ...rest } = record;
  return {
    ...rest,
    total_value: cost,
    next_change_km: next_due_odometer,
  };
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
  return {
    ...record,
    name: record.name ?? fallbackName,
  };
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
  const locallyDeletedIds = new Map<TableName, Map<string, string>>();
  for (const table of TABLES) {
    const deletedIds = await database.adapter.getDeletedRecords(table);
    locallyDeletedIds.set(table, new Map(deletedIds.map(id => [id.toLowerCase(), id])));
  }

  // Build local vehicle map: supabaseId -> localId
  const localVehicleMap = new Map<string, string>();
  const deletedVehicleLocalIds = new Set<string>();
  const deletedVehicleRemoteIds = new Set<string>();
  const localVehicles = await database.collections.get('vehicles').query().fetch();
  for (const v of localVehicles) {
    const localId = v.id;
    const supabaseId = toValidUuid(localId);
    localVehicleMap.set(supabaseId.toLowerCase(), localId);
  }

  for (const table of TABLES) {
    if (callbacks.signal.aborted) {
      throw new Error('Sync aborted');
    }
    
    callbacks.onTableStart(table);
    const tableStartTime = Date.now();
    
    try {
      let query = supabase.from(table).select('*').eq('user_id', userId);
      if (effectiveLastPulledAt > 0) {
        // 5-minute clock-skew safety buffer (300000ms)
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
        const supabaseId = converted.id as string;
        const normalizedSupabaseId = toValidUuid(supabaseId).toLowerCase();

        if (isDeleted) {
          // Resolve local ID for deleted records so WatermelonDB can delete locally
          let localId: string | undefined;
          if (table === 'vehicles') {
            localId = localVehicleMap.get(normalizedSupabaseId);
            if (localId) {
              deletedVehicleLocalIds.add(localId);
              localVehicleMap.delete(normalizedSupabaseId);
            }
            deletedVehicleRemoteIds.add(normalizedSupabaseId);
          } else {
            const localCollection = database.collections.get(table);
            const localRecord = await localCollection.find(supabaseId).catch(() => null);
            if (localRecord) {
              localId = localRecord.id;
            } else {
              const allLocal = await localCollection.query().fetch();
              const match = allLocal.find(r => toValidUuid(r.id).toLowerCase() === normalizedSupabaseId);
              if (match) localId = match.id;
            }
          }
          // Use resolved localId if found, otherwise fallback to supabaseId
          typedChanges[table].deleted.push(localId ?? supabaseId);
          deletedCount++;
        } else if (locallyDeletedIds.get(table)?.has(normalizedSupabaseId)) {
          converted.id = locallyDeletedIds.get(table)?.get(normalizedSupabaseId) ?? supabaseId;
          typedChanges[table].updated.push(converted as RawRecord);
          updatedCount++;
        } else {
          // For child tables, validate that parent vehicle exists locally
          if (table !== 'vehicles') {
            const vehicleId = (converted as Record<string, unknown>).vehicle_id as string | undefined;
            if (vehicleId) {
              const normalizedVehicleId = toValidUuid(vehicleId).toLowerCase();
              if (deletedVehicleRemoteIds.has(normalizedVehicleId)) {
                const localCollection = database.collections.get(table);
                const allLocal = await localCollection.query().fetch();
                const match = allLocal.find(r => toValidUuid(r.id).toLowerCase() === normalizedSupabaseId);
                if (match) {
                  typedChanges[table].deleted.push(match.id);
                  typedChanges[table].deleted = [...new Set(typedChanges[table].deleted)] as string[];
                }
                continue;
              }
              const localVehicleId = localVehicleMap.get(normalizedVehicleId);
              if (!localVehicleId) {
                // Parent vehicle was deleted or doesn't exist locally - skip this orphaned record
                console.log(`[Sync] Skipping orphaned ${table} record ${supabaseId} - parent vehicle ${normalizedVehicleId} not found locally`);
                continue;
              }
              // Fix vehicle_id to point to local vehicle id
              (converted as Record<string, unknown>).vehicle_id = localVehicleId;
            }
          }

          // Check if local record exists with same id or matching normalized id
          let localId: string | undefined;
          if (table === 'vehicles') {
            localId = localVehicleMap.get(normalizedSupabaseId);
          } else {
            const localCollection = database.collections.get(table);
            const localRecord = await localCollection.find(supabaseId).catch(() => null);
            if (localRecord) {
              localId = localRecord.id;
            } else {
              const allLocal = await localCollection.query().fetch();
              const match = allLocal.find(r => toValidUuid(r.id).toLowerCase() === normalizedSupabaseId);
              if (match) localId = match.id;
            }
          }

          if (localId) {
            converted.id = localId;
            typedChanges[table].updated.push(converted as RawRecord);
            updatedCount++;
          } else {
            typedChanges[table].updated.push(converted as RawRecord);
            updatedCount++;
          }
        }
      }

      // Fix vehicle_id in child records to point to local vehicle id (for vehicles table updates)
      if (table === 'vehicles') {
        // After processing vehicles, rebuild localVehicleMap with any new/updated vehicles
        for (const changeType of ['created', 'updated'] as const) {
          for (const record of typedChanges[table][changeType]) {
            const supabaseId = (record as Record<string, unknown>).id as string;
            const localId = (record as Record<string, unknown>).id as string;
            const normalizedSupabaseId = toValidUuid(supabaseId).toLowerCase();
            if (locallyDeletedIds.get(table)?.has(normalizedSupabaseId)) continue;
            localVehicleMap.set(normalizedSupabaseId, localId);
          }
        }
      } else if (deletedVehicleRemoteIds.size > 0) {
        const deletedLocalVehicleIds = new Set(
          [...deletedVehicleRemoteIds]
            .map(remoteId => localVehicleMap.get(remoteId))
            .filter((id): id is string => !!id)
        );
        for (const localVehicleId of deletedVehicleLocalIds) {
          deletedLocalVehicleIds.add(localVehicleId);
        }

        for (const localVehicleId of deletedLocalVehicleIds) {
          const localCollection = database.collections.get(table);
          const children = await localCollection.query().fetch();
          for (const child of children) {
            if ((child as unknown as Record<string, unknown>).vehicle_id === localVehicleId) {
              typedChanges[table].deleted.push(child.id);
              typedChanges[table].deleted = [...new Set(typedChanges[table].deleted)] as string[];
            }
          }
        }
      } else {
        // For child tables, vehicle_id was already fixed above during record processing
      }

      const duration = Date.now() - tableStartTime;
      const totalRecords = createdCount + updatedCount + deletedCount;
      console.log(`[Sync] Pull ${table}: ${createdCount} criados, ${updatedCount} atualizados, ${deletedCount} deletados (${duration}ms)`);
      callbacks.onTableComplete(table, totalRecords, duration);
    } catch (error) {
      const duration = Date.now() - tableStartTime;
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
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
          
          // Ensure updated_at is current for this sync push (clock-skew safety)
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
        
        const updatedIds = await withRetry(
          async () => {
            // Soft-delete: set deleted_at and updated_at instead of hard delete
            const { data, error } = await supabase
              .from(table)
              .update({ deleted_at: nowIso, updated_at: nowIso })
              .eq('user_id', user.id)
              .in('id', deletedIds)
              .select('id');
            if (error) {
              const msg = `${error.code ?? ''} ${error.message ?? ''}`;
              if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
                console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando delete.`);
                callbacks.onTableSkipped(table, 'Tabela não existe no servidor');
                return null;
              }
              throw error;
            }
            return (data ?? []).map(record => record.id as string);
          },
          table,
          'push delete',
          3,
          1000
        );

        if (updatedIds) {
          const updatedIdSet = new Set(updatedIds.map(id => id.toLowerCase()));
          const missingIds = deletedIds.filter(id => !updatedIdSet.has(id.toLowerCase()));
          if (missingIds.length > 0) {
            throw new Error(
              `[Sync] Exclusão não confirmada em ${table} para ${missingIds.length} registro(s). Verifique a propriedade user_id e as policies RLS.`
            );
          }
        }

        const duration = Date.now() - tableStartTime;
        console.log(`[Sync] Push ${table}: ${tableChanges.deleted.length} deletados (soft) (${duration}ms)`);
        callbacks.onTableComplete(table, tableChanges.deleted.length, duration);
      }
    } catch (error) {
      const duration = Date.now() - tableStartTime;
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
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
