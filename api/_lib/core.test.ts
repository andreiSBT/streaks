/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dueRules, localNow, mergeUpdate, parseUpdate, type PushRecord, type Update } from './core.ts';

const sub = { endpoint: 'https://push.example.com/abc', keys: { p256dh: 'p', auth: 'a' } };
const update: Update = {
  subscription: sub,
  tz: 'Europe/Bucharest',
  rules: [{ key: 'summary', hour: 20, minute: 0 }],
  quiet: [],
};
// 2026-03-04 (a Wednesday) at 18:05 UTC = 20:05 in Bucharest (UTC+2).
const at = (hhmm: string, day = '2026-03-04') => new Date(`${day}T${hhmm}:00Z`);

test('localNow converts to the time zone, including weekday', () => {
  assert.deepEqual(localNow('Europe/Bucharest', at('18:05')), { date: '2026-03-04', weekday: 3, minutes: 20 * 60 + 5 });
  assert.deepEqual(localNow('America/New_York', at('03:00')), { date: '2026-03-03', weekday: 2, minutes: 22 * 60 });
});

test('a reminder is due once its time passes, and only once a day', () => {
  const rec = mergeUpdate(null, update, at('12:00'));
  assert.deepEqual(dueRules(rec, at('17:59')), []);
  const due = dueRules(rec, at('18:05'));
  assert.equal(due.length, 1);
  assert.equal(due[0].date, '2026-03-04');
  const sent: PushRecord = { ...rec, sent: { summary: '2026-03-04' } };
  assert.deepEqual(dueRules(sent, at('18:20')), []);
  // Next day it's due again.
  assert.equal(dueRules(sent, at('18:05', '2026-03-05')).length, 1);
});

test('quiet days, other weekdays and very late runs send nothing', () => {
  const quiet = mergeUpdate(null, { ...update, quiet: ['summary|2026-03-04'] }, at('12:00'));
  assert.deepEqual(dueRules(quiet, at('18:05')), []);
  const fridays = mergeUpdate(null, { ...update, rules: [{ key: 'gym', hour: 20, minute: 0, days: [5] }] }, at('12:00'));
  assert.deepEqual(dueRules(fridays, at('18:05')), []);
  const rec = mergeUpdate(null, update, at('12:00'));
  assert.deepEqual(dueRules(rec, at('20:30')), []); // 2.5 hours late
});

test("turning a reminder on after its time doesn't fire it today", () => {
  const rec = mergeUpdate(null, update, at('18:10')); // 20:10 local
  assert.deepEqual(rec.sent, { summary: '2026-03-04' });
  // Unchanged rules keep their sent date; moved ones are re-evaluated.
  const again = mergeUpdate(rec, update, at('18:30'));
  assert.deepEqual(again.sent, { summary: '2026-03-04' });
  const later = mergeUpdate(rec, { ...update, rules: [{ key: 'summary', hour: 21, minute: 0 }] }, at('18:30'));
  assert.deepEqual(later.sent, {});
});

test('parseUpdate rejects bad input', () => {
  assert.ok(parseUpdate(update));
  assert.equal(parseUpdate({ ...update, tz: 'Mars/Olympus' }), null);
  assert.equal(parseUpdate({ ...update, subscription: { ...sub, endpoint: 'http://insecure' } }), null);
  assert.equal(parseUpdate({ ...update, rules: [{ key: 'x', hour: 24, minute: 0 }] }), null);
  assert.equal(parseUpdate({ ...update, rules: [{ key: 'a b', hour: 1, minute: 0 }] }), null);
  assert.equal(parseUpdate({ ...update, quiet: ['summary|tomorrow'] }), null);
  assert.equal(parseUpdate(null), null);
});
