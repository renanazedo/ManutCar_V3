import { schemaMigrations } from '@nozbe/watermelondb/Schema/migrations';
import { createTable } from '@nozbe/watermelondb/Schema/migrations';

export const migrations = schemaMigrations({
  migrations: [
    {
      toVersion: 2,
      steps: [
        createTable({
          name: 'daily_earnings',
          columns: [
            { name: 'user_id', type: 'string', isIndexed: true },
            { name: 'vehicle_id', type: 'string', isIndexed: true },
            { name: 'platform', type: 'string' },
            { name: 'amount', type: 'number' },
            { name: 'km_driven', type: 'number', isOptional: true },
            { name: 'date', type: 'number' },
            { name: 'notes', type: 'string', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
            { name: 'deleted_at', type: 'number', isOptional: true },
          ],
        }),
      ],
    },
    {
      toVersion: 3,
      steps: [
        createTable({
          name: 'daily_earnings',
          columns: [
            { name: 'user_id', type: 'string', isIndexed: true },
            { name: 'vehicle_id', type: 'string', isIndexed: true },
            { name: 'platform', type: 'string' },
            { name: 'amount', type: 'number' },
            { name: 'km_driven', type: 'number', isOptional: true },
            { name: 'date', type: 'number' },
            { name: 'notes', type: 'string', isOptional: true },
            { name: 'created_at', type: 'number' },
            { name: 'updated_at', type: 'number' },
            { name: 'deleted_at', type: 'number', isOptional: true },
          ],
        }),
      ],
    },
  ],
});
