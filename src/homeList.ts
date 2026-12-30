// Which habits the home screen lists, and in what order, given the
// "Finished habits" and "Show habits not due today" settings. Pure.

import { isQuit, todayOf } from './schedule.ts';
import type { Habit, TimeOfDay } from './types.ts';

export type HomeOptions = { finished: 'stay' | 'bottom' | 'hide'; showNotDue: boolean };

export type Group = { key: TimeOfDay | 'anytime'; habits: Habit[] };

const ORDER: Group['key'][] = ['morning', 'afternoon', 'evening', 'anytime'];

/** Splits an arranged list into time-of-day groups, keeping its order inside each; empty groups are left out. */
export function groupByTime(habits: Habit[]): Group[] {
  return ORDER.map((key) => ({ key, habits: habits.filter((h) => (h.timeOfDay ?? 'anytime') === key) })).filter((g) => g.habits.length);
}

/** `shown` in display order; `hidden` are left out by the settings (the screen can reveal them). */
export function arrangeHome(habits: Habit[], today: string, { finished, showNotDue }: HomeOptions) {
  const shown: Habit[] = [];
  const atBottom: Habit[] = [];
  const hidden: Habit[] = [];
  for (const h of habits) {
    const t = todayOf(h, today);
    // Rest days and weekly targets already met. Skipped habits stay visible so the skip can be undone.
    // Quit habits have nothing due but always show, so a slip can be logged.
    const notDue = !t.due && !t.done && !t.skipped && !isQuit(h);
    if (notDue && !showNotDue) hidden.push(h);
    else if (t.done && finished === 'hide') hidden.push(h);
    else if (t.done && finished === 'bottom') atBottom.push(h);
    else shown.push(h);
  }
  return { shown: [...shown, ...atBottom], hidden };
}
