// Pure edits to a habit's history, plus validation of stored or imported data.
// Rules: a day is either done, partially counted, skipped, or empty — never
// two at once. Reaching the goal moves a day from `counts` to `done`.

import { addDays } from './dates.ts';
import { goalOf } from './schedule.ts';
import type { Habit, Schedule, TimeOfDay } from './types.ts';

const without = (list: string[] | undefined, day: string) => (list ?? []).filter((d) => d !== day);

function withoutCount(h: Habit, day: string): Record<string, number> {
  const next = { ...(h.counts ?? {}) };
  delete next[day];
  return next;
}

/** The habit's name with its emoji in front, if it has one. */
export function labelOf(h: Pick<Habit, 'name' | 'icon'>): string {
  return h.icon ? `${h.icon} ${h.name}` : h.name;
}

/** Done ⇄ not done (clears any partial count or skip). */
export function toggleDone(h: Habit, day: string): Habit {
  if (h.done.includes(day)) return { ...h, done: without(h.done, day), counts: withoutCount(h, day) };
  return { ...h, done: [...h.done, day], counts: withoutCount(h, day), skips: without(h.skips, day) };
}

/**
 * Adds `by` (default 1) toward the goal; reaching it marks the day done. A
 * plain tap on a finished day wraps it back to empty; adding more (by > 1)
 * leaves a finished day as it is.
 */
export function increment(h: Habit, day: string, by = 1): Habit {
  const goal = goalOf(h);
  if (h.done.includes(day)) return by > 1 ? h : { ...h, done: without(h.done, day), counts: withoutCount(h, day) };
  const next = (h.counts?.[day] ?? 0) + Math.max(1, Math.floor(by));
  if (next >= goal) return { ...h, done: [...h.done, day], counts: withoutCount(h, day), skips: without(h.skips, day) };
  return { ...h, counts: { ...(h.counts ?? {}), [day]: next }, skips: without(h.skips, day) };
}

/**
 * "Done" on a reminder: one more toward the day's goal (a plain tick when the
 * goal is 1). Unlike a tap in the app it never undoes anything, so a repeated
 * or late action is harmless.
 */
export function markFromReminder(h: Habit, day: string): Habit {
  if (h.kind === 'quit' || h.archived || h.done.includes(day)) return h;
  return increment(h, day, 1);
}

/** −1 from the day's progress (a completed day drops to goal − 1). */
export function decrement(h: Habit, day: string): Habit {
  const goal = goalOf(h);
  const current = h.done.includes(day) ? goal : (h.counts?.[day] ?? 0);
  if (current <= 0) return h;
  const next = current - 1;
  const counts = withoutCount(h, day);
  if (next > 0) counts[day] = next;
  return { ...h, done: without(h.done, day), counts };
}

/** Skipped ⇄ not skipped (skipping clears progress). */
export function toggleSkip(h: Habit, day: string): Habit {
  if (h.skips?.includes(day)) return { ...h, skips: without(h.skips, day) };
  return { ...h, skips: [...(h.skips ?? []), day], done: without(h.done, day), counts: withoutCount(h, day) };
}

/** Calendar tap: empty (or partial) → done → skipped → empty. */
export function cycleDay(h: Habit, day: string): Habit {
  if (h.kind === 'quit') return toggleSlip(h, day);
  if (h.done.includes(day)) return toggleSkip(h, day);
  if (h.skips?.includes(day)) return toggleSkip(h, day);
  return toggleDone(h, day);
}

/** Quit habits: slipped ⇄ clean for a day. */
export function toggleSlip(h: Habit, day: string): Habit {
  const slips = h.slips?.includes(day) ? without(h.slips, day) : [...(h.slips ?? []), day].sort();
  const next: Habit = { ...h, slips };
  if (!slips.length) delete next.slips;
  return next;
}

export const NOTE_MAX = 280;

/** Sets (or, when blank, clears) the note on a day. */
export function setNote(h: Habit, day: string, text: string): Habit {
  const notes = { ...(h.notes ?? {}) };
  const clean = text.trim().slice(0, NOTE_MAX);
  if (clean) notes[day] = clean;
  else delete notes[day];
  const next: Habit = { ...h, notes };
  if (!Object.keys(notes).length) delete next.notes;
  return next;
}

/** Whether `day` falls inside the habit's pause. */
export function pausedOn(h: Habit, day: string): boolean {
  return !!h.pause && day >= h.pause.from && day <= h.pause.to;
}

/**
 * Pauses from `from` to `to` (inclusive): those days are marked skipped, so
 * streaks and weekly targets are kept and reminders stay quiet. Days already
 * done stay done. Replaces any earlier pause.
 */
export function startPause(h: Habit, from: string, to: string): Habit {
  if (to < from || h.kind === 'quit') return h;
  const base = h.pause ? endPause(h, from) : h;
  const skips = new Set(base.skips ?? []);
  for (let d = from; d <= to; d = addDays(d, 1)) if (!base.done.includes(d)) skips.add(d);
  const counts = { ...(base.counts ?? {}) };
  for (const d of Object.keys(counts)) if (d >= from && d <= to) delete counts[d];
  const next: Habit = { ...base, skips: [...skips].sort(), counts, pause: { from, to } };
  if (!Object.keys(counts).length) delete next.counts;
  return next;
}

/** Ends a pause early: its skipped days from `today` on are cleared, so today can be done again. */
export function endPause(h: Habit, today: string): Habit {
  if (!h.pause) return h;
  const { from, to } = h.pause;
  const start = from > today ? from : today;
  const skips = (h.skips ?? []).filter((d) => d < start || d > to);
  const next: Habit = { ...h, skips };
  delete next.pause;
  if (!skips.length) delete next.skips;
  return next;
}

