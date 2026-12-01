import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface DocumentReminderItem {
  id: string;
  title: string;
  dueDate: Date;
}

interface StoredDocumentReminder {
  id: string;
  title: string;
  body: string;
  dueDate: number; // timestamp
}

const WEB_NOTIF_STORAGE_KEY = '@manutcar_notified_reminders';
const SCHEDULED_REMINDERS_KEY = '@manutcar_scheduled_reminders';

function getTodayLocalDateString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getDueDateLocalDateString(dueDate: Date): string {
  const d = new Date(dueDate);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDaysUntilDue(dueDate: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  const diffMs = due.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

async function getNotifiedMap(): Promise<Record<string, string>> {
  try {
    const stored = await AsyncStorage.getItem(WEB_NOTIF_STORAGE_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

async function saveNotifiedMap(map: Record<string, string>): Promise<void> {
  try {
    await AsyncStorage.setItem(WEB_NOTIF_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Silenciosamente ignora erros de storage
  }
}

async function cleanupStaleEntries(map: Record<string, string>, today: string): Promise<Record<string, string>> {
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(map)) {
    if (value === today) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

async function getScheduledReminders(): Promise<StoredDocumentReminder[]> {
  try {
    const stored = await AsyncStorage.getItem(SCHEDULED_REMINDERS_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveScheduledReminders(reminders: StoredDocumentReminder[]): Promise<void> {
  try {
    await AsyncStorage.setItem(SCHEDULED_REMINDERS_KEY, JSON.stringify(reminders));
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

async function ensurePermissionGranted(): Promise<boolean> {
  if (!isWebWithNotificationSupport()) return false;
  let permission = window.Notification.permission;
  if (permission === 'default') {
    permission = await requestWebNotificationPermission();
  }
  return permission === 'granted';
}

function fireNotification(title: string, body: string): void {
  if (!isWebWithNotificationSupport()) return;
  try {
    new window.Notification(title, {
      body,
      icon: '/icon-192.png',
    });
  } catch {
    // Silenciosamente ignora erros de notificação
  }
}

export async function scheduleDocumentReminder(params: {
  title: string;
  body: string;
  dueDate: Date;
}): Promise<void> {
  try {
    const reminders = await getScheduledReminders();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    reminders.push({
      id,
      title: params.title,
      body: params.body,
      dueDate: params.dueDate.getTime(),
    });
    await saveScheduledReminders(reminders);
  } catch {
    // Silenciosamente ignora erros
  }
}

export async function checkAndNotifyDocumentReminders(items: DocumentReminderItem[]): Promise<void> {
  try {
    if (!isWebWithNotificationSupport()) return;

    const hasPermission = await ensurePermissionGranted();
    if (!hasPermission) return;

    const today = getTodayLocalDateString();
    let notifiedMap = await getNotifiedMap();
    notifiedMap = await cleanupStaleEntries(notifiedMap, today);

    // Combinar itens passados com lembretes agendados armazenados
    const scheduledReminders = await getScheduledReminders();
    const allItems: DocumentReminderItem[] = [
      ...items,
      ...scheduledReminders.map((r) => ({
        id: r.id,
        title: r.title,
        dueDate: new Date(r.dueDate),
      })),
    ];

    for (const item of allItems) {
      const daysUntilDue = getDaysUntilDue(item.dueDate);
      if (daysUntilDue > 7) continue;

      const dueDateKey = getDueDateLocalDateString(item.dueDate);
      const mapKey = `${item.id}:${dueDateKey}`;

      if (notifiedMap[mapKey] === today) continue;

      const isOverdue = daysUntilDue < 0;
      const body = isOverdue
        ? `${item.title} estava vencido em ${dueDateKey.split('-').reverse().join('/')}.`
        : daysUntilDue === 0
          ? `${item.title} vence hoje.`
          : `${item.title} vence em ${daysUntilDue} dia${daysUntilDue > 1 ? 's' : ''}.`;

      fireNotification('ManutCar - Lembrete de Documento', body);
      notifiedMap[mapKey] = today;
    }

    await saveNotifiedMap(notifiedMap);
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

    const hasPermission = await ensurePermissionGranted();
    if (!hasPermission) return;

    const today = getTodayLocalDateString();
    let notifiedMap = await getNotifiedMap();
    notifiedMap = await cleanupStaleEntries(notifiedMap, today);

    const generalKey = `general:${today}`;
    if (notifiedMap[generalKey] === today) return;

    let body = '';
    if (!hasFuelToday) {
      body = 'Você não registrou abastecimento hoje. Lembre-se de anotar para manter o controle preciso.';
    } else if (urgentAlertsCount > 0) {
      body = `Você tem ${urgentAlertsCount} alerta${urgentAlertsCount > 1 ? 's' : ''} urgente${urgentAlertsCount > 1 ? 's' : ''} de manutenção/documento.`;
    }

    if (body) {
      fireNotification('ManutCar V3', body);
      notifiedMap[generalKey] = today;
      await saveNotifiedMap(notifiedMap);
    }
  } catch {
    // Silenciosamente ignora erros
  }
}
