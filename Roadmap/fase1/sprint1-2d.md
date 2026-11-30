Estamos na Etapa 4 da Sprint 1.2 (Banco Local Offline-First com WatermelonDB).
Crie os dois arquivos de inicialização do banco separando as plataformas por extensão de arquivo para evitar erros de bundling no Expo Web / Vercel (`web.output: "single"`):

1. `database/index.web.ts` (Web / PWA via IndexedDB):
   - Importe `Database` de `@nozbe/watermelondb`, `LokiJSAdapter` de `@nozbe/watermelondb/adapters/lokijs`, `schema` de `./schema` e `modelClasses` de `./models`.
   - Instancie `LokiJSAdapter` com:
     - `schema`
     - `useWebWorker: false` (essencial para compatibilidade com Expo Web / Vercel)
     - `useIncrementalIndexedDB: true`
     - `dbName: 'manutcar_v3_db'`
     - `onQuotaExceededError` e `onSetUpError` logando no `console.error`
     - `extraIncrementalIDBOptions` com `onDidOverwrite` e `onversionchange: () => { if (typeof window !== 'undefined') window.location.reload(); }`
   - Exporte `export const database = new Database({ adapter, modelClasses });`.

2. `database/index.ts` (iOS & Android nativo via SQLite):
   - Importe `Database` de `@nozbe/watermelondb`, `SQLiteAdapter` de `@nozbe/watermelondb/adapters/sqlite`, `schema` de `./schema` e `modelClasses` de `./models`.
   - Instancie `SQLiteAdapter` com:
     - `schema`
     - `dbName: 'manutcar_v3'`
     - `jsi: true`
     - `onSetUpError` logando no `console.error`
   - Exporte `export const database = new Database({ adapter, modelClasses });`.

Não altere `database/schema.ts` nem `database/models/index.ts`.