export const GOAL_MAX = 1000;
export const UNIT_MAX = 16;
export const TIMER_MAX = 180;
export const TIMES_OF_DAY: TimeOfDay[] = ['morning', 'afternoon', 'evening'];

/** The next goal up or down, in steps that grow with the number: 1–10 by 1, then 5, 10, 50. */
export function stepGoal(n: number, dir: 1 | -1): number {
  const step = (v: number) => (v < 10 ? 1 : v < 50 ? 5 : v < 200 ? 10 : 50);
  const next = dir > 0 ? n + step(n) : n - step(n - 1);
  // Snap onto the step grid, so typed-in odd values join it.
  const s = step(dir > 0 ? n : n - 1);
  const snapped = dir > 0 ? Math.floor(next / s) * s : Math.ceil(next / s) * s;
  return Math.min(GOAL_MAX, Math.max(1, snapped));
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

function cleanSchedule(value: unknown): Schedule | undefined {
  const s = value as Schedule | undefined;
  if (!s || typeof s !== 'object') return undefined;
  if (s.kind === 'daily') return { kind: 'daily' };
  if (s.kind === 'weekdays' && Array.isArray(s.days)) {
    const days = [...new Set(s.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    return days.length ? { kind: 'weekdays', days } : undefined;
  }
  if (s.kind === 'weekly' && Number.isInteger(s.times)) {
    return { kind: 'weekly', times: Math.min(7, Math.max(1, s.times)) };
  }
  return undefined;
}

/**
 * Validates one stored or imported habit and fills in safe values for the
 * optional fields. Returns null if the required fields are missing or wrong.
 */
export function normalizeHabit(value: unknown): Habit | null {
  const h = value as Habit;
  if (
    !h ||
    typeof h.id !== 'string' ||
    typeof h.name !== 'string' ||
    typeof h.color !== 'string' ||
    typeof h.createdAt !== 'number' ||
    !Array.isArray(h.done) ||
    !h.done.every((d) => typeof d === 'string' && DAY_KEY.test(d))
  ) {
    return null;
  }
  const out: Habit = { id: h.id, name: h.name, color: h.color, createdAt: h.createdAt, done: [...new Set(h.done)] };
  const schedule = cleanSchedule(h.schedule);
  if (schedule) out.schedule = schedule;
  if (Number.isInteger(h.goal) && (h.goal as number) > 1) out.goal = Math.min(GOAL_MAX, h.goal as number);
  if (h.counts && typeof h.counts === 'object') {
    const counts: Record<string, number> = {};
    for (const [d, n] of Object.entries(h.counts)) {
      if (DAY_KEY.test(d) && Number.isInteger(n) && n > 0 && !out.done.includes(d)) counts[d] = n;
    }
    if (Object.keys(counts).length) out.counts = counts;
  }
  if (Array.isArray(h.skips)) {
    const skips = h.skips.filter((d) => typeof d === 'string' && DAY_KEY.test(d) && !out.done.includes(d));
    if (skips.length) out.skips = [...new Set(skips)];
  }
  if (h.archived === true) out.archived = true;
  if (Array.isArray(h.celebrated)) out.celebrated = h.celebrated.filter((n) => Number.isInteger(n));
  if (typeof h.icon === 'string' && h.icon.trim() && h.icon.length <= 16) out.icon = h.icon.trim();
  const r = h.reminder;
  if (r && Number.isInteger(r.hour) && Number.isInteger(r.minute) && r.hour >= 0 && r.hour < 24 && r.minute >= 0 && r.minute < 60) {
    out.reminder = { hour: r.hour, minute: r.minute };
  }
  if (h.kind === 'quit') {
    out.kind = 'quit';
    // A quit habit has no check-ins, goals or skips: only slips.
    out.done = [];
    delete out.counts;
    delete out.goal;
    delete out.skips;
  }
  if (Array.isArray(h.slips)) {
    const slips = [...new Set(h.slips.filter((d) => typeof d === 'string' && DAY_KEY.test(d)))].sort();
    if (slips.length) out.slips = slips;
  }
  if (typeof h.unit === 'string' && h.unit.trim() && out.goal) out.unit = h.unit.trim().slice(0, UNIT_MAX);
  if (h.notes && typeof h.notes === 'object') {
    const notes: Record<string, string> = {};
    for (const [d, text] of Object.entries(h.notes)) {
      if (DAY_KEY.test(d) && typeof text === 'string' && text.trim()) notes[d] = text.trim().slice(0, NOTE_MAX);
    }
    if (Object.keys(notes).length) out.notes = notes;
  }
  const p = h.pause;
  if (p && typeof p.from === 'string' && typeof p.to === 'string' && DAY_KEY.test(p.from) && DAY_KEY.test(p.to) && p.from <= p.to) {
    out.pause = { from: p.from, to: p.to };
  }
  if (TIMES_OF_DAY.includes(h.timeOfDay as TimeOfDay)) out.timeOfDay = h.timeOfDay;
  if (Number.isInteger(h.timer) && (h.timer as number) >= 1) out.timer = Math.min(TIMER_MAX, h.timer as number);
  return out;
}

/** What a finished timer adds to the day: its minutes for habits counted in minutes, else one check-in. */
export function timerCredit(h: Pick<Habit, 'unit' | 'goal'>, minutes: number): number {
  return h.goal && h.goal > 1 && h.unit && /^min/i.test(h.unit) ? minutes : 1;
}
