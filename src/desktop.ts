import { Platform } from 'react-native';

/** What the Electron preload script (desktop/preload.cjs) exposes to the app. */
export type DesktopBridge = {
  /** Brings the window back, e.g. after a notification is clicked while it's hidden. */
  show(): void;
  /** Whether Streaks starts when you log in; null where the OS doesn't support it. */
  getOpenAtLogin(): Promise<boolean | null>;
  setOpenAtLogin(open: boolean): Promise<void>;
};

/** Set only inside the desktop app. */
export const desktop: DesktopBridge | undefined =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? (window as unknown as { streaksDesktop?: DesktopBridge }).streaksDesktop
    : undefined;
