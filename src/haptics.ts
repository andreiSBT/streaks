import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Native only: on the web this would use the Vibration API, which buzzes
// some phones' browsers and does nothing on desktop.
const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

/** A light tick for toggles and selections. */
export function tap() {
  if (enabled) Haptics.selectionAsync().catch(() => {});
}

/** A stronger cue for completing something, like ticking off a habit. */
export function success() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
