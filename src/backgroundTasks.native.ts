// Background work defined at startup, before the app's screens load (see
// index.ts): Android runs this task when "Done" is tapped on a reminder while
// Streaks is in the background or closed. It only queues the tap; the app
// applies it the next time it's open (useReminders in reminders.ts).
// iOS reports the tap to the app's own listener instead.

import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { addDone } from './doneStore';
import { doneEntryOf } from './reminderAction';

const TASK = 'streaks-reminder-action';

if (Platform.OS === 'android') {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(TASK, async ({ data, error }) => {
    if (error || !data || !('actionIdentifier' in data)) return;
    const entry = doneEntryOf(data);
    if (!entry) return;
    await addDone(entry);
    await Notifications.dismissNotificationAsync(entry.id).catch(() => {});
  });
  Notifications.registerTaskAsync(TASK).catch(() => {});
}
