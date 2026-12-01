import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface ScheduleDocumentReminderParams {
  title: string;
  body: string;
  dueDate: Date;
}

const WEB_DAILY_NOTIF_STORAGE_KEY = '@manutcar_last_web_notif_date_daily';
const WEB_DOCUMENT_REMINDERS_KEY = '@manutcar_document_reminders_v1';
const REMINDER_OFFSETS_DAYS = [7, 5, 2, 1, 0] as const;
const MAX_TIMEOUT_MS = 2_147_000_000;

interface PendingDocumentReminder {
  id: string;
  title: string;
  body: string;
  dueAt: number;
  triggerAt: number;
  daysBefore: number;
}

let schedulerTimer: ReturnType<typeof setTimeout> | null = null;
let schedulerRunning = false;

function getTodayString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function isSameLocalDay(firstTimestamp: number, secondTimestamp: number): boolean {
  const first = new Date(firstTimestamp);
  const second = new Date(secondTimestamp);
  return first.getFullYear() === second.getFullYear()
    && first.getMonth() === second.getMonth()
    && first.getDate() === second.getDate();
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

export async function requestDocumentReminderPermission(): Promise<boolean> {
  if (!isWebWithNotificationSupport()) return false;
  if (window.Notification.permission === 'granted') return true;
  if (window.Notification.permission === 'denied') return false;
  return (await requestWebNotificationPermission()) === 'granted';
}

async function loadPendingDocumentReminders(): Promise<PendingDocumentReminder[]> {
  const stored = await AsyncStorage.getItem(WEB_DOCUMENT_REMINDERS_KEY);
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) {
    throw new Error('Lista persistida de lembretes de documentos inválida');
  }
  return parsed as PendingDocumentReminder[];
}

async function persistPendingDocumentReminders(reminders: PendingDocumentReminder[]): Promise<void> {
  await AsyncStorage.setItem(WEB_DOCUMENT_REMINDERS_KEY, JSON.stringify(reminders));
}

async function processPendingDocumentReminders(): Promise<void> {
  if (!isWebWithNotificationSupport() || schedulerRunning) return;
  schedulerRunning = true;
  try {
    const now = Date.now();
    const pending = await loadPendingDocumentReminders();
    const remaining: PendingDocumentReminder[] = [];

    for (const reminder of pending) {
      if (reminder.triggerAt > now) {
        remaining.push(reminder);
        continue;
      }

      if (isSameLocalDay(reminder.triggerAt, now) && window.Notification.permission === 'granted') {
        const when = reminder.daysBefore === 0
          ? 'vence hoje'
          : `vence em ${reminder.daysBefore} dia${reminder.daysBefore === 1 ? '' : 's'}`;
        new window.Notification(reminder.title, {
          body: `${reminder.body} — ${when}`,
          icon: '/icon-192.png',
        });
      }
    }

    await persistPendingDocumentReminders(remaining);
  } finally {
    schedulerRunning = false;
  }
}

function armDocumentReminderScheduler(): void {
  if (!isWebWithNotificationSupport()) return;
  if (schedulerTimer) clearTimeout(schedulerTimer);
  void loadPendingDocumentReminders().then((pending) => {
    if (pending.length === 0) return;
    const nextTriggerAt = Math.min(...pending.map(reminder => reminder.triggerAt));
    const delay = Math.min(Math.max(0, nextTriggerAt - Date.now()), MAX_TIMEOUT_MS);
    schedulerTimer = setTimeout(async () => {
      try {
        await processPendingDocumentReminders();
      } catch (error) {
        console.error('[Notifications] Falha ao processar lembretes pendentes:', error);
      }
      armDocumentReminderScheduler();
    }, delay);
  }).catch((error) => {
    console.error('[Notifications] Falha ao carregar lembretes pendentes:', error);
  });
}

export function startDocumentReminderScheduler(): void {
  armDocumentReminderScheduler();
}

export async function scheduleDocumentReminder(params: ScheduleDocumentReminderParams): Promise<void> {
  if (!isWebWithNotificationSupport() || window.Notification.permission !== 'granted') return;

  const dueAt = params.dueDate.getTime();
  if (!Number.isFinite(dueAt)) throw new Error('Data de vencimento inválida para agendar notificação');
  const now = Date.now();
  const existing = await loadPendingDocumentReminders();
  const ids = new Set(existing.map(reminder => reminder.id));

  for (const daysBefore of REMINDER_OFFSETS_DAYS) {
    const triggerAt = dueAt - daysBefore * 24 * 60 * 60 * 1000;
    if (triggerAt <= now) continue;

    const id = `${encodeURIComponent(params.title)}|${encodeURIComponent(params.body)}|${dueAt}|${daysBefore}`;
    if (ids.has(id)) continue;
    existing.push({
      id,
      title: params.title,
      body: params.body,
      dueAt,
      triggerAt,
      daysBefore,
    });
    ids.add(id);
  }

  await persistPendingDocumentReminders(existing);
  armDocumentReminderScheduler();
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

    const alreadyNotified = (await AsyncStorage.getItem(WEB_DAILY_NOTIF_STORAGE_KEY)) === getTodayString();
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
      await AsyncStorage.setItem(WEB_DAILY_NOTIF_STORAGE_KEY, getTodayString());
    }
  } catch {
    // Silenciosamente ignora erros
  }
}
