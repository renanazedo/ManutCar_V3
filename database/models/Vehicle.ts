import { Model } from '@nozbe/watermelondb';
import { field, date, readonly, text } from '@nozbe/watermelondb/decorators';

export default class Vehicle extends Model {
  static table = 'vehicles';

  @text('user_id') userId!: string;
  @text('name') name!: string;
  @text('brand') brand!: string;
  @text('model') model!: string;
  @field('year') year!: number;
  @text('plate') plate!: string;
  @field('current_odometer') currentOdometer!: number;
  @text('fuel_type') fuelType!: string;
  @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
  @date('deleted_at') deletedAt?: Date;
}
