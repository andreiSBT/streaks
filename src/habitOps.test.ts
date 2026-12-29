/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cycleDay, decrement, increment, labelOf, normalizeHabit, toggleDone, toggleSkip } from './habitOps.ts';
import type { Habit } from './types.ts';

const D = '2026-03-04';
const base: Habit = { id: 'h', name: 'Water', color: '#3B82F6', createdAt: 0, done: [] };

test('increment counts up, completes at the goal, then wraps to empty', () => {
  let h: Habit = { ...base, goal: 3 };
  h = increment(h, D);
  h = increment(h, D);
  assert.deepEqual([h.done, h.counts], [[], { [D]: 2 }]);
  h = increment(h, D);
  assert.deepEqual([h.done, h.counts], [[D], {}]);
  h = increment(h, D);
  assert.deepEqual([h.done, h.counts], [[], {}]);
});

test('decrement steps back from a completed day', () => {
  const h = decrement({ ...base, goal: 3, done: [D] }, D);
  assert.deepEqual([h.done, h.counts], [[], { [D]: 2 }]);
  assert.equal(decrement(base, D), base, 'nothing to remove');
});

test('a goal of 1 behaves like a plain tick', () => {
  assert.deepEqual(increment(base, D).done, [D]);
  assert.deepEqual(toggleDone(toggleDone(base, D), D).done, []);
});

test('skipping clears progress, and completing clears a skip', () => {
  const skipped = toggleSkip({ ...base, goal: 4, counts: { [D]: 2 } }, D);
  assert.deepEqual([skipped.skips, skipped.counts], [[D], {}]);
  assert.deepEqual(toggleDone(skipped, D).skips, []);
});

test('calendar cycle: empty → done → skipped → empty', () => {
  const a = cycleDay(base, D);
  const b = cycleDay(a, D);
  const c = cycleDay(b, D);
  assert.deepEqual([a.done, a.skips ?? []], [[D], []]);
  assert.deepEqual([b.done, b.skips], [[], [D]]);
  assert.deepEqual([c.done, c.skips], [[], []]);
});

test('normalizeHabit accepts old data and cleans bad optional fields', () => {
  assert.deepEqual(normalizeHabit({ ...base, done: [D] }), { ...base, done: [D] });
  const cleaned = normalizeHabit({
    ...base,
    done: [D],
    schedule: { kind: 'weekdays', days: [1, 1, 9, 3] },
    goal: 1.5,
    counts: { [D]: 2, bad: 1 },
    skips: [D, '2026-03-05'],
  });
  assert.deepEqual(cleaned?.schedule, { kind: 'weekdays', days: [1, 3] });
  assert.equal(cleaned?.goal, undefined);
  assert.equal(cleaned?.counts, undefined, 'counts on a done day are dropped');
  assert.deepEqual(cleaned?.skips, ['2026-03-05']);
  assert.equal(normalizeHabit({ name: 'x' }), null);
});

test('normalizeHabit keeps a short emoji icon and drops anything else', () => {
  assert.equal(normalizeHabit({ ...base, done: [], icon: '📚' })?.icon, '📚');
  assert.equal(normalizeHabit({ ...base, done: [], icon: '  ' })?.icon, undefined);
  assert.equal(normalizeHabit({ ...base, done: [], icon: 42 })?.icon, undefined);
  assert.equal(normalizeHabit({ ...base, done: [], icon: 'x'.repeat(40) })?.icon, undefined);
});

test('labelOf puts the icon before the name', () => {
  assert.equal(labelOf({ name: 'Read', icon: '📚' }), '📚 Read');
  assert.equal(labelOf({ name: 'Read' }), 'Read');
});
