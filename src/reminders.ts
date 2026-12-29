import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { msUntilNext, todayKey } from './dates';

// iOS and Android get real scheduled notifications that fire even when the
// app is closed. Web and desktop (Electron) use the browser Notification API,
// which can only fire while Streaks is open, so the reminder is timed in-app.
const native = Platform.OS === 'ios' || Platform.OS === 'android';
const browser = Platform.OS === 'web' && typeof window !== 'undefined' && 'Notification' in window;

/** Whether this platform can show reminders at all. */
export const remindersSupported = native || browser;

/** True when reminders only fire while the app is open (web and desktop). */
export const remindersNeedAppOpen = !native;

const CHANNEL = 'daily-reminder';
const TITLE = 'Keep your streaks going 🔥';
const BODY = "Take a moment to tick off today's habits.";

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
  if (browser) {
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    return (await Notification.requestPermission()) === 'granted';
  }
  if (!native) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Daily reminder',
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

/** Native: replaces any scheduled reminder with one daily at hour:minute, or clears it. */
export async function syncReminder(enabled: boolean, hour: number, minute: number): Promise<void> {
  if (!native) return; // Web timing is handled by useBrowserReminder.
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!enabled) return;
  await Notifications.scheduleNotificationAsync({
    content: { title: TITLE, body: BODY },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL,
    },
  });
}

/**
 * Web and desktop: shows the reminder at hour:minute while the app is open,
 * unless every habit is already done for the day.
 */
export function useBrowserReminder(
  enabled: boolean,
  hour: number,
  minute: number,
  allDoneToday: () => boolean,
) {
  useEffect(() => {
    if (!browser || !enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      // Re-arm at least every hour so sleep/wake and clock changes can't push it far off.
      const wait = Math.min(msUntilNext(hour, minute), 3_600_000);
      timer = setTimeout(() => {
        // Due if hour:minute passed within the last 30 minutes (allows for a late wake from sleep).
        const due = msUntilNext(hour, minute) > 23.5 * 3_600_000;
        if (due && Notification.permission === 'granted' && !allDoneToday()) {
          const n = new Notification(TITLE, { body: BODY, tag: `streaks-${todayKey()}` });
          n.onclick = () => window.focus();
        }
        schedule();
      }, wait);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [enabled, hour, minute, allDoneToday]);
}
