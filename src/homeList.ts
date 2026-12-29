// Which habits the home screen lists, and in what order, given the
// "Finished habits" and "Show habits not due today" settings. Pure.

import { todayOf } from './schedule.ts';
import type { Habit } from './types.ts';

export type HomeOptions = { finished: 'stay' | 'bottom' | 'hide'; showNotDue: boolean };

/** `shown` in display order; `hidden` are left out by the settings (the screen can reveal them). */
export function arrangeHome(habits: Habit[], today: string, { finished, showNotDue }: HomeOptions) {
  const shown: Habit[] = [];
  const atBottom: Habit[] = [];
  const hidden: Habit[] = [];
  for (const h of habits) {
    const t = todayOf(h, today);
    // Rest days and weekly targets already met. Skipped habits stay visible so the skip can be undone.
    const notDue = !t.due && !t.done && !t.skipped;
    if (notDue && !showNotDue) hidden.push(h);
    else if (t.done && finished === 'hide') hidden.push(h);
    else if (t.done && finished === 'bottom') atBottom.push(h);
    else shown.push(h);
  }
  return { shown: [...shown, ...atBottom], hidden };
}
