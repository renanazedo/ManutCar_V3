import { Database } from '@nozbe/watermelondb';
import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';
import { schema } from './schema';
import { modelClasses } from './models';

const adapter = new LokiJSAdapter({
  schema,
  useWebWorker: false,
  useIncrementalIndexedDB: true,
  dbName: 'manutcar_v3_db',
  onQuotaExceededError: (error: unknown) => console.error('Quota exceeded:', error),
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
  modelClasses,
});
