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

function toISOString(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return new Date(value).toISOString();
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
        console.warn(`[sync] Tabela ${table} ausente no Supabase, pulando pull.`);
        continue;
      }
      throw error;
    }

    const records = data ?? [];
    for (const record of records) {
      const converted = { ...record };
      for (const field of DATE_FIELDS[table]) {
        converted[field] = toTimestamp(record[field] as string | null);
      }

      const isDeleted = converted.deleted_at !== null && converted.deleted_at !== undefined;
      const createdAt = converted.created_at as number;

      if (isDeleted) {
        typedChanges[table].deleted.push(record.id as string);
      } else if (!effectiveLastPulledAt || createdAt > effectiveLastPulledAt) {
        typedChanges[table].created.push(converted as RawRecord);
      } else {
        typedChanges[table].updated.push(converted as RawRecord);
      }
    }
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
      const recordsToUpsert = allRecords.map((record) => {
        const { _status, _changed, ...cleanRecord } = record as Record<string, unknown>;
        const converted = { ...cleanRecord, user_id: user.id } as Record<string, unknown>;
        for (const field of DATE_FIELDS[table]) {
          converted[field] = toISOString(converted[field] as number | null | undefined);
        }
        return converted;
      });

      const { error } = await supabase.from(table).upsert(recordsToUpsert);
      if (error) {
        const msg = `${error.code ?? ''} ${error.message ?? ''}`;
        if (msg.includes('PGRST205') || msg.includes('does not exist') || msg.includes('404')) {
          console.warn(`[sync] Tabela ${table} ausente no Supabase, pulando push.`);
          continue;
        }
        throw error;
      }
    }

    if (tableChanges.deleted.length > 0) {
      const { error } = await supabase
        .from(table)
        .delete()
        .in('id', tableChanges.deleted);
      if (error) throw error;
    }
  }
}

export async function syncDatabase(userId: string): Promise<void> {
  await synchronize({
    database,
    pullChanges,
    pushChanges,
    migrationsEnabledAtVersion: 1,
  });
}
