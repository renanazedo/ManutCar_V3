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
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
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
  const part3 = '4' + hex.slice(13, 15);
  const part4 = '8' + hex.slice(16, 19);
  const part5 = hex.slice(19, 32);

  return `${part1}-${part2}-${part3}-${part4}-${part5}`;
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

  for (const table of TABLES) {
    if (callbacks.signal.aborted) {
      throw new Error('Sync aborted');
    }
    
    callbacks.onTableStart(table);
    const tableStartTime = Date.now();
    
    try {
      let query = supabase.from(table).select('*').eq('user_id', userId);
      if (effectiveLastPulledAt > 0) {
        query = query.gt('updated_at', new Date(effectiveLastPulledAt).toISOString());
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
        const converted = { ...record };
        for (const field of DATE_FIELDS[table]) {
          converted[field] = toTimestamp(record[field] as string | null);
        }

        const isDeleted = converted.deleted_at !== null && converted.deleted_at !== undefined;
        const createdAt = converted.created_at as number;

        if (isDeleted) {
          typedChanges[table].deleted.push(record.id as string);
          deletedCount++;
        } else if (!effectiveLastPulledAt || createdAt > effectiveLastPulledAt) {
          typedChanges[table].created.push(converted as RawRecord);
          createdCount++;
        } else {
          typedChanges[table].updated.push(converted as RawRecord);
          updatedCount++;
        }
      }

      const duration = Date.now() - tableStartTime;
      const totalRecords = createdCount + updatedCount + deletedCount;
      console.log(`[Sync] Pull ${table}: ${createdCount} criados, ${updatedCount} atualizados, ${deletedCount} deletados (${duration}ms)`);
      callbacks.onTableComplete(table, totalRecords, duration);
    } catch (error) {
      const duration = Date.now() - tableStartTime;
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      console.error(`[Sync] Pull ${table} failed after ${duration}ms:`, message);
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
          const converted = { ...cleanRecord, user_id: user.id } as Record<string, unknown>;
          
          if (converted.id) {
            converted.id = toValidUuid(String(converted.id));
          }
          if (converted.vehicle_id) {
            converted.vehicle_id = toValidUuid(String(converted.vehicle_id));
          }
          
          for (const field of DATE_FIELDS[table]) {
            converted[field] = toISOString(converted[field] as Date | number | null | undefined);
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
              .delete()
              .in('id', deletedIds);
            if (error) {
              const msg = `${error.code ?? ''} ${error.message ?? ''}`;
              if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
                console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando delete.`);
                callbacks.onTableSkipped(table, 'Tabela não existe no servidor');
                return;
              }
              throw error;
            }
          },
          table,
          'push delete',
          3,
          1000
        );

        const duration = Date.now() - tableStartTime;
        console.log(`[Sync] Push ${table}: ${tableChanges.deleted.length} deletados (${duration}ms)`);
        callbacks.onTableComplete(table, tableChanges.deleted.length, duration);
      }
    } catch (error) {
      const duration = Date.now() - tableStartTime;
      const message = error instanceof Error ? error.message : 'Erro desconhecido';
      console.error('[Sync] Erro Supabase:', table, JSON.stringify(error));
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
  });
  console.log('[Sync] Sincronização concluída');
}
