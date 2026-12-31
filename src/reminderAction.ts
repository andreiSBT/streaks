// The "Done" button on a habit's reminder, shared by the phone notification
// code and Android's background task (backgroundTasks.native.ts).

import type { NotificationResponse } from 'expo-notifications';

import type { DoneEntry } from './doneQueue';

export const DONE_ACTION = 'done';

/** The queue entry for a "Done" tap, or null for any other response. */
export function doneEntryOf(response: NotificationResponse): DoneEntry | null {
  if (response.actionIdentifier !== DONE_ACTION) return null;
  const { identifier, content } = response.notification.request;
  const { habitId, date } = (content.data ?? {}) as { habitId?: unknown; date?: unknown };
  if (typeof habitId !== 'string' || typeof date !== 'string') return null;
  return { id: identifier, habitId, date };
}
