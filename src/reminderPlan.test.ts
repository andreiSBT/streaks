/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays } from './dates.ts';
import { horizonDays, messageFor, occurrences, quietDates, rulesFor, SUMMARY } from './reminderPlan.ts';
import type { Habit } from './types.ts';

// 2026-03-04 is a Wednesday.
const TODAY = '2026-03-04';
const ON = { enabled: true, hour: 20, minute: 0 };
const OFF = { ...ON, enabled: false };

function habit(id: string, extra: Partial<Habit> = {}): Habit {
  return { id, name: id, color: '#000', createdAt: new Date(2026, 0, 1).getTime(), done: [], ...extra };
}

test('summary fires daily while something is left, and skips a day once all is done', () => {
  const read = habit('Read', { done: [TODAY] });
  const run = habit('Run', { done: [TODAY] });
  const occ = occurrences([read, run], ON, TODAY, 3);
  assert.deepEqual(occ.map((o) => o.date), [addDays(TODAY, 1), addDays(TODAY, 2)]);
  assert.deepEqual(occ[0].pending, ['Read', 'Run']);

  const halfDone = occurrences([read, habit('Run')], ON, TODAY, 1);
  assert.deepEqual(halfDone[0].pending, ['Run']);
});

test('skips, archived habits and rest days count as nothing to do', () => {
  const skipped = habit('Skipped', { skips: [TODAY] });
  const archived = habit('Old', { archived: true });
  // Mon/Fri only: Wednesday is a rest day.
  const resting = habit('Gym', { schedule: { kind: 'weekdays', days: [1, 5] } });
  assert.deepEqual(occurrences([skipped, archived, resting], ON, TODAY, 1), []);
  assert.deepEqual(quietDates([skipped, archived, resting], ON, TODAY, 1), [`${SUMMARY}|${TODAY}`]);
  // Friday: Gym is due.
  assert.equal(occurrences([resting], ON, TODAY, 3).at(-1)?.date, addDays(TODAY, 2));
});

test('a weekly habit goes quiet for the rest of the week once its target is met', () => {
  const swim = habit('Swim', { schedule: { kind: 'weekly', times: 2 }, done: ['2026-03-02', '2026-03-03'] });
  const dates = occurrences([swim], ON, TODAY, 7).map((o) => o.date);
  // Thu–Sun quiet; next Monday a new week starts.
  assert.deepEqual(dates, ['2026-03-09', '2026-03-10']);
});

test('per-habit reminders follow the habit and its weekdays', () => {
  const gym = habit('Gym', { schedule: { kind: 'weekdays', days: [5, 1] }, reminder: { hour: 7, minute: 30 } });
  const rules = rulesFor([gym], OFF);
  assert.deepEqual(rules, [{ key: 'Gym', habitId: 'Gym', hour: 7, minute: 30, days: [1, 5] }]);
  const occ = occurrences([gym], OFF, TODAY, 7);
  assert.deepEqual(occ.map((o) => o.date), ['2026-03-06', '2026-03-09']);
  assert.deepEqual(messageFor(occ[0]), { title: 'Gym', body: 'Time to tick it off.', url: '/habit/Gym' });
});

test('occurrences are ordered by date, then time', () => {
  const a = habit('A', { reminder: { hour: 21, minute: 0 } });
  const b = habit('B', { reminder: { hour: 6, minute: 5 } });
  const occ = occurrences([a, b], ON, TODAY, 1);
  assert.deepEqual(occ.map((o) => o.key), ['B', SUMMARY, 'A']);
});

test('no summary rule without active habits', () => {
  assert.deepEqual(rulesFor([], ON), []);
  assert.deepEqual(rulesFor([habit('x', { archived: true })], ON), []);
});

test('summary message lists what is left', () => {
  assert.equal(messageFor({ pending: ['Read'] }).body, 'Read is still to do today.');
  assert.equal(messageFor({ pending: ['Read', 'Run', 'Water'] }).body, '3 habits to go: Read, Run and Water.');
  assert.equal(messageFor({ pending: ['A', 'B', 'C', 'D'] }).body, '4 habits to go: A, B and 2 more.');
});

test('phones schedule fewer days when there are more reminders', () => {
  assert.equal(horizonDays(1), 30);
  assert.equal(horizonDays(4), 15);
  assert.equal(horizonDays(40), 3);
});
