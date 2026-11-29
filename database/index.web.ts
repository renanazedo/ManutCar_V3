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
      console.warn('[DB] Tabela daily_earnings não encontrada ou erro:', errorMessage);
      
      // Verifica se é erro de tabela não existente no LokiJS/IndexedDB
      const isTableMissing = 
        errorMessage.includes('table') && 
        (errorMessage.includes('daily_earnings') || errorMessage.includes('not found') || errorMessage.includes('does not exist'));
      
      if (isTableMissing) {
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

async function recoverMissingTable(): Promise<void> {
  const tablesToBackup = ['vehicles', 'fuel_records', 'maintenance_records'] as const;
  const backupData: Record<string, any[]> = {};

  // 1. Backup dos dados existentes
  for (const tableName of tablesToBackup) {
    try {
      const collection = database.collections.get(tableName);
      if (collection) {
        const records = await collection.query().fetch();
        backupData[tableName] = records.map((record: any) => {
          // Extrai campos brutos preservando ID e timestamps
          const raw: Record<string, any> = { id: record.id };
          for (const key of Object.keys(record._raw)) {
            raw[key] = record._raw[key];
          }
          return raw;
        });
        console.log(`[DB] Backup ${tableName}: ${backupData[tableName].length} registros`);
      }
    } catch (e) {
      console.warn(`[DB] Falha ao fazer backup de ${tableName}:`, e);
      backupData[tableName] = [];
    }
  }

  // 2. Reset do database (recria todas as tabelas conforme schema atual)
  try {
    await database.write(async () => {
      await database.unsafeResetDatabase();
    });
    console.log('[DB] Database resetado com sucesso');
  } catch (e) {
    console.error('[DB] Erro ao resetar database:', e);
    throw e;
  }

  // 3. Restaura os dados preservando IDs originais
  for (const tableName of tablesToBackup) {
    const records = backupData[tableName] || [];
    if (records.length === 0) continue;

    try {
      const collection = database.collections.get(tableName);
      if (!collection) {
        console.warn(`[DB] Coleção ${tableName} não existe após reset`);
        continue;
      }

      await database.write(async () => {
        for (const raw of records) {
          // Prepara dados para create preservando ID
          const { id, created_at, updated_at, deleted_at, ...fields } = raw;
          
          await collection.create((record: any) => {
            // @ts-ignore - _raw é interno mas necessário para preservar ID
            record._raw.id = id;
            for (const [key, value] of Object.entries(fields)) {
              if (value !== undefined && value !== null) {
                // @ts-ignore
                record._raw[key] = value;
              }
            }
            // Preserva timestamps originais se existirem
            if (created_at) record._raw.created_at = created_at;
            if (updated_at) record._raw.updated_at = updated_at;
            if (deleted_at) record._raw.deleted_at = deleted_at;
          });
        }
      });
      console.log(`[DB] Restaurados ${records.length} registros em ${tableName}`);
    } catch (e) {
      console.error(`[DB] Erro ao restaurar ${tableName}:`, e);
    }
  }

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
