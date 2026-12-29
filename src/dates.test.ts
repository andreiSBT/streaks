/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, lastDays, msUntilNext, setWeekStart, startOfWeek, weekdayOrder, weekGrid } from './dates.ts';

const T = '2026-03-01';

test('addDays crosses month and leap boundaries', () => {
  assert.equal(addDays(T, -1), '2026-02-28');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('lastDays ends today, oldest first', () => {
  assert.deepEqual(lastDays(3, T), ['2026-02-27', '2026-02-28', '2026-03-01']);
});

test('weekGrid ends with the week containing today, Monday first', () => {
  // 2026-03-01 is a Sunday.
  const grid = weekGrid(2, T);
  assert.equal(grid.length, 2);
  assert.equal(grid[1][0], '2026-02-23');
  assert.equal(grid[1][6], T);
  assert.equal(grid[0][0], '2026-02-16');
});

test('weeks can start on Sunday instead', () => {
  setWeekStart(0);
  try {
    assert.deepEqual(weekdayOrder(), [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(startOfWeek(T), T, 'a Sunday starts its own week');
    assert.equal(startOfWeek('2026-03-07'), T, 'the Saturday after belongs to it');
    const grid = weekGrid(1, '2026-03-04');
    assert.deepEqual([grid[0][0], grid[0][6]], [T, '2026-03-07']);
  } finally {
    setWeekStart(1);
  }
  assert.equal(startOfWeek(T), '2026-02-23', 'back to Monday-first');
});

test('msUntilNext picks later today, or tomorrow once the time has passed', () => {
  const now = new Date(2026, 2, 1, 19, 30);
  assert.equal(msUntilNext(20, 0, now), 30 * 60_000);
  assert.equal(msUntilNext(19, 30, now), 24 * 3_600_000);
  assert.equal(msUntilNext(8, 0, now), 12.5 * 3_600_000);
});
