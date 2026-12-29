// Decides which reminders to send and when. Pure and shared by every
// platform: phones schedule the occurrences with the OS, the desktop app and
// browser tabs time them in-app, and the web-push server gets the rules plus
// the dates to stay quiet. Unit-tested in reminderPlan.test.ts.

import { addDays, fromKey } from './dates.ts';
import { labelOf } from './habitOps.ts';
import { scheduleOf, todayOf } from './schedule.ts';
import type { Habit } from './types.ts';

export type Time = { hour: number; minute: number };
export type SummarySetting = Time & { enabled: boolean };

/** Key of the daily summary reminder; per-habit reminders use the habit id. */
export const SUMMARY = 'summary';

/** A repeating reminder: daily, or only on some weekdays (0 = Sunday). */
export type Rule = Time & { key: string; habitId?: string; days?: number[] };

/** One reminder on one date that should actually be sent. */
export type Occurrence = Time & { key: string; date: string; habitId?: string; pending: string[] };

/** Whether a habit is still to do on `day`: due, not done, not skipped, not archived. */
export function pendingOn(h: Habit, day: string): boolean {
  if (h.archived) return false;
  const t = todayOf(h, day);
  return t.due && !t.done;
}

export function rulesFor(habits: Habit[], summary: SummarySetting): Rule[] {
  const rules: Rule[] = [];
  if (summary.enabled && habits.some((h) => !h.archived)) {
    rules.push({ key: SUMMARY, hour: summary.hour, minute: summary.minute });
  }
  for (const h of habits) {
    if (h.archived || !h.reminder) continue;
    const s = scheduleOf(h);
    rules.push({
      key: h.id,
      habitId: h.id,
      hour: h.reminder.hour,
      minute: h.reminder.minute,
      ...(s.kind === 'weekdays' ? { days: [...s.days].sort() } : {}),
    });
  }
  return rules;
}

function ruleMatchesDay(rule: Rule, day: string): boolean {
  return !rule.days || rule.days.includes(fromKey(day).getDay());
}

/**
 * Reminders to send over `days` days from `from`, oldest first. A reminder is
 * dropped on days with nothing left to do: the summary when every habit is
 * done, skipped or resting; a habit's own reminder when that habit is.
 */
export function occurrences(habits: Habit[], summary: SummarySetting, from: string, days: number): Occurrence[] {
  const rules = rulesFor(habits, summary);
  const byId = new Map(habits.map((h) => [h.id, h]));
  const out: Occurrence[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    for (const rule of rules) {
      if (!ruleMatchesDay(rule, date)) continue;
      const pending = rule.habitId
        ? [byId.get(rule.habitId)!].filter((h) => pendingOn(h, date)).map(labelOf)
        : habits.filter((h) => pendingOn(h, date)).map(labelOf);
      if (pending.length === 0) continue;
      out.push({ key: rule.key, date, hour: rule.hour, minute: rule.minute, habitId: rule.habitId, pending });
    }
  }
  return out.sort((a, b) => (a.date + pad(a.hour) + pad(a.minute)).localeCompare(b.date + pad(b.hour) + pad(b.minute)));
}

/** "key|date" for every day a rule would normally fire but has nothing to remind about. */
export function quietDates(habits: Habit[], summary: SummarySetting, from: string, days: number): string[] {
  const sent = new Set(occurrences(habits, summary, from, days).map((o) => `${o.key}|${o.date}`));
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    for (const rule of rulesFor(habits, summary)) {
      if (ruleMatchesDay(rule, date) && !sent.has(`${rule.key}|${date}`)) out.push(`${rule.key}|${date}`);
    }
  }
  return out;
}

/**
 * How many days ahead phones schedule. iOS keeps only 64 pending local
 * notifications, so more reminder rules mean a shorter window.
 */
export function horizonDays(ruleCount: number): number {
  return Math.max(3, Math.min(30, Math.floor(60 / Math.max(1, ruleCount))));
}

export type Message = { title: string; body: string; url: string };

export const SUMMARY_TITLE = 'Keep your streaks going 🔥';
export const GENERIC_BODY = "Take a moment to tick off today's habits.";

export function messageFor(o: Pick<Occurrence, 'habitId' | 'pending'>): Message {
  if (o.habitId) return { title: o.pending[0] ?? 'Habit reminder', body: 'Time to tick it off.', url: `/habit/${o.habitId}` };
  const names = o.pending;
  let body = GENERIC_BODY;
  if (names.length === 1) body = `${names[0]} is still to do today.`;
  else if (names.length <= 3) body = `${names.length} habits to go: ${list(names)}.`;
  else if (names.length > 3) body = `${names.length} habits to go: ${names.slice(0, 2).join(', ')} and ${names.length - 2} more.`;
  return { title: SUMMARY_TITLE, body, url: '/' };
}

function list(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** "20:00" → "8:00 PM" style, in the user's locale. */
export function formatTime(hour: number, minute: number): string {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
