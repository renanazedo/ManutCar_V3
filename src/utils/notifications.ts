import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export interface ScheduleDocumentReminderParams {
  title: string;
  body: string;
  dueDate: Date;
}

async function requestPermissionIfNeeded(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === 'granted';
  } catch {
    return false;
  }
}

function isValidFutureDate(date: Date): boolean {
  if (!(date instanceof Date) || isNaN(date.getTime())) return false;
  if (date.getFullYear() < 2000) return false;
  return date.getTime() > Date.now();
}

function createTrigger(secondsFromNow: number): Notifications.TimeIntervalTriggerInput {
  return {
    type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
    seconds: Math.max(1, Math.floor(secondsFromNow)),
    repeats: false,
  };
}

export async function scheduleDocumentReminder(params: ScheduleDocumentReminderParams): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const hasPermission = await requestPermissionIfNeeded();
    if (!hasPermission) return;

    const { title, body, dueDate } = params;

    if (!isValidFutureDate(dueDate)) return;

    const now = Date.now();
    const dueTime = dueDate.getTime();

    const sevenDaysBefore = new Date(dueTime - 7 * 24 * 60 * 60 * 1000);
    const oneDayBefore = new Date(dueTime - 1 * 24 * 60 * 60 * 1000);

    const notificationsToSchedule: Array<{ trigger: Notifications.TimeIntervalTriggerInput; identifier: string }> = [];

    if (isValidFutureDate(sevenDaysBefore) && sevenDaysBefore.getTime() > now) {
      const seconds = Math.floor((sevenDaysBefore.getTime() - now) / 1000);
      notificationsToSchedule.push({
        trigger: createTrigger(seconds),
        identifier: `doc-reminder-7d-${dueTime}`,
      });
    }

    if (isValidFutureDate(oneDayBefore) && oneDayBefore.getTime() > now) {
      const seconds = Math.floor((oneDayBefore.getTime() - now) / 1000);
      notificationsToSchedule.push({
        trigger: createTrigger(seconds),
        identifier: `doc-reminder-1d-${dueTime}`,
      });
    }

    for (const notification of notificationsToSchedule) {
      try {
        await Notifications.scheduleNotificationAsync({
          content: {
            title,
            body,
            sound: 'default',
            priority: Notifications.AndroidNotificationPriority.HIGH,
          },
          trigger: notification.trigger,
          identifier: notification.identifier,
        });
      } catch {
        // Ignora erro individual de agendamento
      }
    }
  } catch {
    // Silenciosamente ignora erros gerais de notificação
  }
}

export async function cancelDocumentReminders(dueDate: Date): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const dueTime = dueDate.getTime();
    await Notifications.cancelScheduledNotificationAsync(`doc-reminder-7d-${dueTime}`);
    await Notifications.cancelScheduledNotificationAsync(`doc-reminder-1d-${dueTime}`);
  } catch {
    // Silenciosamente ignora erros de cancelamento
  }
}
