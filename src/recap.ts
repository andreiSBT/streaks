// Month and year recaps for the Insights screen. Pure; tested in recap.test.ts.

import { addDays, fromKey, toKey } from './dates.ts';
import { labelOf } from './habitOps.ts';
import { locale, t, tn } from './i18n.ts';
import { isQuit, isScheduled, scheduleOf, startOf, weekStartOf } from './schedule.ts';
import type { Habit } from './types.ts';

export type Period = { kind: 'month' | 'year'; /** Any day inside the period. */ anchor: string };

export type Recap = {
  from: string;
  to: string;
  /** Period title, e.g. "December 2026" or "2026". */
  title: string;
  checkins: number;
  /** Share of due check-ins done (null when nothing was due). */
  rate: number | null;
  /** Days on which every habit due that day was done. */
  perfectDays: number;
  /** The habit with the best completion (at least 3 due days). */
  top: { name: string; rate: number; color: string } | null;
  /** Quit habits: days without a slip. */
  cleanDays: number;
  notes: number;
  /** Whether any habit existed during the period. */
  hasData: boolean;
};

export function periodRange({ kind, anchor }: Period): { from: string; to: string } {
  const d = fromKey(anchor);
  if (kind === 'year') return { from: `${d.getFullYear()}-01-01`, to: `${d.getFullYear()}-12-31` };
  return { from: toKey(new Date(d.getFullYear(), d.getMonth(), 1)), to: toKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
}

/** The period before (-1) or after (1) this one. */
export function shiftPeriod(p: Period, dir: 1 | -1): Period {
  const d = fromKey(p.anchor);
  if (p.kind === 'year') return { ...p, anchor: `${d.getFullYear() + dir}-01-01` };
  return { ...p, anchor: toKey(new Date(d.getFullYear(), d.getMonth() + dir, 1)) };
}

export function periodTitle(p: Period): string {
  const d = fromKey(p.anchor);
  if (p.kind === 'year') return String(d.getFullYear());
  const title = d.toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
  // Romanian month names are lower case; a title starts with a capital.
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export function recap(habits: Habit[], period: Period, today: string): Recap {
  const range = periodRange(period);
  const from = range.from;
  const to = range.to < today ? range.to : today;
  let checkins = 0;
  let hit = 0;
  let due = 0;
  let cleanDays = 0;
  let notes = 0;
  let hasData = false;
  const perHabit: { h: Habit; hit: number; due: number }[] = [];
  /** Per day: [habits due, habits done], for perfect days. */
  const days = new Map<string, [number, number]>();

  for (const h of habits) {
    const start = startOf(h) > from ? startOf(h) : from;
    if (start > to) continue;
    hasData = true;
    for (const d of Object.keys(h.notes ?? {})) if (d >= from && d <= to) notes++;
    if (isQuit(h)) {
      const slips = new Set(h.slips ?? []);
      // Today only counts once it's over.
      for (let d = start; d <= to && d < today; d = addDays(d, 1)) if (!slips.has(d)) cleanDays++;
      continue;
    }
    const done = new Set(h.done);
    const skips = new Set(h.skips ?? []);
    const schedule = scheduleOf(h);
    let hHit = 0;
    let hDue = 0;
    for (const d of h.done) if (d >= start && d <= to) checkins++;
    if (schedule.kind === 'weekly') {
      // Whole weeks starting inside the period; the current week counts only what's done so far.
      for (let w = weekStartOf(start); w <= to; w = addDays(w, 7)) {
        if (w < from) continue;
        let doneCount = 0;
        let skipCount = 0;
        for (let i = 0; i < 7; i++) {
          const d = addDays(w, i);
          if (done.has(d)) doneCount++;
          else if (skips.has(d)) skipCount++;
        }
        const target = Math.max(0, schedule.times - skipCount);
        const finished = addDays(w, 6) < today;
        hDue += finished ? target : Math.min(doneCount, target);
        hHit += Math.min(doneCount, target);
      }
    } else {
      for (let d = start; d <= to; d = addDays(d, 1)) {
        if (skips.has(d) || !isScheduled(schedule, d)) continue;
        const isDone = done.has(d);
        if (d === today && !isDone) continue;
        hDue++;
        if (isDone) hHit++;
        const day = days.get(d) ?? [0, 0];
        days.set(d, [day[0] + 1, day[1] + (isDone ? 1 : 0)]);
      }
    }
    hit += hHit;
    due += hDue;
    perHabit.push({ h, hit: hHit, due: hDue });
  }

  let perfectDays = 0;
  for (const [, [d, n]] of days) if (d > 0 && d === n) perfectDays++;
  const ranked = perHabit.filter((p) => p.due >= 3).sort((a, b) => b.hit / b.due - a.hit / a.due || b.hit - a.hit);
  const best = ranked[0];

  return {
    from,
    to: range.to,
    title: periodTitle(period),
    checkins,
    rate: due ? hit / due : null,
    perfectDays,
    top: best ? { name: labelOf(best.h), rate: best.hit / best.due, color: best.h.color } : null,
    cleanDays,
    notes,
    hasData,
  };
}

/** A plain-text version for sharing. */
export function recapText(r: Recap): string {
  const lines = [t('My {period} in Streaks 🔥', { period: r.title }), tn(r.checkins, '{n} check-in', '{n} check-ins')];
  if (r.rate !== null) lines.push(t('{pct}% completion', { pct: Math.round(r.rate * 100) }));
  if (r.perfectDays) lines.push(tn(r.perfectDays, '{n} perfect day', '{n} perfect days'));
  if (r.cleanDays) lines.push(tn(r.cleanDays, "{n} clean day on habits I'm quitting", "{n} clean days on habits I'm quitting"));
  if (r.top) lines.push(t('Most consistent: {name} ({pct}%)', { name: r.top.name, pct: Math.round(r.top.rate * 100) }));
  return lines.join('\n');
}
