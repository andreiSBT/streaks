/// <reference types="node" />
// Notes, pauses, quit habits, amounts and time-of-day groups.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, fromKey, toKey } from './dates.ts';
import { endPause, increment, normalizeHabit, pausedOn, setNote, startPause, stepGoal, toggleSlip } from './habitOps.ts';
import { arrangeHome, groupByTime } from './homeList.ts';
import { pendingOn } from './reminderPlan.ts';
import { completionRate, dayState, streakOf, todayOf } from './schedule.ts';
import type { Habit } from './types.ts';

const TODAY = '2026-03-04';
const ago = (n: number) => addDays(TODAY, -n);
const createdDaysAgo = (n: number) => fromKey(ago(n)).getTime();
const base: Habit = { id: 'h', name: 'Read', color: '#3B82F6', createdAt: createdDaysAgo(10), done: [] };

test('adding several at once completes the day, and leaves a finished day alone', () => {
  let h: Habit = { ...base, goal: 8 };
  h = increment(h, TODAY, 5);
  assert.deepEqual(h.counts, { [TODAY]: 5 });
  h = increment(h, TODAY, 5);
  assert.deepEqual([h.done, h.counts], [[TODAY], {}]);
  assert.equal(increment(h, TODAY, 5), h);
});

test('goal steps grow with the number and stay in range', () => {
  assert.equal(stepGoal(1, 1), 2);
  assert.equal(stepGoal(10, 1), 15);
  assert.equal(stepGoal(15, -1), 10);
  assert.equal(stepGoal(10, -1), 9);
  assert.equal(stepGoal(50, 1), 60);
  assert.equal(stepGoal(200, 1), 250);
  assert.equal(stepGoal(1000, 1), 1000);
  assert.equal(stepGoal(1, -1), 1);
  assert.equal(stepGoal(12, 1), 15, 'odd values snap onto the grid');
});

test('notes are trimmed, capped and cleared when blank', () => {
  let h = setNote(base, TODAY, '  ran 5 km  ');
  assert.deepEqual(h.notes, { [TODAY]: 'ran 5 km' });
  h = setNote(h, TODAY, '   ');
  assert.equal(h.notes, undefined);
  assert.equal(setNote(base, TODAY, 'x'.repeat(400)).notes?.[TODAY].length, 280);
});

test('a pause skips its days, keeps the streak, and ending it frees today', () => {
  const h: Habit = { ...base, done: [ago(3), ago(2), ago(1)] };
  const paused = startPause(h, TODAY, addDays(TODAY, 6));
  assert.equal(paused.skips?.length, 7);
  assert.ok(pausedOn(paused, addDays(TODAY, 3)));
  assert.equal(todayOf(paused, TODAY).due, false);
  assert.equal(pendingOn(paused, addDays(TODAY, 2)), false, 'no reminders while paused');
  // Five days into the pause the streak is intact.
  assert.equal(streakOf(paused, addDays(TODAY, 5)).current, 3);
  const resumed = endPause(paused, TODAY);
  assert.equal(resumed.pause, undefined);
  assert.equal(resumed.skips, undefined);
  assert.equal(todayOf(resumed, TODAY).due, true);
});

test('ending a pause keeps its past days skipped', () => {
  const paused = startPause(base, ago(2), addDays(TODAY, 2));
  const resumed = endPause(paused, TODAY);
  assert.deepEqual(resumed.skips, [ago(2), ago(1)]);
});

test('quit habits count days since the last slip', () => {
  const q: Habit = { ...base, kind: 'quit', createdAt: createdDaysAgo(20) };
  assert.deepEqual(streakOf(q, TODAY), { current: 20, best: 20, unit: 'day' });
  const slipped = { ...q, slips: [ago(12), ago(4)] };
  assert.deepEqual(streakOf(slipped, TODAY), { current: 4, best: 8, unit: 'day' });
  assert.equal(streakOf(toggleSlip(slipped, TODAY), TODAY).current, 0);
  assert.equal(toggleSlip(toggleSlip(q, TODAY), TODAY).slips, undefined, 'tapping again undoes it');
  assert.equal(dayState(slipped, ago(4)), 'slipped');
  assert.equal(dayState(slipped, ago(5)), 'done');
  assert.equal(dayState(slipped, ago(30)), 'empty');
  const t = todayOf(slipped, TODAY);
  assert.equal(t.due, false);
  assert.equal(pendingOn(slipped, TODAY), false);
  // 30 days back from yesterday: 2 slips → 28 clean.
  const rate = completionRate({ ...slipped, createdAt: createdDaysAgo(40) }, TODAY);
  assert.equal(Math.round(rate.rate * 30), 28);
});

test('quit habits always show on the home screen', () => {
  const q: Habit = { ...base, id: 'q', kind: 'quit' };
  const { shown, hidden } = arrangeHome([q], TODAY, { finished: 'hide', showNotDue: false });
  assert.deepEqual([shown.length, hidden.length], [1, 0]);
});

test('time-of-day groups keep order and drop empty groups', () => {
  const a: Habit = { ...base, id: 'a', timeOfDay: 'evening' };
  const b: Habit = { ...base, id: 'b' };
  const c: Habit = { ...base, id: 'c', timeOfDay: 'morning' };
  const d: Habit = { ...base, id: 'd', timeOfDay: 'evening' };
  assert.deepEqual(
    groupByTime([a, b, c, d]).map((g) => [g.key, g.habits.map((h) => h.id)]),
    [['morning', ['c']], ['evening', ['a', 'd']], ['anytime', ['b']]],
  );
});

test('normalizeHabit keeps valid new fields and drops bad ones', () => {
  const h = normalizeHabit({
    ...base,
    goal: 8,
    unit: '  glasses ',
    notes: { [TODAY]: ' good ', bad: 'x', [ago(1)]: '  ' },
    pause: { from: TODAY, to: ago(1) },
    timeOfDay: 'noon',
    timer: 500,
  })!;
  assert.equal(h.unit, 'glasses');
  assert.deepEqual(h.notes, { [TODAY]: 'good' });
  assert.equal(h.pause, undefined, 'a pause that ends before it starts');
  assert.equal(h.timeOfDay, undefined);
  assert.equal(h.timer, 180);
  assert.equal(normalizeHabit({ ...base, unit: 'min' })!.unit, undefined, 'a unit needs a goal');
  const q = normalizeHabit({ ...base, kind: 'quit', done: [TODAY], goal: 3, slips: [TODAY, TODAY, 'nope'] })!;
  assert.deepEqual([q.done, q.goal, q.slips], [[], undefined, [TODAY]]);
  assert.equal(toKey(fromKey(TODAY)), TODAY);
});
