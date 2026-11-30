Estamos na Etapa 2 da Sprint 1.2 (Banco Local Offline-First com WatermelonDB).
Crie o arquivo `database/schema.ts` definindo o `appSchema` (version: 1) do WatermelonDB espelhando as tabelas do Supabase (`vehicles`, `fuel_records` e `maintenance_records`).

Regras estritas:
- Importe `appSchema` e `tableSchema` de `@nozbe/watermelondb`.
- Exporte `export const schema = appSchema({ version: 1, tables: [...] })`.
- Não declare a coluna `id` (o WatermelonDB já gerencia internamente).
- Todas as datas e timestamps devem ser do tipo `'number'`.
- Inclua em todas as tabelas: `user_id` (`string`, `isIndexed: true`), `created_at` (`number`), `updated_at` (`number`) e `deleted_at` (`number`, `isOptional: true`).

Definição exata das tabelas:
1. `vehicles`:
   - `user_id` (string, isIndexed: true)
   - `name` (string)
   - `brand` (string, isOptional: true)
   - `model` (string, isOptional: true)
   - `year` (number, isOptional: true)
   - `plate` (string, isOptional: true)
   - `current_odometer` (number)
   - `fuel_type` (string, isOptional: true)
   - `created_at` (number), `updated_at` (number), `deleted_at` (number, isOptional: true)

2. `fuel_records`:
   - `user_id` (string, isIndexed: true)
   - `vehicle_id` (string, isIndexed: true)
   - `date` (number)
   - `odometer` (number)
   - `liters` (number)
   - `price_per_liter` (number)
   - `total_cost` (number)
   - `fuel_type` (string)
   - `is_full_tank` (boolean)
   - `station_name` (string, isOptional: true)
   - `notes` (string, isOptional: true)
   - `created_at` (number), `updated_at` (number), `deleted_at` (number, isOptional: true)

3. `maintenance_records`:
   - `user_id` (string, isIndexed: true)
   - `vehicle_id` (string, isIndexed: true)
   - `date` (number)
   - `odometer` (number)
   - `service_type` (string)
   - `description` (string, isOptional: true)
   - `cost` (number)
   - `workshop_name` (string, isOptional: true)
   - `next_due_odometer` (number, isOptional: true)
   - `next_due_date` (number, isOptional: true)
   - `notes` (string, isOptional: true)
   - `created_at` (number), `updated_at` (number), `deleted_at` (number, isOptional: true)

Crie apenas o arquivo `database/schema.ts`.
