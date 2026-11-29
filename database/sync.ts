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

async function pullChanges({ lastPulledAt }: SyncPullArgs): Promise<{ changes: SyncDatabaseChangeSet; timestamp: number }> {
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
    let query = supabase.from(table).select('*').eq('user_id', userId);
    if (effectiveLastPulledAt > 0) {
      query = query.gt('updated_at', new Date(effectiveLastPulledAt).toISOString());
    }

    const { data, error } = await query;

    if (error) {
      const msg = `${error.code ?? ''} ${error.message ?? ''}`;
      if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
        console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando pull.`);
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

    console.log(`[Sync] Pull ${table}: ${createdCount} criados, ${updatedCount} atualizados, ${deletedCount} deletados`);
  }

  return { changes, timestamp: Date.now() };
}

async function pushChanges({ changes }: SyncPushArgs): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuario nao autenticado');

  for (const table of TABLES) {
    const tableChanges = (changes as Record<string, { created: RawRecord[]; updated: RawRecord[]; deleted: string[] }>)[table];
    if (!tableChanges) continue;

    const allRecords = [...tableChanges.created, ...tableChanges.updated];

    if (allRecords.length > 0) {
      let recordsToUpsert = allRecords.map((record) => {
        const { _status, _changed, ...cleanRecord } = record as Record<string, unknown>;
        const converted = { ...cleanRecord, user_id: user.id } as Record<string, unknown>;
        for (const field of DATE_FIELDS[table]) {
          converted[field] = toISOString(converted[field] as Date | number | null | undefined);
        }
        return converted;
      });

      let attempt = 0;
      const maxAttempts = 3;
      let success = false;

      while (attempt < maxAttempts && !success) {
        attempt++;
        const { error } = await supabase.from(table).upsert(recordsToUpsert);
        
        if (error) {
          const msg = `${error.code ?? ''} ${error.message ?? ''}`;
          console.error(`[Sync] Push ${table} tentativa ${attempt} falhou:`, msg);
          
          // Check for column not found error (PGRST204)
          if (error.code === 'PGRST204' || msg.includes('Could not find the') || msg.includes('column') && msg.includes('does not exist')) {
            // Extract column name from error message
            const columnMatch = msg.match(/column\s+["']?(\w+)["']?/i) || msg.match(/["'](\w+)["']\s+does not exist/i);
            if (columnMatch && columnMatch[1]) {
              const problematicColumn = columnMatch[1];
              console.warn(`[Sync] Coluna "${problematicColumn}" não existe no Supabase. Removendo e tentando novamente...`);
              
              // Remove the problematic column from all records
              recordsToUpsert = recordsToUpsert.map(record => {
                const { [problematicColumn]: _, ...rest } = record;
                return rest;
              });
              
              continue; // Retry with cleaned records
            }
          }
          
          // Check for missing table errors (non-blocking)
          if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
            console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando push.`);
            success = true; // Consider this table as "handled"
            break;
          }
          
          throw error;
        } else {
          success = true;
        }
      }

      if (!success) {
        throw new Error(`Falha ao fazer push na tabela ${table} após ${maxAttempts} tentativas`);
      }

      console.log(`[Sync] Push ${table}: ${tableChanges.created.length} criados, ${tableChanges.updated.length} atualizados`);
    }

    if (tableChanges.deleted.length > 0) {
      const { error } = await supabase
        .from(table)
        .delete()
        .in('id', tableChanges.deleted);
      if (error) {
        const msg = `${error.code ?? ''} ${error.message ?? ''}`;
        if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
          console.warn(`[Sync] Tabela ${table} ausente no Supabase, pulando delete.`);
        } else {
          throw error;
        }
      } else {
        console.log(`[Sync] Push ${table}: ${tableChanges.deleted.length} deletados`);
      }
    }
  }
}

export async function syncDatabase(userId: string): Promise<void> {
  console.log('[Sync] Iniciando sincronização para usuário:', userId);
  await synchronize({
    database,
    pullChanges,
    pushChanges,
    migrationsEnabledAtVersion: 1,
  });
  console.log('[Sync] Sincronização concluída');
}
