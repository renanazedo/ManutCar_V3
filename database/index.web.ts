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

const BACKUP_KEY = '@manutcar_web_recovery_backup';

interface BackupData {
  vehicles: Record<string, any>[];
  fuel_records: Record<string, any>[];
  maintenance_records: Record<string, any>[];
  daily_earnings: Record<string, any>[];
  timestamp: number;
}

function isMissingTableError(error: unknown): boolean {
  if (!error) return false;
  const message = error instanceof Error ? error.message : String(error);
  const lowerMessage = message.toLowerCase();
  
  const missingTablePatterns = [
    'no such table',
    'table.*daily_earnings',
    'daily_earnings.*not found',
    'daily_earnings.*does not exist',
    'cannot read properties of undefined',
    'collection.*not found',
    'schema.*mismatch',
    'adapter.*incompatible',
  ];
  
  return missingTablePatterns.some(pattern => {
    const regex = new RegExp(pattern, 'i');
    return regex.test(lowerMessage);
  });
}

function saveBackupToLocalStorage(data: BackupData): boolean {
  try {
    const jsonString = JSON.stringify(data);
    if (!jsonString || jsonString === '{}') {
      console.error('[DB] Backup serialization resulted in empty data');
      return false;
    }
    localStorage.setItem(BACKUP_KEY, jsonString);
    const saved = localStorage.getItem(BACKUP_KEY);
    if (!saved || saved !== jsonString) {
      console.error('[DB] localStorage verification failed');
      return false;
    }
    console.log('[DB] Backup salvo no localStorage com sucesso');
    return true;
  } catch (e) {
    console.error('[DB] Falha ao salvar backup no localStorage:', e);
    return false;
  }
}

function loadBackupFromLocalStorage(): BackupData | null {
  try {
    const saved = localStorage.getItem(BACKUP_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as BackupData;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch (e) {
    console.error('[DB] Falha ao ler backup do localStorage:', e);
    return null;
  }
}

function clearBackupFromLocalStorage(): void {
  try {
    localStorage.removeItem(BACKUP_KEY);
    console.log('[DB] Backup removido do localStorage após restauração bem-sucedida');
  } catch (e) {
    console.warn('[DB] Falha ao remover backup do localStorage:', e);
  }
}

async function backupAllTables(): Promise<BackupData> {
  const tables = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'] as const;
  const backup: BackupData = {
    vehicles: [],
    fuel_records: [],
    maintenance_records: [],
    daily_earnings: [],
    timestamp: Date.now(),
  };

  for (const tableName of tables) {
    try {
      const collection = database.collections.get(tableName);
      if (collection) {
        const records = await collection.query().fetch();
        backup[tableName] = records.map((record: any) => {
          const raw: Record<string, any> = { id: record.id };
          for (const key of Object.keys(record._raw)) {
            raw[key] = record._raw[key];
          }
          return raw;
        });
        console.log(`[DB] Backup ${tableName}: ${backup[tableName].length} registros`);
      }
    } catch (e) {
      console.warn(`[DB] Falha ao fazer backup de ${tableName}:`, e);
      backup[tableName] = [];
    }
  }

  return backup;
}

async function restoreAllTables(backup: BackupData): Promise<void> {
  const tables = ['vehicles', 'fuel_records', 'maintenance_records', 'daily_earnings'] as const;

  for (const tableName of tables) {
    const records = backup[tableName] || [];
    if (records.length === 0) continue;

    try {
      const collection = database.collections.get(tableName);
      if (!collection) {
        console.warn(`[DB] Coleção ${tableName} não existe após reset`);
        continue;
      }

      await database.write(async () => {
        for (const raw of records) {
          const { id, created_at, updated_at, deleted_at, ...fields } = raw;
          
          await collection.create((record: any) => {
            record._raw.id = id;
            for (const [key, value] of Object.entries(fields)) {
              if (value !== undefined && value !== null) {
                record._raw[key] = value;
              }
            }
            if (created_at) record._raw.created_at = created_at;
            if (updated_at) record._raw.updated_at = updated_at;
            if (deleted_at) record._raw.deleted_at = deleted_at;
          });
        }
      });
      console.log(`[DB] Restaurados ${records.length} registros em ${tableName}`);
    } catch (e) {
      console.error(`[DB] Erro ao restaurar ${tableName}:`, e);
      throw e;
    }
  }
}

let databaseReadyPromise: Promise<void> | null = null;

export async function ensureDatabaseReady(): Promise<void> {
  if (databaseReadyPromise) {
    return databaseReadyPromise;
  }

  databaseReadyPromise = (async () => {
    try {
      const collection = database.collections.get<DailyEarning>('daily_earnings');
      if (!collection) {
        throw new Error('Collection daily_earnings not found');
      }
      await collection.query().fetchCount();
      console.log('[DB] Tabela daily_earnings verificada com sucesso');
    } catch (error) {
      if (!isMissingTableError(error)) {
        console.error('[DB] Erro não relacionado a tabela ausente, não iniciando recuperação:', error);
        throw error;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);
      console.warn('[DB] Tabela daily_earnings não encontrada ou erro de schema:', errorMessage);
      console.log('[DB] Iniciando recuperação: backup -> reset -> restore');
      
      await recoverMissingTable();
    }
  })();

  return databaseReadyPromise;
}

async function recoverMissingTable(): Promise<void> {
  console.log('[DB] Iniciando backup atômico antes do reset...');
  const backup = await backupAllTables();

  const totalRecords = backup.vehicles.length + backup.fuel_records.length + 
                       backup.maintenance_records.length + backup.daily_earnings.length;
  
  if (totalRecords === 0) {
    console.warn('[DB] Nenhum dado para backup, prosseguindo com reset limpo');
  } else {
    console.log(`[DB] Total de registros para backup: ${totalRecords}`);
    const backupSaved = saveBackupToLocalStorage(backup);
    if (!backupSaved) {
      throw new Error('Falha ao persistir backup no localStorage. Abortando reset para evitar perda de dados.');
    }
  }

  try {
    await database.write(async () => {
      await database.unsafeResetDatabase();
    });
    console.log('[DB] Database resetado com sucesso');
  } catch (e) {
    console.error('[DB] Erro ao resetar database:', e);
    throw e;
  }

  try {
    await restoreAllTables(backup);
    clearBackupFromLocalStorage();
    console.log('[DB] Recuperação concluída com sucesso');
  } catch (e) {
    console.error('[DB] Falha na restauração. Backup mantido no localStorage para recuperação manual:', e);
    throw e;
  }
}

export let isDatabaseReady = false;

ensureDatabaseReady().then(() => {
  isDatabaseReady = true;
  console.log('[DB] Database pronto para uso');
}).catch((error) => {
  console.error('[DB] Falha crítica na inicialização:', error);
});
