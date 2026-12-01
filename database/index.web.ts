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
    /(?:no such table|unknown table|missing table|table .*? (?:not found|does not exist))/.test(normalized) ||
    /(?:collection .*? (?:not found|does not exist)|schema .*? (?:missing|incompatible))/.test(normalized)
  );
}

async function recoverMissingTable(): Promise<void> {
  if (typeof localStorage === 'undefined') {
    throw new Error('[DB] localStorage indisponível; backup persistente obrigatório');
  }
  if (localStorage.getItem(WEB_BACKUP_KEY)) {
    throw new Error('[DB] Existe um backup pendente; não iniciar novo reset');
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
    createdAt: new Date().toISOString(),
    collections: backupData,
  });
  localStorage.setItem(WEB_BACKUP_KEY, backupJson);
  if (localStorage.getItem(WEB_BACKUP_KEY) !== backupJson) {
    throw new Error('[DB] Falha ao confirmar gravação do backup');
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
