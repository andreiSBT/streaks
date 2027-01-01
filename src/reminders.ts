// Reminders on every platform, planned by reminderPlan.ts:
// - iOS/Android: one-time OS notifications for each upcoming reminder, so
//   they arrive with the app closed and skip days with nothing left to do.
// - Website: web push from the server (webPush.ts), also with the tab closed.
// - Desktop: the app keeps running in the background after its window is
//   closed (desktop/main.cjs), and times reminders itself.
// - Any other browser: timed in-app while Streaks is open.

import { router } from 'expo-router';
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { addDays, fromKey } from './dates';
import { desktop } from './desktop';
import type { DoneEntry } from './doneQueue';
import { takeDone } from './doneStore';
import { labelOf } from './habitOps';
import { language, t } from './i18n';
import { ensureNativePermission, onNotificationResponse, scheduleNative, showNativeNow } from './notifications';
import {
  doneCategory,
  doneLabels,
  genericBody,
  messageFor,
  occurrences,
  quietDates,
  rulesFor,
  summaryTitle,
  SUMMARY,
  type SummarySetting,
} from './reminderPlan';
import type { Habit } from './types';
import { needsHomeScreen, onPushNavigate, sendTestPush, showLocal, syncWebPush, webPushAvailable } from './webPush';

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

const testTitle = () => t('Notifications are working');
const testBody = () => t("You'll get your Streaks reminders here.");

/**
 * What happened to a test notification:
 * - sent: on its way, the same way real reminders travel.
 * - local: shown, but only while Streaks is open (the reminder server couldn't be reached).
 * - denied: notifications are blocked for Streaks.
 * - home-screen: iPhone/iPad Safari, which needs Streaks on the Home Screen first.
 * - unsupported: this browser can't show notifications.
 */
export type TestResult = 'sent' | 'local' | 'denied' | 'home-screen' | 'unsupported';

/** Asks for permission if needed, then sends a notification right away. */
export async function sendTestNotification(): Promise<TestResult> {
  if (needsHomeScreen) return 'home-screen';
  if (reminderMode === 'none') return 'unsupported';
  if (!(await ensurePermission())) return 'denied';
  if (reminderMode === 'native') {
    await showNativeNow(testTitle(), testBody());
    return 'sent';
  }
  if (reminderMode === 'push') {
    try {
      await sendTestPush();
      return 'sent';
    } catch (error) {
      console.warn('Test push failed; showing it locally.', error);
      await showLocal(testTitle(), testBody()).catch(() => new Notification(testTitle(), { body: testBody(), icon: '/icon-192.png' }));
      return 'local';
    }
  }
  new Notification(testTitle(), { body: testBody(), icon: '/icon-192.png' });
  return reminderMode === 'desktop' ? 'sent' : 'local';
}

/** How late an in-app reminder may still be shown, e.g. after the computer wakes from sleep. */
const GRACE_MS = 30 * 60_000;

/** Asks for permission if needed. Returns whether notifications may be shown. */
export async function ensurePermission(): Promise<boolean> {
  if (browserNotifications) {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
  }
  return native ? ensureNativePermission() : false;
}

function at(date: string, hour: number, minute: number): Date {
  const d = fromKey(date);
  d.setHours(hour, minute, 0, 0);
  return d;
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
export function useReminders(
  habits: Habit[] | null,
  summary: SummarySetting,
  today: string,
  applyDone: (entry: DoneEntry) => void,
) {
  const [tick, setTick] = useState(0);
  const status = usePushStatus();
  // Reminder text is in the current language, so a language change re-plans them.
  const lang = language();

  // Phones and web push: hand the plan to the OS or the server, debounced so
  // a burst of taps sends one update.
  useEffect(() => {
    if (!habits || (reminderMode !== 'native' && reminderMode !== 'push')) return;
    const timer = setTimeout(() => {
      if (reminderMode === 'native') {
        scheduleNative(habits, summary, today).catch(() => {});
        return;
      }
      const names = Object.fromEntries(habits.map((h) => [h.id, labelOf(h)]));
      const labels = doneLabels();
      const buttons = Object.fromEntries(habits.map((h) => [h.id, labels[doneCategory(h)]]));
      const todaySummary = occurrences(habits, { ...summary, enabled: true }, today, 1).find((o) => o.key === SUMMARY);
      syncWebPush(rulesFor(habits, summary), quietDates(habits, summary, today, 14), {
        names,
        summary: { date: today, body: todaySummary ? messageFor(todaySummary).body : '' },
        buttons,
        labels: {
          title: summaryTitle(),
          body: t('Time to tick it off.'),
          body2: genericBody(),
          testTitle: testTitle(),
          testBody: testBody(),
        },
      })
        .then((on) => setPushStatus(on ? 'on' : 'off'))
        .catch((error) => {
          console.warn('Web push reminders unavailable; falling back to in-app reminders.', error);
          setPushStatus('error');
        });
    }, 800);
    return () => clearTimeout(timer);
  }, [habits, summary, today, lang]);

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

  // "Done" on a reminder: apply taps queued while Streaks was closed or in
  // the background, once saved habits have loaded and whenever it comes back.
  const loaded = habits !== null;
  const drain = useEffectEvent(() => {
    takeDone()
      .then((entries) => entries.forEach(applyDone))
      .catch(() => {});
  });
  useEffect(() => {
    if (!loaded) return;
    drain();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') drain();
    });
    // Tapping a reminder opens the right screen; Done applies at once.
    const off = reminderMode === 'push' ? onPushNavigate(open, drain) : onNotificationResponse(open, drain);
    return () => {
      sub.remove();
      off();
    };
  }, [loaded]);
}
