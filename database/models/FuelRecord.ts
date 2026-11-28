import { Model } from '@nozbe/watermelondb';
import { field, date, text } from '@nozbe/watermelondb/decorators';

export default class FuelRecord extends Model {
  static table = 'fuel_records';

  @text('user_id') userId!: string;
  @text('vehicle_id') vehicleId!: string;
  @date('date') date!: Date;
  @field('odometer') odometer!: number;
  @field('liters') liters!: number;
  @field('price_per_liter') pricePerLiter!: number;
  @field('total_cost') totalCost!: number;
  @text('fuel_type') fuelType!: string;
  @field('is_full_tank') isFullTank!: boolean;
  @text('station_name') stationName!: string;
  @text('notes') notes!: string;
  @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
  @date('deleted_at') deletedAt?: Date;
}
