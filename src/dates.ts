// Dates are stored as local-time "YYYY-MM-DD" keys so a habit ticked at 23:59
// stays on that calendar day regardless of time zone offsets.

import { locale, t } from './i18n.ts';

const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(key: string, days: number): string {
  const date = fromKey(key);
  return toKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

export function todayKey(): string {
  return toKey(new Date());
}

/** The last `count` day keys, oldest first, ending today. */
export function lastDays(count: number, today = todayKey()): string[] {
  return Array.from({ length: count }, (_, i) => addDays(today, i - (count - 1)));
}

/** One-letter weekday names, Sunday first (JS weekday order). */
export function weekdayLetters(): string[] {
  return t('S M T W T F S').split(' ');
}

/** Short weekday names, Sunday first (JS weekday order). */
export function weekdayNames(): string[] {
  return t('Sun Mon Tue Wed Thu Fri Sat').split(' ');
}

/** Full weekday names, Sunday first (JS weekday order). */
export function weekdayFullNames(): string[] {
  return t('Sunday Monday Tuesday Wednesday Thursday Friday Saturday').split(' ');
}

export function weekdayLetter(key: string): string {
  return weekdayLetters()[fromKey(key).getDay()];
}

// The first day of the week, a user setting: 1 = Monday (default), 0 = Sunday.
// Module state rather than a parameter so every week-based calculation
// (weekly habits, charts, calendars) agrees; the store keeps it in step.
let firstDay: 0 | 1 = 1;

export function setWeekStart(day: 0 | 1) {
  firstDay = day;
}

export function weekStart(): 0 | 1 {
  return firstDay;
}

/** JS weekdays (0 = Sunday) in display order, starting with the week's first day. */
export function weekdayOrder(): number[] {
  return Array.from({ length: 7 }, (_, i) => (firstDay + i) % 7);
}

/** The first day of the week containing `day`. */
export function startOfWeek(day: string): string {
  return addDays(day, -((fromKey(day).getDay() - firstDay + 7) % 7));
}

/**
 * A calendar grid of `weeks` columns, each a full week from the first day of
 * the week, ending with the week that contains `end`. Days after today are
 * included; callers grey them out.
 */
export function weekGrid(weeks: number, end = todayKey()): string[][] {
  const start = addDays(startOfWeek(end), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)),
  );
}

/** Milliseconds from `now` until the next hour:minute (today if still ahead, else tomorrow). */
export function msUntilNext(hour: number, minute: number, now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** "Mar 4", or "Mar 4, 2025" with the year. */
export function shortDate(day: string, withYear = false): string {
  return fromKey(day).toLocaleDateString(locale(), { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
}
