Estamos na Etapa 1 da Sprint 1.3 (Sincronização Offline-First entre WatermelonDB e Supabase).
Crie o arquivo `database/sync.ts` usando `synchronize` de `@nozbe/watermelondb/sync` e `supabase` de `@/lib/supabase`.

Regras estritas:
1. Exporte apenas `export async function syncDatabase(userId: string): Promise<void>`.
2. Use `synchronize({ database, pullChanges, pushChanges, migrationsEnabledAtVersion: 1 })` importando `database` de `./index`.
3. As tabelas sincronizadas são exatamente: `'vehicles'`, `'fuel_records'` e `'maintenance_records'`.
4. **Conversão de datas (essencial):**
   - No WatermelonDB, os campos `created_at`, `updated_at`, `deleted_at`, `date` e `next_due_date` são números (`timestamp` em ms).
   - No Supabase (PostgreSQL), essas colunas são `timestamptz` (string ISO 8601).
   - No `pullChanges({ lastPulledAt })`:
     - Busque no Supabase os registros do `userId` (se `lastPulledAt` existir e for > 0, filtre com `.gt('updated_at', new Date(lastPulledAt).toISOString())`).
     - Converta strings ISO dos campos de data para `new Date(val).getTime()` (ou `null` se vazio).
     - Separe cada tabela em:
       - `created`: registros onde `deleted_at` é nulo E (`!lastPulledAt` ou `created_at > lastPulledAt`).
       - `updated`: registros onde `deleted_at` é nulo E `lastPulledAt` existe E `created_at <= lastPulledAt`.
       - `deleted`: array contendo apenas os `id`s (strings) dos registros onde `deleted_at` não é nulo.
     - Retorne `{ changes, timestamp: Date.now() }`.
   - No `pushChanges({ changes })`:
     - Para cada tabela (`vehicles`, `fuel_records`, `maintenance_records`):
       - Junte `created` e `updated`. Se houver itens, remova `_status` e `_changed`, garanta `user_id: userId`, converta os campos de data (`created_at`, `updated_at`, `deleted_at`, `date`, `next_due_date`) de número (ms) para `new Date(ms).toISOString()` (mantendo `null` se ausente) e execute `await supabase.from(table).upsert(records)`.
       - Para `deleted` (array de IDs): se não estiver vazio, execute soft delete com `await supabase.from(table).update({ deleted_at: new Date().toISOString() }).in('id', deleted)`.
5. Lance o erro (`throw error`) caso qualquer consulta do Supabase retorne `error`.
6. Garanta tipagem TypeScript estrita (sem `any` implícito) para passar no `npx tsc --noEmit`.
