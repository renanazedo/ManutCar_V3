# Tarefa: Instalar e configurar WatermelonDB para suporte Offline-First

Prepare a camada de banco de dados local da Fase 1 utilizando WatermelonDB.

1. **Instalação**:
   - Instale `@nozbe/watermelondb` e `@nozbe/with-observables` (e verifique se algum plugin Babel adicional é necessário para decorators no `babel.config.js` sem quebrar o NativeWind v4).

2. **Schema (`database/schema.ts`)**:
   - Defina o schema com as tabelas previstas para o MVP:
     - `vehicles`: `name` (string), `brand` (string), `model` (string), `year` (number), `plate` (string, isOptional: true), `current_odometer` (number), `created_at` (number), `updated_at` (number).
     - `fuel_records`: `vehicle_id` (string, isIndexed: true), `date` (number), `odometer` (number), `liters` (number), `total_cost` (number), `fuel_type` (string), `is_full_tank` (boolean), `created_at` (number), `updated_at` (number).
     - `maintenance_records`: `vehicle_id` (string, isIndexed: true), `date` (number), `odometer` (number), `service_type` (string), `description` (string, isOptional: true), `cost` (number), `next_due_odometer` (number, isOptional: true), `created_at` (number), `updated_at` (number).

3. **Models e Instância (`database/models/` e `database/index.ts`)**:
   - Crie os models correspondentes estendendo `Model` do WatermelonDB com os decorators `@field`, `@date`, `@readonly` e relações `@relation`/`@children`.
   - Configure a instância do `Database` em `database/index.ts` com adapter adequado (SQLiteAdapter para native e LokiJSAdapter para web/PWA, garantindo compatibilidade total offline no navegador).

4. **Provider**:
   - Envolva a aplicação no `app/_layout.tsx` com o `DatabaseProvider` do WatermelonDB.
   - Rode `npm run typecheck` para garantir compatibilidade com TypeScript strict.
