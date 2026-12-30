/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { setWeekStart } from './dates.ts';
import { roForm, setLanguage, t, tn } from './i18n.ts';
import { RO, RO_PLURALS } from './i18n.ro.ts';
import { periodTitle, recapText, type Recap } from './recap.ts';
import { formatTime, messageFor } from './reminderPlan.ts';
import { describeSchedule, formatStreak } from './schedule.ts';
import { describeTemplate, templates } from './templates.ts';

test('English passes through, Romanian looks up, placeholders fill', () => {
  setLanguage('en');
  assert.equal(t('Skip today'), 'Skip today');
  assert.equal(t('Hello {name}', { name: 'Ana' }), 'Hello Ana');
  setLanguage('ro');
  assert.equal(t('Skip today'), 'Sari peste azi');
  assert.equal(t('Not translated yet'), 'Not translated yet');
  setLanguage('en');
});

test('Romanian plurals follow the one / few / "de" rule', () => {
  assert.deepEqual([0, 1, 2, 19, 20, 21, 100, 101, 119, 120].map(roForm), [1, 0, 1, 1, 2, 2, 2, 1, 1, 2]);
  setLanguage('ro');
  assert.equal(tn(1, '{n} day', '{n} days'), '1 zi');
  assert.equal(tn(5, '{n} day', '{n} days'), '5 zile');
  assert.equal(tn(20, '{n} day', '{n} days'), '20 de zile');
  setLanguage('en');
  assert.equal(tn(1, '{n} day', '{n} days'), '1 day');
  assert.equal(tn(5, '{n} day', '{n} days'), '5 days');
});

test('every Romanian entry keeps the placeholders of its English key', () => {
  const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const [en, ro] of Object.entries(RO)) assert.equal(names(ro), names(en), `"${en}" → "${ro}"`);
  // The `one` form may spell out the number ("O dată pe săptămână"), so it may leave out {n}.
  const withoutN = (s: string) => names(s).split(',').filter((x) => x && x !== 'n').join();
  for (const [en, [one, ...rest]] of Object.entries(RO_PLURALS)) {
    assert.equal(withoutN(one), withoutN(en), `"${en}" → "${one}"`);
    for (const f of rest) assert.equal(names(f), names(en), `"${en}" → "${f}"`);
  }
});

test('Romanian uses comma-below ș and ț, never the cedilla forms', () => {
  const all = [...Object.values(RO), ...Object.values(RO_PLURALS).flat()].join('\n');
  assert.doesNotMatch(all, /[şţŞŢ]/);
});

test('streaks, schedules and templates read naturally in Romanian', () => {
  setLanguage('ro');
  try {
    assert.equal(formatStreak(1, 'day'), '1 zi');
    assert.equal(formatStreak(5, 'day'), '5 zile');
    assert.equal(formatStreak(20, 'day'), '20 de zile');
    assert.equal(formatStreak(2, 'week'), '2 săptămâni');
    assert.equal(describeSchedule({ kind: 'weekdays', days: [1, 2, 3, 4, 5] }), 'În zilele lucrătoare');
    assert.equal(describeSchedule({ kind: 'weekdays', days: [5, 1, 3] }), 'Lun, Mie, Vin');
    assert.equal(describeSchedule({ kind: 'weekly', times: 1 }), 'O dată pe săptămână');
    assert.equal(describeSchedule({ kind: 'weekly', times: 3 }), 'De 3 ori pe săptămână');
    const water = templates()[0];
    assert.equal(water.name, 'Bea apă');
    assert.equal(describeTemplate(water), '8 pahare pe zi');
  } finally {
    setLanguage('en');
  }
  assert.equal(templates()[0].name, 'Drink water');
});

test('reminders and recaps are written in the current language', () => {
  setLanguage('ro');
  try {
    assert.deepEqual(messageFor({ pending: ['Citit', 'Alergat'] }), {
      title: 'Ține-ți seriile în viață 🔥',
      body: 'Mai ai 2 obiceiuri: Citit și Alergat.',
      url: '/',
    });
    assert.equal(messageFor({ pending: ['Citit'] }).body, 'Citit mai e de făcut azi.');
    assert.equal(messageFor({ pending: ['A', 'B', 'C', 'D', 'E'] }).body, 'Mai ai 5 de făcut: A, B și încă 3.');
    assert.equal(messageFor({ habitId: 'x', pending: [] }).title, 'Memento pentru obicei');
    assert.equal(formatTime(20, 0), '20:00');
    assert.equal(periodTitle({ kind: 'month', anchor: '2026-12-05' }), 'Decembrie 2026');
    const r: Recap = { from: '2026-12-01', to: '2026-12-31', title: 'Decembrie 2026', checkins: 21, rate: 0.5, perfectDays: 1, top: null, cleanDays: 0, notes: 0, hasData: true };
    assert.equal(recapText(r), 'Rezumatul meu Streaks: Decembrie 2026 🔥\n21 de bifări\n50% realizare\n1 zi perfectă');
  } finally {
    setLanguage('en');
  }
  assert.equal(messageFor({ pending: ['Read'] }).body, 'Read is still to do today.');
});

test('the week start setting and Romanian weekday names work together', () => {
  setLanguage('ro');
  setWeekStart(0);
  try {
    assert.equal(describeSchedule({ kind: 'weekdays', days: [0, 6] }), 'În weekend');
    assert.equal(describeSchedule({ kind: 'weekdays', days: [0, 3] }), 'Mie, Dum');
  } finally {
    setWeekStart(1);
    setLanguage('en');
  }
});
