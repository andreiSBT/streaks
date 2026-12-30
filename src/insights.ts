// Aggregate numbers for the Insights screen. Pure functions over habits.

import { addDays, fromKey, weekdayOrder } from './dates.ts';
import { labelOf } from './habitOps.ts';
import { completionRate, isQuit, isScheduled, weekStartOf, scheduleOf, startOf, streakOf, type Unit } from './schedule.ts';
import type { Habit } from './types.ts';

export type WeekPoint = { week: string; hit: number; due: number; rate: number | null };

/**
 * Share of due habit-days completed per week, oldest first,
 * counting today's due habits so the current week reads as "so far".
 * Weekly habits contribute their target for finished weeks, and only their
 * progress so far for the current week.
 */
export function weeklyTrend(habits: Habit[], today: string, weeks = 12): WeekPoint[] {
  // Quit habits have no check-ins to count.
  habits = habits.filter((h) => !isQuit(h));
  const thisWeek = weekStartOf(today);
  return Array.from({ length: weeks }, (_, i) => {
    const week = addDays(thisWeek, -7 * (weeks - 1 - i));
    let hit = 0;
    let due = 0;
    for (const h of habits) {
      const done = new Set(h.done);
      const skips = new Set(h.skips ?? []);
      const start = startOf(h);
      const schedule = scheduleOf(h);
      if (schedule.kind === 'weekly') {
        if (week < weekStartOf(start)) continue;
        let d = 0;
        let s = 0;
        for (let k = 0; k < 7; k++) {
          const day = addDays(week, k);
          if (done.has(day)) d++;
          else if (skips.has(day)) s++;
        }
        const target = Math.max(0, schedule.times - s);
        hit += Math.min(d, target);
        due += week === thisWeek ? Math.min(d, target) : target;
        continue;
      }
      for (let k = 0; k < 7; k++) {
        const day = addDays(week, k);
        if (day < start || day > today) continue;
        if (done.has(day)) {
          hit++;
          due++;
        } else if (!skips.has(day) && isScheduled(schedule, day)) {
          due++; // Includes today, so "this week so far" matches the home screen.
        }
      }
    }
    return { week, hit, due, rate: due ? hit / due : null };
  });
}

/** `weekday` is a JS weekday (0 = Sunday). */
export type WeekdayPoint = { weekday: number; label: string; hit: number; due: number; rate: number | null };

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Completion by day of week (in week order) over the last `weeks` weeks, for
 * habits with day-based schedules. Weekly-target habits have no fixed days, so
 * they're left out.
 */
export function weekdayRates(habits: Habit[], today: string, weeks = 12): WeekdayPoint[] {
  // Quit habits have no check-ins to count.
  habits = habits.filter((h) => !isQuit(h));
  const order = weekdayOrder();
  const points = order.map((weekday) => ({ weekday, label: WEEKDAY_LABELS[weekday], hit: 0, due: 0, rate: null as number | null }));
  for (const h of habits) {
    const schedule = scheduleOf(h);
    if (schedule.kind === 'weekly') continue;
    const done = new Set(h.done);
    const skips = new Set(h.skips ?? []);
    const start = startOf(h);
    for (let i = 0; i < weeks * 7; i++) {
      const day = addDays(today, -i);
      if (day < start) break;
      const p = points[order.indexOf(fromKey(day).getDay())];
      if (done.has(day)) {
        p.hit++;
        p.due++;
      } else if (!skips.has(day) && isScheduled(schedule, day) && day !== today) {
        p.due++;
      }
    }
  }
  for (const p of points) p.rate = p.due ? p.hit / p.due : null;
  return points;
}

export type Summary = {
  totalCheckins: number;
  activeHabits: number;
  /** Average of each habit's recent completion rate. */
  averageRate: number | null;
  topStreak: { name: string; current: number; unit: Unit } | null;
};

export function summarize(habits: Habit[], today: string): Summary {
  let top: Summary['topStreak'] = null;
  let topDays = 0;
  let rateSum = 0;
  for (const h of habits) {
    const s = streakOf(h, today);
    const days = s.unit === 'week' ? s.current * 7 : s.current;
    if (s.current > 0 && days > topDays) {
      topDays = days;
      top = { name: labelOf(h), current: s.current, unit: s.unit };
    }
    rateSum += completionRate(h, today).rate;
  }
  return {
    totalCheckins: habits.reduce((n, h) => n + h.done.length, 0),
    activeHabits: habits.length,
    averageRate: habits.length ? rateSum / habits.length : null,
    topStreak: top,
  };
}
