// Reminders on every platform, planned by reminderPlan.ts:
// - iOS/Android: one-time OS notifications for each upcoming reminder, so
//   they arrive with the app closed and skip days with nothing left to do.
// - Website: web push from the server (webPush.ts), also with the tab closed.
// - Desktop: the app keeps running in the background after its window is
//   closed (desktop/main.cjs), and times reminders itself.
// - Any other browser: timed in-app while Streaks is open.

import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { addDays, fromKey } from './dates';
import { desktop } from './desktop';
import { horizonDays, messageFor, occurrences, quietDates, rulesFor, SUMMARY, type SummarySetting } from './reminderPlan';
import type { Habit } from './types';
import { needsHomeScreen, onPushNavigate, syncWebPush, webPushAvailable } from './webPush';

const native = Platform.OS === 'ios' || Platform.OS === 'android';
const browserNotifications = Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window;

export type ReminderMode = 'native' | 'desktop' | 'push' | 'while-open' | 'none';

export const reminderMode: ReminderMode = native
  ? 'native'
  : desktop
    ? 'desktop'
    : webPushAvailable
      ? 'push'
      : browserNotifications
        ? 'while-open'
        : 'none';

export const remindersSupported = reminderMode !== 'none';
export { needsHomeScreen };

const CHANNEL = 'daily-reminder';
/** How late an in-app reminder may still be shown, e.g. after the computer wakes from sleep. */
const GRACE_MS = 30 * 60_000;

if (native) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/** Asks for permission if needed. Returns whether notifications may be shown. */
export async function ensurePermission(): Promise<boolean> {
  if (browserNotifications) {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
  }
  if (!native) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Reminders',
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

/** Phones: replaces every scheduled notification with the upcoming plan. */
async function scheduleNative(habits: Habit[], summary: SummarySetting, today: string): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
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

// Web push status, shown in Settings: 'off' (nothing to send), 'on' (the
// server has the reminders) or 'error' (it couldn't be reached; reminders
// fall back to arriving while Streaks is open).
export type PushStatus = 'off' | 'on' | 'error';
let pushStatus: PushStatus = 'off';
const listeners = new Set<() => void>();
function setPushStatus(next: PushStatus) {
  if (next === pushStatus) return;
  pushStatus = next;
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function usePushStatus(): PushStatus {
  return useSyncExternalStore(subscribe, () => pushStatus, () => pushStatus);
}

function open(url: string) {
  desktop?.show();
  if (typeof window !== 'undefined') window.focus();
  router.push(url as never);
}

const FIRED = 'streaks.reminders.fired';
function firedSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(FIRED) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Keeps reminders in step with habits and settings. Mount once, near the root.
 * `today` should change at midnight so the plan rolls forward. Pass null
 * for habits until saved data has loaded.
 */
export function useReminders(habits: Habit[] | null, summary: SummarySetting, today: string) {
  const [tick, setTick] = useState(0);
  const status = usePushStatus();

  // Phones and web push: hand the plan to the OS or the server, debounced so
  // a burst of taps sends one update.
  useEffect(() => {
    if (!habits || (reminderMode !== 'native' && reminderMode !== 'push')) return;
    const timer = setTimeout(() => {
      if (reminderMode === 'native') {
        scheduleNative(habits, summary, today).catch(() => {});
        return;
      }
      const names = Object.fromEntries(habits.map((h) => [h.id, h.name]));
      const todaySummary = occurrences(habits, { ...summary, enabled: true }, today, 1).find((o) => o.key === SUMMARY);
      syncWebPush(rulesFor(habits, summary), quietDates(habits, summary, today, 14), {
        names,
        summary: { date: today, body: todaySummary ? messageFor(todaySummary).body : '' },
      })
        .then((on) => setPushStatus(on ? 'on' : 'off'))
        .catch((error) => {
          console.warn('Web push reminders unavailable; falling back to in-app reminders.', error);
          setPushStatus('error');
        });
    }, 800);
    return () => clearTimeout(timer);
  }, [habits, summary, today]);

  // Desktop, browsers without push, and web push when the server is out of
  // reach: time reminders in-app.
  const inApp =
    reminderMode === 'desktop' || reminderMode === 'while-open' || (reminderMode === 'push' && status === 'error');
  useEffect(() => {
    if (!habits || !inApp || Notification.permission !== 'granted') return;
    const now = Date.now();
    const plan = occurrences(habits, summary, addDays(today, -1), 3).map((o) => ({ o, time: at(o.date, o.hour, o.minute).getTime() }));
    const fired = firedSet();

    for (const { o, time } of plan) {
      const id = `${o.key}|${o.date}`;
      if (time > now || now - time > GRACE_MS || fired.has(id)) continue;
      fired.add(id);
      const { title, body, url } = messageFor(o);
      const n = new Notification(title, { body, tag: `${o.key}-${o.date}`, icon: '/icon-192.png' });
      n.onclick = () => open(url);
    }
    // Remember only recent ones.
    const cutoff = addDays(today, -2);
    localStorage.setItem(FIRED, JSON.stringify([...fired].filter((id) => id.split('|')[1] >= cutoff)));

    // Wake for the next one, or at least hourly so sleep and clock changes can't push it far off.
    const next = plan.find(({ time }) => time > now);
    const wait = Math.min(next ? next.time - now : Infinity, 3_600_000);
    const timer = setTimeout(() => setTick((t) => t + 1), Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [inApp, habits, summary, today, tick]);

  // Tapping a reminder opens the right screen.
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (reminderMode === 'push') return onPushNavigate(open);
    if (!native) return;
    const go = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const { identifier, content } = response.notification.request;
      const url = content.data?.url;
      if (typeof url !== 'string' || handled.current === identifier) return;
      handled.current = identifier;
      open(url);
    };
    Notifications.getLastNotificationResponseAsync().then(go).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, []);
}
