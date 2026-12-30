// Streak, completion and "today" logic that respects each habit's schedule,
// daily goal and skipped days. Pure functions, unit-tested in schedule.test.ts.

import { addDays, fromKey, startOfWeek, toKey, weekdayNames } from './dates.ts';
import { t, tn } from './i18n.ts';
import type { Habit, Schedule } from './types.ts';

export type Unit = 'day' | 'week';

export const DAY_MILESTONES = [7, 30, 100, 365];
export const WEEK_MILESTONES = [4, 12, 26, 52];

export function scheduleOf(h: Habit): Schedule {
  return h.schedule ?? { kind: 'daily' };
}

export function goalOf(h: Habit): number {
  return Math.max(1, Math.floor(h.goal ?? 1));
}

export function unitOf(h: Habit): Unit {
  return scheduleOf(h).kind === 'weekly' ? 'week' : 'day';
}

export function milestonesFor(unit: Unit): number[] {
  return unit === 'week' ? WEEK_MILESTONES : DAY_MILESTONES;
}

/** Whether a day is one the habit is meant to happen on (weekly: any day may count). */
export function isScheduled(schedule: Schedule, day: string): boolean {
  return schedule.kind === 'weekdays' ? schedule.days.includes(fromKey(day).getDay()) : true;
}

/** The first day of the week containing `day` (Monday or Sunday, per settings). */
export const weekStartOf = startOfWeek;

/** The earliest day the habit has any history: creation, or an earlier backfilled entry. */
export function startOf(h: Habit): string {
  let first = toKey(new Date(h.createdAt));
  for (const d of h.done) if (d < first) first = d;
  for (const d of h.skips ?? []) if (d < first) first = d;
  for (const d of h.slips ?? []) if (d < first) first = d;
  return first;
}

export const isQuit = (h: Habit) => h.kind === 'quit';

/** Whole days from `a` to `b` (b later = positive). */
export function daysBetween(a: string, b: string): number {
  const [x, y] = [fromKey(a), fromKey(b)];
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86_400_000);
}

/**
 * Quit habits: the current streak is the days since the last slip (or since
 * the start); best is the longest such run. A slip today resets it to 0.
 */
function quitStreak(h: Habit, today: string): Streak {
  let prev = startOf(h);
  let best = 0;
  for (const s of h.slips ?? []) {
    if (s > today) break;
    best = Math.max(best, daysBetween(prev, s));
    prev = s;
  }
  const current = Math.max(0, daysBetween(prev, today));
  return { current, best: Math.max(best, current), unit: 'day' };
}

type Status = 'hit' | 'miss' | 'neutral';

/** Days or weeks from the habit's start to today, each marked hit, miss or neutral. */
function periods(h: Habit, today: string): Status[] {
  const done = new Set(h.done);
  const skips = new Set(h.skips ?? []);
  const schedule = scheduleOf(h);
  const start = startOf(h);
  const out: Status[] = [];
  if (start > today) return out;

  if (schedule.kind === 'weekly') {
    const thisWeek = weekStartOf(today);
    for (let week = weekStartOf(start); week <= thisWeek; week = addDays(week, 7)) {
      let doneCount = 0;
      let skipCount = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(week, i);
        if (d < start || d > today) continue;
        if (done.has(d)) doneCount++;
        else if (skips.has(d)) skipCount++;
      }
      const target = schedule.times - skipCount;
      if (target <= 0) out.push(doneCount > 0 ? 'hit' : 'neutral');
      else if (doneCount >= target) out.push('hit');
      // The current week is still in progress, and a first week that began
      // mid-week was never a full chance: neither breaks the streak.
      else if (week === thisWeek || week < start) out.push('neutral');
      else out.push('miss');
    }
    return out;
  }

  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (done.has(d)) out.push('hit');
    else if (skips.has(d) || !isScheduled(schedule, d) || d === today) out.push('neutral');
    else out.push('miss');
  }
  return out;
}

export type Streak = { current: number; best: number; unit: Unit };

/**
 * Current streak = completed days (or weeks) since the last miss. Skipped and
 * rest days pause a streak without breaking it; today never breaks it.
 */
export function streakOf(h: Habit, today: string): Streak {
  if (isQuit(h)) return quitStreak(h, today);
  let current = 0;
  let best = 0;
  for (const s of periods(h, today)) {
    if (s === 'hit') best = Math.max(best, ++current);
    else if (s === 'miss') current = 0;
  }
  return { current, best, unit: unitOf(h) };
}

export type Rate = { rate: number; label: string };

