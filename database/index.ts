import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';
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

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  dbName: 'manutcar_v3',
  jsi: true,
  onSetUpError: (error: unknown) => console.error('Setup error:', error),
});

export const database = new Database({
  adapter,
  modelClasses: [Vehicle, FuelRecord, MaintenanceRecord, DailyEarning],
});
