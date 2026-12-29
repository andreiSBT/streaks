/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, fromKey, setWeekStart } from './dates.ts';
import { summarize, weekdayRates, weeklyTrend } from './insights.ts';
import { weekStartOf } from './schedule.ts';
import type { Habit } from './types.ts';

const TODAY = '2026-03-04'; // Wednesday
const thisMon = weekStartOf(TODAY);
const lastMon = addDays(thisMon, -7);

const daily = (done: string[], created = lastMon): Habit => ({
  id: 'd',
  name: 'Daily',
  color: '#000000',
  createdAt: fromKey(created).getTime(),
  done,
});

test('weeklyTrend: last full week and the open current week', () => {
  const h = daily([lastMon, addDays(lastMon, 1), addDays(lastMon, 2), thisMon]);
  const [prev, current] = weeklyTrend([h], TODAY, 2);
  assert.equal(prev.week, lastMon);
  assert.deepEqual([prev.hit, prev.due], [3, 7]);
  // Mon done, Tue missed, today (Wed) still due.
  assert.deepEqual([current.hit, current.due], [1, 3]);
});

test('weeklyTrend: weeks before any habit existed have no rate', () => {
  const [before] = weeklyTrend([daily([], thisMon)], TODAY, 3);
  assert.equal(before.rate, null);
});

test('weekdayRates: groups by day of week, Monday first', () => {
  const points = weekdayRates([daily([lastMon, thisMon])], TODAY, 2);
  assert.equal(points[0].label, 'Mon');
  assert.deepEqual([points[0].hit, points[0].due], [2, 2]);
  assert.deepEqual([points[1].hit, points[1].due], [0, 2]);
  assert.equal(points[2].due, 1, 'today (Wed) is open, so only last Wednesday counts');
});

test('weekdayRates: follows a Sunday-first week when set', () => {
  setWeekStart(0);
  try {
    const points = weekdayRates([daily([lastMon, thisMon])], TODAY, 2);
    assert.deepEqual(points.map((p) => p.label), ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    assert.equal(points[1].hit, 2);
  } finally {
    setWeekStart(1);
  }
});

test('summarize: totals and the longest current streak', () => {
  const s = summarize([daily([addDays(TODAY, -1), addDays(TODAY, -2)]), { ...daily([TODAY]), name: 'Other' }], TODAY);
  assert.equal(s.totalCheckins, 3);
  assert.equal(s.activeHabits, 2);
  assert.deepEqual(s.topStreak, { name: 'Daily', current: 2, unit: 'day' });
});
