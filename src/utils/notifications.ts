import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export interface ScheduleDocumentReminderParams {
  title: string;
  body: string;
  dueDate: Date;
}

if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Silenciosamente ignora erro de configuração do handler
  }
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

function createDateTrigger(date: Date): Notifications.DateTriggerInput {
  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
  };
}

function setToMorning(date: Date): Date {
  const result = new Date(date);
  result.setHours(9, 0, 0, 0);
  return result;
}

export async function scheduleDocumentReminder(params: ScheduleDocumentReminderParams): Promise<void> {
  if (Platform.OS === 'web') return;

  try {
    const { title, body, dueDate } = params;

    if (!(dueDate instanceof Date) || isNaN(dueDate.getTime())) return;

    const hasPermission = await requestPermissionIfNeeded();
    if (!hasPermission) return;

    const now = new Date();
    const dueTime = dueDate.getTime();

    const sevenDaysBefore = setToMorning(new Date(dueTime - 7 * 24 * 60 * 60 * 1000));
    const oneDayBefore = setToMorning(new Date(dueTime - 1 * 24 * 60 * 60 * 1000));

    const notificationsToSchedule: Array<{ trigger: Notifications.DateTriggerInput; identifier: string }> = [];

    if (isValidFutureDate(sevenDaysBefore) && sevenDaysBefore > now) {
      notificationsToSchedule.push({
        trigger: createDateTrigger(sevenDaysBefore),
        identifier: `doc-reminder-7d-${dueTime}`,
      });
    }

    if (isValidFutureDate(oneDayBefore) && oneDayBefore > now) {
      notificationsToSchedule.push({
        trigger: createDateTrigger(oneDayBefore),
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
