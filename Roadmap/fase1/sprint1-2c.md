Estamos na Etapa 3 da Sprint 1.2 (Banco Local Offline-First com WatermelonDB).
Com base estrita nas colunas definidas em `database/schema.ts`, crie os 3 Models tipados em TypeScript strict e o arquivo barril `index.ts` dentro de `database/models/`:

1. `database/models/Vehicle.ts`:
   - `static table = 'vehicles'`
   - `static associations: Associations` com `fuel_records` (`has_many`, `foreignKey: 'vehicle_id'`) e `maintenance_records` (`has_many`, `foreignKey: 'vehicle_id'`).
   - Decorators `@field`, `@date`, `@readonly`, `@children` mapeando exatamente todas as colunas da tabela `vehicles` para propriedades em camelCase (`userId`, `name`, `brand`, `model`, `year`, `plate`, `currentOdometer`, `fuelType`, `deletedAt`, `@readonly @date('created_at') createdAt!: Date`, `@date('updated_at') updatedAt!: Date`).

2. `database/models/FuelRecord.ts`:
   - `static table = 'fuel_records'`
   - `static associations: Associations` com `vehicles` (`belongs_to`, `key: 'vehicle_id'`).
   - Decorators mapeando exatamente as colunas de `fuel_records` para camelCase (`userId`, `vehicleId`, `@date('date') date!: Date`, `odometer`, `liters`, `pricePerLiter`, `totalCost`, `fuelType`, `isFullTank`, `stationName`, `notes`, `deletedAt`, `@readonly @date('created_at') createdAt!: Date`, `@date('updated_at') updatedAt!: Date`) + `@relation('vehicles', 'vehicle_id') vehicle!: Relation<Vehicle>`.

3. `database/models/MaintenanceRecord.ts`:
   - `static table = 'maintenance_records'`
   - `static associations: Associations` com `vehicles` (`belongs_to`, `key: 'vehicle_id'`).
   - Decorators mapeando exatamente as colunas de `maintenance_records` para camelCase (`userId`, `vehicleId`, `@date('date') date!: Date`, `odometer`, `serviceType`, `description`, `cost`, `workshopName`, `nextDueOdometer`, `nextDueDate`, `notes`, `deletedAt`, `@readonly @date('created_at') createdAt!: Date`, `@date('updated_at') updatedAt!: Date`) + `@relation('vehicles', 'vehicle_id') vehicle!: Relation<Vehicle>`.

4. `database/models/index.ts`:
   - Exporte `export const modelClasses = [Vehicle, FuelRecord, MaintenanceRecord];` e re-exporte cada classe (`export { Vehicle, FuelRecord, MaintenanceRecord };`).

Não altere `database/schema.ts`.
