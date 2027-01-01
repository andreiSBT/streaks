// Web build of notifications.native.ts: phones only, so these do nothing.
// Browsers and the desktop app use the Notification API and web push instead
// (see reminders.ts).

import type { SummarySetting } from './reminderPlan';
import type { Habit } from './types';

export async function ensureNativePermission(): Promise<boolean> {
  return false;
}

export async function scheduleNative(_habits: Habit[], _summary: SummarySetting, _today: string): Promise<void> {}

export function onNotificationResponse(_open: (url: string) => void, _done: () => void): () => void {
  return () => {};
}

export async function scheduleTimerAlert(_date: Date, _title: string, _body: string, _url: string): Promise<string | null> {
  return null;
}

export async function cancelTimerAlert(_id: string): Promise<void> {}

export async function showNativeNow(_title: string, _body: string): Promise<void> {}
