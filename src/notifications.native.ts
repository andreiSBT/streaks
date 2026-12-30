// iOS/Android notifications. Web uses notifications.ts instead: loading
// expo-notifications there registers listeners that don't work in a browser.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { fromKey } from './dates';
import { horizonDays, messageFor, occurrences, rulesFor, type SummarySetting } from './reminderPlan';
import type { Habit } from './types';
import { t } from './i18n';

const CHANNEL = 'daily-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Asks for permission if needed. Returns whether notifications may be shown. */
export async function ensureNativePermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: t('Reminders'),
      // Exported via a re-export the import plugin can't follow; tsc verifies it.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

function at(date: string, hour: number, minute: number): Date {
  const d = fromKey(date);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Cancels scheduled reminders, leaving a running timer's alert alone. */
async function cancelReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind !== 'timer')
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Replaces every scheduled reminder with the upcoming plan. */
export async function scheduleNative(habits: Habit[], summary: SummarySetting, today: string): Promise<void> {
  await cancelReminders();
  const rules = rulesFor(habits, summary);
  if (rules.length === 0 || !(await Notifications.getPermissionsAsync()).granted) return;
  const now = Date.now();
  for (const o of occurrences(habits, summary, today, horizonDays(rules.length))) {
    const date = at(o.date, o.hour, o.minute);
    if (date.getTime() <= now) continue;
    const { title, body, url } = messageFor(o);
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
  }
}

/** Calls `open` with the screen a tapped notification points to (including the one that launched the app). */
export function onNotificationOpen(open: (url: string) => void): () => void {
  let handled: string | null = null;
  const go = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const { identifier, content } = response.notification.request;
    const url = content.data?.url;
    if (typeof url !== 'string' || handled === identifier) return;
    handled = identifier;
    open(url);
  };
  Notifications.getLastNotificationResponseAsync().then(go).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}

/** An alert for when a habit timer ends, in case the app is in the background. Returns its id. */
export async function scheduleTimerAlert(date: Date, title: string, body: string, url: string): Promise<string | null> {
  if (!(await Notifications.getPermissionsAsync()).granted) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body, data: { url, kind: 'timer' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
  });
}

export async function cancelTimerAlert(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
}
