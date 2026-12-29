/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_SETTINGS, normalizeSettings } from './settings.ts';

test('normalizeSettings fills in defaults for settings saved by older versions', () => {
  const old = { theme: 'dark', reminder: { enabled: true, hour: 7, minute: 30 } };
  assert.deepEqual(normalizeSettings(old), { ...DEFAULT_SETTINGS, theme: 'dark', reminder: { enabled: true, hour: 7, minute: 30 } });
});

test('normalizeSettings replaces damaged values instead of trusting them', () => {
  const bad = { theme: 'neon', reminder: { enabled: true, hour: 25, minute: 0 }, weekStart: 3, finished: 'gone', showNotDue: 'yes', haptics: null };
  assert.deepEqual(normalizeSettings(bad), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings('nope'), DEFAULT_SETTINGS);
});

test('normalizeSettings keeps every valid choice', () => {
  const custom = { ...DEFAULT_SETTINGS, weekStart: 0, finished: 'hide', showNotDue: false, weekStrip: false, celebrations: false, haptics: false };
  assert.deepEqual(normalizeSettings(custom), custom);
});
