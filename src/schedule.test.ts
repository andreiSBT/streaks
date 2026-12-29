/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, fromKey } from './dates.ts';
import {
  completionRate,
  dayState,
  describeSchedule,
  milestoneToCelebrate,
  weekStartOf,
  streakOf,
  todayOf,
} from './schedule.ts';
import type { Habit, Schedule } from './types.ts';

// 2026-03-04 is a Wednesday.
const TODAY = '2026-03-04';
const ago = (n: number) => addDays(TODAY, -n);

function habit(done: string[], extra: Partial<Habit> = {}): Habit {
  return { id: 'h', name: 'Test', color: '#000000', createdAt: fromKey(ago(60)).getTime(), done, ...extra };
}

test('daily: streak counts back from yesterday when today is open', () => {
  assert.deepEqual(streakOf(habit([ago(1), ago(2), ago(3)]), TODAY), { current: 3, best: 3, unit: 'day' });
  assert.equal(streakOf(habit([TODAY, ago(1)]), TODAY).current, 2);
  assert.equal(streakOf(habit([ago(2), ago(3)]), TODAY).current, 0, 'a missed yesterday breaks it');
});

test('daily: best streak survives a later break', () => {
  const s = streakOf(habit([ago(10), ago(9), ago(8), ago(7), ago(1)]), TODAY);
  assert.equal(s.best, 4);
  assert.equal(s.current, 1);
});

test('skipped days pause a streak without breaking or adding to it', () => {
  const s = streakOf(habit([ago(1), ago(3), ago(4)], { skips: [ago(2)] }), TODAY);
  assert.equal(s.current, 3);
});

test('weekdays: rest days neither break nor count', () => {
  // Mon/Wed/Fri. TODAY is Wed; ago(2)=Mon, ago(5)=Fri, ago(7)=Wed.
  const schedule: Schedule = { kind: 'weekdays', days: [1, 3, 5] };
  const s = streakOf(habit([ago(2), ago(5), ago(7)], { schedule }), TODAY);
  assert.equal(s.current, 3);
  // Missing a scheduled Monday breaks it.
  assert.equal(streakOf(habit([ago(5), ago(7)], { schedule }), TODAY).current, 0);
  // Doing it on a rest day is a bonus that counts.
  assert.equal(streakOf(habit([ago(1), ago(2)], { schedule }), TODAY).current, 2);
});

test('weekly: streak is in weeks; the current week never breaks it', () => {
  const schedule: Schedule = { kind: 'weekly', times: 2 };
  const thisMon = weekStartOf(TODAY);
  const lastMon = addDays(thisMon, -7);
  const prevMon = addDays(thisMon, -14);
  const h = habit([addDays(lastMon, 0), addDays(lastMon, 3), addDays(prevMon, 1), addDays(prevMon, 2)], {
    schedule,
    createdAt: fromKey(prevMon).getTime(),
  });
  assert.deepEqual(streakOf(h, TODAY), { current: 2, best: 2, unit: 'week' });
  // Meeting this week's target adds to it.
  const h2 = { ...h, done: [...h.done, addDays(thisMon, 0), addDays(thisMon, 1)] };
  assert.equal(streakOf(h2, TODAY).current, 3);
  // Falling short in a finished week breaks it.
  const h3 = { ...h, done: [addDays(lastMon, 0), addDays(prevMon, 1), addDays(prevMon, 2)] };
  assert.equal(streakOf(h3, TODAY).current, 0);
});

test('weekly: skips lower that week’s target; a mid-week start is not a miss', () => {
  const schedule: Schedule = { kind: 'weekly', times: 3 };
  const lastMon = addDays(weekStartOf(TODAY), -7);
  const h = habit([lastMon, addDays(lastMon, 1)], { schedule, skips: [addDays(lastMon, 4)], createdAt: fromKey(lastMon).getTime() });
  assert.equal(streakOf(h, TODAY).current, 1);
  const lateStart = habit([], { schedule, createdAt: fromKey(addDays(lastMon, 5)).getTime() });
  assert.equal(streakOf(lateStart, TODAY).current, 0);
  assert.equal(streakOf({ ...lateStart, done: [weekStartOf(TODAY), addDays(weekStartOf(TODAY), 1), TODAY] }, TODAY).current, 1);
});

test('completionRate ignores rest and skipped days, and today until done', () => {
  const created = fromKey(ago(3)).getTime();
  assert.equal(completionRate(habit([ago(1), ago(2)], { createdAt: created }), TODAY).rate, 2 / 3);
  assert.equal(completionRate(habit([ago(1), ago(2), TODAY], { createdAt: created }), TODAY).rate, 3 / 4);
  assert.equal(completionRate(habit([ago(1)], { createdAt: created, skips: [ago(2)] }), TODAY).rate, 1 / 2);
  assert.equal(completionRate(habit([], { createdAt: fromKey(TODAY).getTime() }), TODAY).rate, 0);
});

test('todayOf: rest days and skips are not due; weekly is due until the target is met', () => {
  const restDay = todayOf(habit([], { schedule: { kind: 'weekdays', days: [1] } }), TODAY);
  assert.equal(restDay.rest, true);
  assert.equal(restDay.due, false);
  assert.equal(todayOf(habit([], { skips: [TODAY] }), TODAY).due, false);
  const weekly = habit([weekStartOf(TODAY)], { schedule: { kind: 'weekly', times: 1 } });
  assert.equal(todayOf(weekly, TODAY).due, false);
  assert.deepEqual(todayOf(weekly, TODAY).week, { done: 1, target: 1 });
});

test('count goals: partial progress shows as partial and does not count as done', () => {
  const h = habit([], { goal: 8, counts: { [TODAY]: 3 } });
  assert.equal(dayState(h, TODAY), 'partial');
  assert.equal(todayOf(h, TODAY).count, 3);
  assert.equal(todayOf(h, TODAY).done, false);
});

test('milestones celebrate the highest newly reached one, once', () => {
  const week = Array.from({ length: 8 }, (_, i) => ago(i));
  assert.equal(milestoneToCelebrate(habit(week), TODAY), 7);
  assert.equal(milestoneToCelebrate(habit(week, { celebrated: [7] }), TODAY), null);
  assert.equal(milestoneToCelebrate(habit(week.slice(0, 5)), TODAY), null);
});

test('describeSchedule reads naturally', () => {
  assert.equal(describeSchedule({ kind: 'daily' }), 'Every day');
  assert.equal(describeSchedule({ kind: 'weekdays', days: [5, 1, 3] }), 'Mon, Wed, Fri');
  assert.equal(describeSchedule({ kind: 'weekdays', days: [1, 2, 3, 4, 5] }), 'Weekdays');
  assert.equal(describeSchedule({ kind: 'weekly', times: 3 }), '3 times a week');
});
