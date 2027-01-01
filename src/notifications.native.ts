// iOS/Android notifications. Web uses notifications.ts instead: loading
// expo-notifications there registers listeners that don't work in a browser.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { doneEntryOf, DONE_ACTION } from './reminderAction';
import { fromKey } from './dates';
import { addDone } from './doneStore';
import { doneCategory, doneLabels, horizonDays, messageFor, occurrences, rulesFor, type DoneCategory, type SummarySetting } from './reminderPlan';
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

// The "Done" / "+1" buttons on a habit's own reminder. Registered again when
// the label's language changes. The button works without opening the app.
let registeredLabels = '';
async function registerCategories(): Promise<void> {
  const labels = doneLabels();
  const key = JSON.stringify(labels);
  if (key === registeredLabels) return;
  await Promise.all(
    (Object.keys(labels) as DoneCategory[]).map((id) =>
      Notifications.setNotificationCategoryAsync(id, [
        { identifier: DONE_ACTION, buttonTitle: labels[id], options: { opensAppToForeground: false } },
      ]),
    ),
  );
  registeredLabels = key;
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
  await registerCategories().catch(() => {});
  const byId = new Map(habits.map((h) => [h.id, h]));
  const now = Date.now();
  for (const o of occurrences(habits, summary, today, horizonDays(rules.length))) {
    const date = at(o.date, o.hour, o.minute);
    if (date.getTime() <= now) continue;
    const { title, body, url } = messageFor(o);
    const habit = o.habitId ? byId.get(o.habitId) : undefined;
    await Notifications.scheduleNotificationAsync({
      content: habit
        ? { title, body, data: { url, habitId: habit.id, date: o.date }, categoryIdentifier: doneCategory(habit) }
        : { title, body, data: { url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
  }
}

/**
 * Handles taps on notifications, including the one that launched the app:
 * the notification itself opens its screen; "Done" queues the habit to be
 * ticked off (see doneStore) and calls `done` so the app applies it now.
 */
export function onNotificationResponse(open: (url: string) => void, done: () => void): () => void {
  const seen = new Set<string>();
  const handle = async (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const { identifier, content } = response.notification.request;
    if (seen.has(identifier + response.actionIdentifier)) return;
    seen.add(identifier + response.actionIdentifier);
    // Handled now, so a later launch doesn't act on it again.
    Notifications.clearLastNotificationResponseAsync().catch(() => {});
    const entry = doneEntryOf(response);
    if (entry) {
      await addDone(entry);
      Notifications.dismissNotificationAsync(identifier).catch(() => {});
      done();
      return;
    }
    const url = content.data?.url;
    if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && typeof url === 'string') open(url);
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    handle(r).catch(() => {});
  });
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

/** A notification right now, to check they arrive. */
export async function showNativeNow(title: string, body: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({ content: { title, body, data: { url: '/settings' } }, trigger: null });
}
