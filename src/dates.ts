// Dates are stored as local-time "YYYY-MM-DD" keys so a habit ticked at 23:59
// stays on that calendar day regardless of time zone offsets.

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

export function weekdayLetter(key: string): string {
  return 'SMTWTFS'[fromKey(key).getDay()];
}

/**
 * A calendar grid of `weeks` columns, each Monday→Sunday, ending with the
 * week that contains `today`. Days after today are included; callers grey them out.
 */
export function weekGrid(weeks: number, today = todayKey()): string[][] {
  const mondayOffset = (fromKey(today).getDay() + 6) % 7;
  const start = addDays(today, -mondayOffset - 7 * (weeks - 1));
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
