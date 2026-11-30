Corrija todos os erros do TypeScript (`npx tsc --noEmit`) nos 5 arquivos carregados:

1. Em `database/index.ts`:
   - Troque `import { SQLiteAdapter }` por default import: `import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';`
   - Troque `import schema` por named import: `import { schema } from './schema';`
   - Tipar o callback: `onSetUpError: (error: unknown) => console.error('Setup error:', error),`

2. Em `database/index.web.ts`:
   - Troque `import { LokiJSAdapter }` por default import: `import LokiJSAdapter from '@nozbe/watermelondb/adapters/lokijs';`
   - Troque `import schema` por named import: `import { schema } from './schema';`
   - Tipar os callbacks: `onQuotaExceededError: (error: unknown) => ...` e `onSetUpError: (error: unknown) => ...`

3. Em `database/models/Vehicle.ts`:
   - Remova `Associations` de `@nozbe/watermelondb/decorators` e importe `Associations` de `@nozbe/watermelondb/Model` (`import { Associations } from '@nozbe/watermelondb/Model';`).
   - Mantenha todas as propriedades e decorators existentes intactos.

4. Em `database/models/FuelRecord.ts`:
   - Remova `Associations` de `@nozbe/watermelondb/decorators` e importe `readonly` de `@nozbe/watermelondb/decorators`.
   - Importe `Relation` de `@nozbe/watermelondb` e `Associations` de `@nozbe/watermelondb/Model`.
   - Mantenha todas as propriedades e decorators existentes intactos.

5. Em `database/models/MaintenanceRecord.ts`:
   - Remova `Associations` de `@nozbe/watermelondb/decorators` e importe `readonly` de `@nozbe/watermelondb/decorators`.
   - Importe `Relation` de `@nozbe/watermelondb` e `Associations` de `@nozbe/watermelondb/Model`.
   - Mantenha todas as propriedades e decorators existentes intactos.
