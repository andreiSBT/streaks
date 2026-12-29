// Pure edits to a habit's history, plus validation of stored or imported data.
// Rules: a day is either done, partially counted, skipped, or empty — never
// two at once. Reaching the goal moves a day from `counts` to `done`.

import { goalOf } from './schedule.ts';
import type { Habit, Schedule } from './types.ts';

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

/** +1 toward the goal; completing it marks the day done. Past the goal, wraps to empty. */
export function increment(h: Habit, day: string): Habit {
  const goal = goalOf(h);
  if (h.done.includes(day)) return { ...h, done: without(h.done, day), counts: withoutCount(h, day) };
  const next = (h.counts?.[day] ?? 0) + 1;
  if (next >= goal) return { ...h, done: [...h.done, day], counts: withoutCount(h, day), skips: without(h.skips, day) };
  return { ...h, counts: { ...(h.counts ?? {}), [day]: next }, skips: without(h.skips, day) };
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
  if (h.done.includes(day)) return toggleSkip(h, day);
  if (h.skips?.includes(day)) return toggleSkip(h, day);
  return toggleDone(h, day);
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
  if (Number.isInteger(h.goal) && (h.goal as number) > 1) out.goal = Math.min(99, h.goal as number);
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
  return out;
}