/** Share of scheduled days done in the last 30 days (weekly habits: last 4 full weeks). */
export function completionRate(h: Habit, today: string): Rate {
  if (isQuit(h)) {
    // Share of the last 30 days (up to yesterday) without a slip.
    const slips = new Set(h.slips ?? []);
    const start = startOf(h);
    let clean = 0;
    let total = 0;
    for (let i = 1; i <= 30; i++) {
      const d = addDays(today, -i);
      if (d < start) break;
      total++;
      if (!slips.has(d)) clean++;
    }
    return { rate: total ? clean / total : 0, label: t('Clean days, last 30') };
  }
  const done = new Set(h.done);
  const skips = new Set(h.skips ?? []);
  const schedule = scheduleOf(h);
  const start = startOf(h);

  if (schedule.kind === 'weekly') {
    let hit = 0;
    let target = 0;
    for (let w = 1; w <= 4; w++) {
      const week = addDays(weekStartOf(today), -7 * w);
      if (week < weekStartOf(start)) break;
      let doneCount = 0;
      let skipCount = 0;
      for (let i = 0; i < 7; i++) {
        const d = addDays(week, i);
        if (d < start) continue;
        if (done.has(d)) doneCount++;
        else if (skips.has(d)) skipCount++;
      }
      const t = Math.max(0, schedule.times - skipCount);
      target += t;
      hit += Math.min(doneCount, t);
    }
    return { rate: target ? hit / target : 0, label: t('Last 4 weeks') };
  }

  let hit = 0;
  let due = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i);
    if (d < start) break;
    if (done.has(d)) {
      hit++;
      due++;
    } else if (!skips.has(d) && isScheduled(schedule, d) && d !== today) {
      due++; // Today only counts once it's done, so mornings aren't penalised.
    }
  }
  return { rate: due ? hit / due : 0, label: t('Last 30 days') };
}

export type DayState = 'done' | 'partial' | 'skipped' | 'rest' | 'empty' | 'slipped';

/** How to draw one day for a habit. Quit habits: every day since the start is clean ('done') unless it slipped. */
export function dayState(h: Habit, day: string): DayState {
  if (isQuit(h)) return h.slips?.includes(day) ? 'slipped' : day >= startOf(h) ? 'done' : 'empty';
  if (h.done.includes(day)) return 'done';
  if (h.skips?.includes(day)) return 'skipped';
  if ((h.counts?.[day] ?? 0) > 0) return 'partial';
  if (!isScheduled(scheduleOf(h), day)) return 'rest';
  return 'empty';
}

/** Progress toward the day's goal (a completed day counts as the full goal). */
export function countOn(h: Habit, day: string): number {
  return h.done.includes(day) ? goalOf(h) : Math.min(h.counts?.[day] ?? 0, goalOf(h));
}

export type Today = {
  done: boolean;
  skipped: boolean;
  count: number;
  goal: number;
  /** Counted in today's progress: needed today and not skipped. */
  due: boolean;
  /** A weekday habit on one of its off days. */
  rest: boolean;
  /** Weekly habits: days done this week and the target. */
  week?: { done: number; target: number };
  /** Quit habits: whether today has a slip. */
  slipped?: boolean;
};

export function todayOf(h: Habit, today: string): Today {
  const schedule = scheduleOf(h);
  const done = h.done.includes(today);
  const skipped = !!h.skips?.includes(today);
  const base = { done, skipped, count: countOn(h, today), goal: goalOf(h) };
  // Quit habits are never "due": there's nothing to tick off.
  if (isQuit(h)) return { ...base, done: false, skipped: false, rest: false, due: false, slipped: !!h.slips?.includes(today) };

  if (schedule.kind === 'weekly') {
    const first = weekStartOf(today);
    let doneCount = 0;
    let skipCount = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(first, i);
      if (h.done.includes(d)) doneCount++;
      else if (h.skips?.includes(d)) skipCount++;
    }
    const target = Math.max(0, schedule.times - skipCount);
    // Due today until the week's target is met (or if already done today).
    return { ...base, rest: false, due: !skipped && (done || doneCount < target), week: { done: doneCount, target } };
  }

  const rest = !isScheduled(schedule, today);
  return { ...base, rest, due: !skipped && (!rest || done) };
}

/** Plain-language schedule, e.g. "Every day", "Mon, Wed, Fri", "3 times a week". */
export function describeSchedule(schedule: Schedule): string {
  if (schedule.kind === 'weekly') return tn(schedule.times, 'Once a week', '{n} times a week');
  if (schedule.kind === 'weekdays') {
    const days = [...schedule.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    if (days.length === 7) return t('Every day');
    if (days.length === 5 && !days.includes(0) && !days.includes(6)) return t('Weekdays');
    if (days.length === 2 && days.includes(0) && days.includes(6)) return t('Weekends');
    const names = weekdayNames();
    return days.map((d) => names[d]).join(', ');
  }
  return t('Every day');
}

/** "5 days" / "1 week". */
export function formatStreak(n: number, unit: Unit): string {
  return unit === 'week' ? tn(n, '{n} week', '{n} weeks') : tn(n, '{n} day', '{n} days');
}

/**
 * The milestone to celebrate now, if the current streak has reached one that
 * hasn't been celebrated yet (the highest, if several were passed at once).
 */
export function milestoneToCelebrate(h: Habit, today: string): number | null {
  const { current, unit } = streakOf(h, today);
  const reached = milestonesFor(unit).filter((m) => m <= current && !(h.celebrated ?? []).includes(m));
  return reached.length ? reached[reached.length - 1] : null;
}
