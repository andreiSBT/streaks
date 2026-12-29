import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Native only: on the web this would use the Vibration API, which buzzes
// some phones' browsers and does nothing on desktop.
const supported = Platform.OS === 'ios' || Platform.OS === 'android';
export const hapticsSupported = supported;

let enabled = supported;

/** Follows the Haptics setting. */
export function setHapticsEnabled(on: boolean) {
  enabled = supported && on;
}

/** A light tick for toggles and selections. */
export function tap() {
  if (enabled) Haptics.selectionAsync().catch(() => {});
}

/** A stronger cue for completing something, like ticking off a habit. */
export function success() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
