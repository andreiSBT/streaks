import assert from 'node:assert/strict';
import { test } from 'node:test';

import { markFromReminder } from './habitOps.ts';
import { emptyQueue, enqueue, parseQueue, take } from './doneQueue.ts';
import type { Habit } from './types.ts';

const habit = (extra: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'Read', color: '#000', createdAt: 0, done: [], ...extra });
const tap1 = { id: 'n1', habitId: 'h', date: '2026-12-31' };

test('a tap is queued once, then taken and remembered', () => {
  let q = enqueue(emptyQueue(), tap1);
  q = enqueue(q, tap1);
  assert.equal(q.pending.length, 1);
  const { entries, next } = take(q);
  assert.deepEqual(entries, [tap1]);
  assert.deepEqual(next.pending, []);
  // Reported again later (listener and background task): ignored.
  assert.deepEqual(enqueue(next, tap1).pending, []);
});

test('damaged saved data is cleaned up', () => {
  const q = parseQueue({ pending: [tap1, { id: 1 }, { id: 'x', habitId: 'h', date: 'soon' }], handled: ['a', 2] });
  assert.deepEqual(q, { pending: [tap1], handled: ['a'] });
  assert.deepEqual(parseQueue(null), emptyQueue());
});

test('only the last 100 handled ids are kept', () => {
  let q = emptyQueue();
  for (let i = 0; i < 150; i++) q = take(enqueue(q, { ...tap1, id: `n${i}` })).next;
  assert.equal(q.handled.length, 100);
  assert.equal(q.handled[0], 'n50');
});

test('Done on a reminder ticks a habit but never unticks it', () => {
  const day = '2026-12-31';
  const once = markFromReminder(habit(), day);
  assert.deepEqual(once.done, [day]);
  assert.equal(markFromReminder(once, day), once);
});

test('Done on a counted habit adds one', () => {
  const day = '2026-12-31';
  const h = markFromReminder(habit({ goal: 8, counts: { [day]: 3 } }), day);
  assert.equal(h.counts?.[day], 4);
  assert.deepEqual(h.done, []);
  const last = markFromReminder(habit({ goal: 8, counts: { [day]: 7 } }), day);
  assert.deepEqual(last.done, [day]);
});

test('Done is ignored for quit and archived habits', () => {
  const q = habit({ kind: 'quit' });
  assert.equal(markFromReminder(q, '2026-12-31'), q);
  const a = habit({ archived: true });
  assert.equal(markFromReminder(a, '2026-12-31'), a);
});

test('repeats that slipped into the queue are applied once', () => {
  const q = { pending: [tap1, tap1, { ...tap1, id: 'old' }], handled: ['old'] };
  const { entries, next } = take(q);
  assert.deepEqual(entries, [tap1]);
  assert.deepEqual(next.handled, ['old', 'n1']);
});
