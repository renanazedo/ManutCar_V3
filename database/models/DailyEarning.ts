import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly, children } from '@nozbe/watermelondb/decorators';
import { Associations } from '@nozbe/watermelondb/Model';

export default class DailyEarning extends Model {
  static table = 'daily_earnings';

  static associations: Associations = {
    vehicles: { type: 'belongs_to', key: 'vehicle_id' },
  };

  @text('user_id') userId!: string;
  @text('vehicle_id') vehicleId!: string;
  @text('platform') platform!: string;
  @field('amount') amount!: number;
  @field('km_driven') kmDriven!: number;
  @date('date') date!: Date;
  @text('notes') notes!: string;
  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;
  @date('deleted_at') deletedAt?: Date;
}
