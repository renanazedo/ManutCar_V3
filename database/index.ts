import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';
import { schema } from './schema';
import { modelClasses } from './models';

const adapter = new SQLiteAdapter({
  schema,
  dbName: 'manutcar_v3',
  jsi: true,
  onSetUpError: (error: unknown) => console.error('Setup error:', error),
});

export const database = new Database({
  adapter,
  modelClasses,
});
