// What the Home Screen widget shows: today's progress and what's left.
// Computed in the app (the widget runs in an isolated runtime with no app
// code), already translated. Pure; tested in widgetData.test.ts.

import { addDays } from './dates.ts';
import { labelOf } from './habitOps.ts';
import { t, tn } from './i18n.ts';
import { streakOf, todayOf } from './schedule.ts';
import type { Habit } from './types.ts';

export type TodayProps = {
  title: string;
  /** "3 of 5 done", "All done today", or "Nothing due today". */
  summary: string;
  /** Up to four habits still to do. */
  pending: string[];
  /** "+3 more" lines for the small (2 shown) and medium (4 shown) sizes; empty when not needed. */
  moreSmall: string;
  moreMedium: string;
  /** "Longest streak: 12 days", or empty. */
  streak: string;
  allDone: boolean;
};

export function todayProps(habits: Habit[], day: string): TodayProps {
  const active = habits.filter((h) => !h.archived);
  const states = active.map((h) => ({ h, s: todayOf(h, day) }));
  const due = states.filter(({ s }) => s.due);
  const done = due.filter(({ s }) => s.done).length;
  const left = due.filter(({ s }) => !s.done).map(({ h }) => labelOf(h));
  let best = 0;
  for (const h of active) best = Math.max(best, streakOf(h, day).current);
  const more = (shown: number) => (left.length > shown ? t('+{n} more', { n: left.length - shown }) : '');
  return {
    title: 'Streaks',
    summary:
      due.length === 0 ? t('Nothing due today') : done === due.length ? t('All done today') : t('{n} of {total} done', { n: done, total: due.length }),
    pending: left.slice(0, 4),
    moreSmall: more(2),
    moreMedium: more(4),
    streak: best > 0 ? tn(best, 'Longest streak: {n} day', 'Longest streak: {n} days') : '',
    allDone: due.length > 0 && done === due.length,
  };
}

/** Local midnight at the end of `day`, when the widget should switch to the next day. */
export function midnightAfter(day: string): Date {
  const [y, m, d] = addDays(day, 1).split('-').map(Number);
  return new Date(y, m - 1, d);
}
