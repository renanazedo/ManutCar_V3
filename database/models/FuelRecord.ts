import { Model } from '@nozbe/watermelondb';
import { field, date, text, readonly, relation } from '@nozbe/watermelondb/decorators';
import { Relation } from '@nozbe/watermelondb';
import { Associations } from '@nozbe/watermelondb/Model';
import Vehicle from './Vehicle';

export default class FuelRecord extends Model {
  static table = 'fuel_records';

  static associations: Associations = {
    vehicles: { type: 'belongs_to', key: 'vehicle_id' },
  };

  @text('user_id') userId!: string;
  @text('vehicle_id') vehicleId!: string;
  @date('date') date!: Date;
  @field('odometer') odometer!: number;
  @field('liters') liters!: number;
  @field('price_per_liter') pricePerLiter!: number;
  @field('total_cost') totalCost!: number;
  @text('fuel_type') fuelType!: string;
  @field('is_full_tank') isFullTank!: boolean;
  @text('station_name') stationName!: string | null;
  @text('notes') notes!: string;
  @readonly @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
  @date('deleted_at') deletedAt?: Date;

  @relation('vehicles', 'vehicle_id') vehicle!: Relation<Vehicle>;
}
