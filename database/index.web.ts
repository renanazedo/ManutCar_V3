import { Database } from '@nozbe/watermelondb';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import { setGenerator } from '@nozbe/watermelondb/utils/common/randomId';
import { schema } from './schema';
import { migrations } from './migrations';
import Vehicle from './models/Vehicle';
import FuelRecord from './models/FuelRecord';
import MaintenanceRecord from './models/MaintenanceRecord';
import DailyEarning from './models/DailyEarning';

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

setGenerator(generateUuidV4);

const adapter = new LokiJSAdapter({
  schema,
  migrations,
  useWebWorker: false,
  useIncrementalIndexedDB: true,
  dbName: 'manutcar_v3_db',
  onSetUpError: (error: unknown) => console.error('Setup error:', error),
  extraIncrementalIDBOptions: {
    onDidOverwrite: () => console.warn('Database overwritten'),
    onversionchange: () => {
      if (typeof window !== 'undefined') window.location.reload();
    },
  },
});

export const database = new Database({
  adapter,
  modelClasses: [Vehicle, FuelRecord, MaintenanceRecord, DailyEarning],
});

// Função para verificar integridade e corrigir tabela daily_earnings ausente
let databaseReadyPromise: Promise<void> | null = null;

export async function ensureDatabaseReady(): Promise<void> {
  if (databaseReadyPromise) {
    return databaseReadyPromise;
  }

  databaseReadyPromise = (async () => {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(WEB_BACKUP_KEY)) {
      await restorePendingWebBackup();
      return;
    }

    try {
      // Tenta consultar a tabela daily_earnings
      const collection = database.collections.get<DailyEarning>('daily_earnings');
      if (!collection) {
        throw new Error('Collection daily_earnings not found');
      }
      await collection.query().fetchCount();
      console.log('[DB] Tabela daily_earnings verificada com sucesso');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorCode = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
      console.warn('[DB] Erro na verificação do banco:', { code: errorCode, message: errorMessage });

      if (isRecoverableDatabaseError(error)) {
        console.log('[DB] Iniciando recuperação: backup -> reset -> restore');
        await recoverMissingTable();
      } else {
        // Re-lança erros não relacionados à tabela ausente
        throw error;
      }
    }
  })();

  return databaseReadyPromise;
}

const WEB_BACKUP_KEY = 'manutcar_v3:web-schema-backup:v1';

function isRecoverableDatabaseError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code)
    : '';
  const normalized = `${code} ${message}`.toLowerCase();
  return (
    /(?:no such table.*?(?:daily_earnings|vehicles|fuel_records|maintenance_records)|unknown table.*?(?:daily_earnings|vehicles|fuel_records|maintenance_records)|missing table.*?(?:daily_earnings|vehicles|fuel_records|maintenance_records))/.test(normalized) ||
    /(?:table.*?(?:daily_earnings|vehicles|fuel_records|maintenance_records).*?(?:not found|does not exist))/.test(normalized) ||
    /(?:collection.*?(?:daily_earnings|vehicles|fuel_records|maintenance_records).*?(?:not found|does not exist))/.test(normalized) ||
    /schema.*?(?:daily_earnings|vehicles|fuel_records|maintenance_records).*?(?:missing|incompatible)/.test(normalized)
  );
}

