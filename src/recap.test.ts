/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fromKey } from './dates.ts';
import { periodRange, recap, recapText, shiftPeriod } from './recap.ts';
import type { Habit } from './types.ts';

const TODAY = '2026-03-10';
const created = fromKey('2026-01-15').getTime();
const h = (over: Partial<Habit>): Habit => ({ id: 'x', name: 'X', color: '#3B82F6', createdAt: created, done: [], ...over });

test('period ranges and shifting', () => {
  assert.deepEqual(periodRange({ kind: 'month', anchor: '2026-02-14' }), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(periodRange({ kind: 'year', anchor: '2026-02-14' }), { from: '2026-01-01', to: '2026-12-31' });
  assert.equal(shiftPeriod({ kind: 'month', anchor: '2026-01-31' }, -1).anchor, '2025-12-01');
  assert.equal(shiftPeriod({ kind: 'year', anchor: '2026-05-05' }, 1).anchor, '2027-01-01');
});

test('a month recap counts check-ins, completion, perfect days and the top habit', () => {
  const a = h({ id: 'a', name: 'Read', done: ['2026-02-01', '2026-02-02', '2026-02-03', '2026-01-31'] });
  const b = h({ id: 'b', name: 'Walk', done: ['2026-02-01', '2026-02-02'], skips: ['2026-02-03'] });
  const r = recap([a, b], { kind: 'month', anchor: '2026-02-01' }, TODAY);
  assert.equal(r.checkins, 5);
  // Due: Read 28 days, Walk 27 (one skipped) → 5 of 55.
  assert.equal(Math.round(r.rate! * 55), 5);
  // Feb 1–2 both done; Feb 3 only Read was due and was done.
  assert.equal(r.perfectDays, 3);
  assert.equal(r.top?.name, 'Read');
  assert.ok(r.hasData);
});

test('the current month counts up to today, and today only once done', () => {
  const a = h({ done: ['2026-03-09'] });
  const r = recap([a], { kind: 'month', anchor: TODAY }, TODAY);
  // Mar 1–9 due (today not done yet).
  assert.equal(Math.round(r.rate! * 9), 1);
});

test('quit habits add clean days; nothing before a habit existed', () => {
  const q = h({ kind: 'quit', slips: ['2026-03-02'] });
  const r = recap([q], { kind: 'month', anchor: TODAY }, TODAY);
  assert.equal(r.cleanDays, 8); // Mar 1–9 minus one slip
  assert.equal(r.rate, null);
  assert.equal(recap([q], { kind: 'month', anchor: '2025-12-01' }, TODAY).hasData, false);
  assert.match(recapText(r), /8 clean days/);
});
