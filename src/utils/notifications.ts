import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ScheduleDocumentReminderParams {
  title: string;
  body: string;
  dueDate: Date;
}

const WEB_NOTIF_STORAGE_KEY = '@manutcar_last_web_notif_date';

function getTodayString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

async function hasNotifiedToday(): Promise<boolean> {
  try {
    const stored = await AsyncStorage.getItem(WEB_NOTIF_STORAGE_KEY);
    return stored === getTodayString();
  } catch {
    return false;
  }
}

async function markNotifiedToday(): Promise<void> {
  try {
    await AsyncStorage.setItem(WEB_NOTIF_STORAGE_KEY, getTodayString());
  } catch {
    // Silenciosamente ignora erros de storage
  }
}

function isWebWithNotificationSupport(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    'Notification' in window
  );
}

async function requestWebNotificationPermission(): Promise<NotificationPermission> {
  if (!isWebWithNotificationSupport()) return 'denied';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export async function scheduleDocumentReminder(params: ScheduleDocumentReminderParams): Promise<void> {
  try {
    if (isWebWithNotificationSupport()) {
      const { title, body, dueDate } = params;
      const now = Date.now();
      const dueTime = dueDate.getTime();
      const sevenDaysBefore = dueTime - 7 * 24 * 60 * 60 * 1000;
      const oneDayBefore = dueTime - 1 * 24 * 60 * 60 * 1000;

      const scheduleIfFuture = async (triggerTime: number, suffix: string) => {
        if (triggerTime <= now) return;
        const delay = triggerTime - now;
        setTimeout(async () => {
          try {
            const alreadyNotified = await hasNotifiedToday();
            if (alreadyNotified) return;

            const permission = window.Notification.permission;
            if (permission === 'default') {
              const granted = await requestWebNotificationPermission();
              if (granted !== 'granted') return;
            } else if (permission !== 'granted') {
              return;
            }

            new window.Notification('ManutCar V3', {
              title,
              body,
              icon: '/icon-192.png',
            });
            await markNotifiedToday();
          } catch {
            // Silenciosamente ignora erros de notificação
          }
        }, delay);
      };

      await scheduleIfFuture(sevenDaysBefore, '7d');
      await scheduleIfFuture(oneDayBefore, '1d');
    }
    // No native (iOS/Android): expo-notifications não é importado estaticamente para não quebrar build web.
    // A funcionalidade nativa deve ser implementada via dynamic import se necessário.
  } catch {
    // Silenciosamente ignora erros gerais
  }
}

export async function scheduleFuelReminder(): Promise<void> {
  try {
    // Placeholder para lembrete de abastecimento (ex: rodízio, km médio)
    // No web: poderia agendar notificação baseada em lógica de consumo
    // No native: usaria expo-notifications via dynamic import
  } catch {
    // Silenciosamente ignora
  }
}

export async function checkAndNotifyWebPWA(params: {
  hasFuelToday: boolean;
  urgentAlertsCount: number;
}): Promise<void> {
  try {
    if (!isWebWithNotificationSupport()) return;

    const { hasFuelToday, urgentAlertsCount } = params;
    if (hasFuelToday && urgentAlertsCount === 0) return;

    const alreadyNotified = await hasNotifiedToday();
    if (alreadyNotified) return;

    let permission = window.Notification.permission;
    if (permission === 'default') {
      permission = await requestWebNotificationPermission();
    }
    if (permission !== 'granted') return;

    let body = '';
    if (!hasFuelToday) {
      body = 'Você não registrou abastecimento hoje. Lembre-se de anotar para manter o controle preciso.';
    } else if (urgentAlertsCount > 0) {
      body = `Você tem ${urgentAlertsCount} alerta${urgentAlertsCount > 1 ? 's' : ''} urgente${urgentAlertsCount > 1 ? 's' : ''} de manutenção/documento.`;
    }

    if (body) {
      new window.Notification('ManutCar V3', {
        body,
        icon: '/icon-192.png',
      });
      await markNotifiedToday();
    }
  } catch {
    // Silenciosamente ignora erros
  }
}
