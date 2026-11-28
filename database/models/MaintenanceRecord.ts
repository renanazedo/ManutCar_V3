import { Model } from '@nozbe/watermelondb';
import { field, date, text } from '@nozbe/watermelondb/decorators';

export default class MaintenanceRecord extends Model {
  static table = 'maintenance_records';

  @text('user_id') userId!: string;
  @text('vehicle_id') vehicleId!: string;
  @date('date') date!: Date;
  @field('odometer') odometer!: number;
  @text('service_type') serviceType!: string;
  @text('description') description!: string;
  @field('cost') cost!: number;
  @text('workshop_name') workshopName!: string;
  @field('next_due_odometer') nextDueOdometer!: number;
  @date('next_due_date') nextDueDate!: Date;
  @text('notes') notes!: string;
  @date('created_at') createdAt!: Date;
  @date('updated_at') updatedAt!: Date;
  @date('deleted_at') deletedAt?: Date;
}
