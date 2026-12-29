/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { arrangeHome } from './homeList.ts';
import type { Habit } from './types.ts';

// 2026-03-04 is a Wednesday.
const TODAY = '2026-03-04';
const make = (id: string, extra: Partial<Habit> = {}): Habit => ({ id, name: id, color: '#000', createdAt: 0, done: [], ...extra });
const done = make('done', { done: [TODAY] });
const todo = make('todo');
const rest = make('rest', { schedule: { kind: 'weekdays', days: [1] } });
const skipped = make('skipped', { skips: [TODAY] });
const all = [done, todo, rest, skipped];
const ids = (list: Habit[]) => list.map((h) => h.id);

test('arrangeHome: defaults keep the saved order and hide nothing', () => {
  const { shown, hidden } = arrangeHome(all, TODAY, { finished: 'stay', showNotDue: true });
  assert.deepEqual(ids(shown), ['done', 'todo', 'rest', 'skipped']);
  assert.deepEqual(hidden, []);
});

test('arrangeHome: finished habits can move to the bottom or hide', () => {
  assert.deepEqual(ids(arrangeHome(all, TODAY, { finished: 'bottom', showNotDue: true }).shown), ['todo', 'rest', 'skipped', 'done']);
  const hiding = arrangeHome(all, TODAY, { finished: 'hide', showNotDue: true });
  assert.deepEqual(ids(hiding.shown), ['todo', 'rest', 'skipped']);
  assert.deepEqual(ids(hiding.hidden), ['done']);
});

test('arrangeHome: rest days can be hidden, but a skipped habit stays so the skip can be undone', () => {
  const { shown, hidden } = arrangeHome(all, TODAY, { finished: 'stay', showNotDue: false });
  assert.deepEqual(ids(shown), ['done', 'todo', 'skipped']);
  assert.deepEqual(ids(hidden), ['rest']);
});

test('arrangeHome: a weekly habit whose target is met counts as not due', () => {
  const weekly = make('weekly', { schedule: { kind: 'weekly', times: 1 }, done: ['2026-03-02'] });
  assert.deepEqual(ids(arrangeHome([weekly], TODAY, { finished: 'stay', showNotDue: false }).hidden), ['weekly']);
});
