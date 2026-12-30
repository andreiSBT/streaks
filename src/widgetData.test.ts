/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fromKey } from './dates.ts';
import type { Habit } from './types.ts';
import { midnightAfter, todayProps } from './widgetData.ts';

const TODAY = '2026-03-04';
const created = fromKey('2026-02-01').getTime();
const h = (id: string, over: Partial<Habit> = {}): Habit => ({ id, name: id, color: '#3B82F6', createdAt: created, done: [], ...over });

test('summarizes progress and lists what is left', () => {
  const p = todayProps([h('A', { done: [TODAY, '2026-03-03'] }), h('B', { icon: '💧' }), h('C'), h('D'), h('E'), h('F'), h('Q', { kind: 'quit' })], TODAY);
  assert.equal(p.summary, '1 of 6 done');
  assert.deepEqual(p.pending, ['💧 B', 'C', 'D', 'E']);
  assert.equal(p.moreSmall, '+3 more');
  assert.equal(p.moreMedium, '+1 more');
  assert.equal(p.streak, 'Longest streak: 31 days'); // the quit habit, 31 days clean
  assert.equal(p.allDone, false);
});

test('all done, nothing due, archived ignored', () => {
  assert.equal(todayProps([h('A', { done: [TODAY] })], TODAY).summary, 'All done today');
  assert.equal(todayProps([h('A', { archived: true })], TODAY).summary, 'Nothing due today');
  assert.equal(todayProps([], TODAY).streak, '');
});

test('midnight after a day is local midnight', () => {
  const m = midnightAfter(TODAY);
  assert.deepEqual([m.getFullYear(), m.getMonth(), m.getDate(), m.getHours()], [2026, 2, 5, 0]);
});
