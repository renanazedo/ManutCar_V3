import { Model } from '@nozbe/watermelondb';
import { field, date, readonly, text, children } from '@nozbe/watermelondb/decorators';
import { Associations } from '@nozbe/watermelondb/Model';
import FuelRecord from './FuelRecord';
import MaintenanceRecord from './MaintenanceRecord';

export default class Vehicle extends Model {
  static table = 'vehicles';

  static associations: Associations = {
    fuel_records: { type: 'has_many', foreignKey: 'vehicle_id' },
    maintenance_records: { type: 'has_many', foreignKey: 'vehicle_id' },
  };

  @text('user_id') userId!: string;
  @text('name') name!: string;
  @text('brand') brand!: string;
  @text('model') model!: string;
  @field('year') year!: number;
  @text('plate') plate!: string;
  @field('current_odometer') currentOdometer!: number;
  @text('fuel_type') fuelType!: string;
  @field('fipe_value') fipeValue?: number | null;
  @field('fipe_source') fipeSource?: string | null;
  @field('fipe_updated_at') fipeUpdatedAt?: number | null;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
  @date('deleted_at') deletedAt?: Date;

  @children('fuel_records') fuelRecords!: FuelRecord[];
  @children('maintenance_records') maintenanceRecords!: MaintenanceRecord[];
}
