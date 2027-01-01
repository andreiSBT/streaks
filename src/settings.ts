// App settings: their shape, defaults, and validation of saved data. Pure.

import type { LanguageSetting } from './i18n.ts';

export type ThemeSetting = 'system' | 'light' | 'dark';
/** Where habits already finished today go on the home screen. */
export type FinishedSetting = 'stay' | 'bottom' | 'hide';

export type Settings = {
  theme: ThemeSetting;
  reminder: { enabled: boolean; hour: number; minute: number };
  /** 1 = Monday, 0 = Sunday. */
  weekStart: 0 | 1;
  finished: FinishedSetting;
  /** Show habits that aren't due today (rest days, weekly target already met). */
  showNotDue: boolean;
  /** The last seven days under each habit on the home screen. */
  weekStrip: boolean;
  celebrations: boolean;
  haptics: boolean;
  /** Home screen sections for morning, afternoon, evening and any time. */
  groupByTime: boolean;
  /** Phones: ask for Face ID, fingerprint or the device passcode to open. */
  appLock: boolean;
  /** 'system' follows the device. */
  language: LanguageSetting;
  /** The home screen's one-time "turn on reminders" prompt was answered. */
  reminderTipDone: boolean;
};

export const COLORS = ['#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#3B82F6', '#14B8A6', '#22C55E', '#EAB308'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  reminder: { enabled: false, hour: 20, minute: 0 },
  weekStart: 1,
  finished: 'stay',
  showNotDue: true,
  weekStrip: true,
  celebrations: true,
  haptics: true,
  groupByTime: false,
  appLock: false,
  language: 'system',
  reminderTipDone: false,
};

const oneOf = <T>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

/** Saved settings with every field checked, so older or damaged data can't break the app. */
export function normalizeSettings(raw: unknown): Settings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  const d = DEFAULT_SETTINGS;
  const r = s.reminder;
  const validTime = r && Number.isInteger(r.hour) && Number.isInteger(r.minute) && r.hour >= 0 && r.hour < 24 && r.minute >= 0 && r.minute < 60;
  return {
    theme: oneOf(s.theme, ['system', 'light', 'dark'] as const, d.theme),
    reminder: validTime ? { enabled: bool(r.enabled, false), hour: r.hour, minute: r.minute } : d.reminder,
    weekStart: oneOf(s.weekStart, [0, 1] as const, d.weekStart),
    finished: oneOf(s.finished, ['stay', 'bottom', 'hide'] as const, d.finished),
    showNotDue: bool(s.showNotDue, d.showNotDue),
    weekStrip: bool(s.weekStrip, d.weekStrip),
    celebrations: bool(s.celebrations, d.celebrations),
    haptics: bool(s.haptics, d.haptics),
    groupByTime: bool(s.groupByTime, d.groupByTime),
    appLock: bool(s.appLock, d.appLock),
    language: oneOf(s.language, ['system', 'en', 'ro'] as const, d.language),
    reminderTipDone: bool(s.reminderTipDone, d.reminderTipDone),
  };
}