async function restorePendingWebBackup(): Promise<void> {
  const backupJson = localStorage.getItem(WEB_BACKUP_KEY);
  if (!backupJson) return;

  let backup: { version?: number; status?: string; collections?: Record<string, Record<string, unknown>[]> };
  try {
    backup = JSON.parse(backupJson);
  } catch (error) {
    console.error('[DB] Falha ao interpretar backup persistente:', error);
    throw new Error('[DB] Backup persistente inválido; não sobrescrever cópia');
  }

  if (backup.version !== 1 || !backup.collections) {
    throw new Error('[DB] Versão ou conteúdo do backup persistente inválido');
  }

  if (backup.status !== 'reset-started') {
    await database.write(async () => {
      await database.unsafeResetDatabase();
    });
  }

  const tablesToRestore = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'] as const;
  for (const tableName of tablesToRestore) {
    const records = backup.collections[tableName] ?? [];
    const collection = database.collections.get(tableName);

    await database.write(async () => {
      for (const raw of records) {
        const id = raw.id as string | undefined;
        if (id) {
          const existing = await collection.find(id).catch(() => null);
          if (existing) continue;
        }
        await collection.create((record) => {
          for (const [key, value] of Object.entries(raw)) {
            (record._raw as unknown as Record<string, unknown>)[key] = value;
          }
        });
      }
    });
  }

  for (const tableName of tablesToRestore) {
    const collection = database.collections.get(tableName);
    const restoredCount = await collection.query().fetchCount();
    if (restoredCount !== (backup.collections[tableName] ?? []).length) {
      throw new Error(`[DB] Validação da restauração pendente falhou em ${tableName}`);
    }
  }

  localStorage.removeItem(WEB_BACKUP_KEY);
  console.log('[DB] Backup pendente restaurado e validado');
}

async function recoverMissingTable(): Promise<void> {
  if (typeof localStorage === 'undefined') {
    throw new Error('[DB] localStorage indisponível; backup persistente obrigatório');
  }
  if (localStorage.getItem(WEB_BACKUP_KEY)) {
    await restorePendingWebBackup();
    return;
  }

  const tablesToBackup = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'] as const;
  const backupData: Record<string, Record<string, unknown>[]> = {};

  for (const tableName of tablesToBackup) {
    const collection = database.collections.get(tableName);
    const records = await collection.query().fetch();
    backupData[tableName] = records.map((record) => {
      const raw = record._raw as unknown as Record<string, unknown>;
      return { ...raw, id: record.id };
    });
  }

  const backupJson = JSON.stringify({
    version: 1,
    status: 'backup-created',
    createdAt: new Date().toISOString(),
    collections: backupData,
  });
  localStorage.setItem(WEB_BACKUP_KEY, backupJson);
  if (localStorage.getItem(WEB_BACKUP_KEY) !== backupJson) {
    throw new Error('[DB] Falha ao confirmar gravação do backup');
  }

  const resetStartedBackup = JSON.parse(backupJson);
  resetStartedBackup.status = 'reset-started';
  const resetStartedJson = JSON.stringify(resetStartedBackup);
  localStorage.setItem(WEB_BACKUP_KEY, resetStartedJson);
  if (localStorage.getItem(WEB_BACKUP_KEY) !== resetStartedJson) {
    throw new Error('[DB] Falha ao persistir o estado antes do reset');
  }

  await database.write(async () => {
    await database.unsafeResetDatabase();
  });

  for (const tableName of tablesToBackup) {
    const records = backupData[tableName] ?? [];
    const collection = database.collections.get(tableName);
    await database.write(async () => {
      for (const raw of records) {
        await collection.create((record) => {
          for (const [key, value] of Object.entries(raw)) {
            (record._raw as unknown as Record<string, unknown>)[key] = value;
          }
        });
      }
    });
  }

  for (const tableName of tablesToBackup) {
    const collection = database.collections.get(tableName);
    const restoredCount = await collection.query().fetchCount();
    if (restoredCount !== (backupData[tableName] ?? []).length) {
      throw new Error(`[DB] Validação falhou em ${tableName}`);
    }
  }

  localStorage.removeItem(WEB_BACKUP_KEY);
  console.log('[DB] Recuperação concluída');
}

// Exporta também uma flag síncrona para verificação rápida (opcional)
export let isDatabaseReady = false;

// Inicia a verificação imediatamente
ensureDatabaseReady().then(() => {
  isDatabaseReady = true;
  console.log('[DB] Database pronto para uso');
}).catch((error) => {
  console.error('[DB] Falha crítica na inicialização:', error);
});
