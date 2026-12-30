/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handleTransfer, ID_LENGTH, memoryStore } from './transfer.ts';

const BASE = 'https://streaks.test/api/transfer';
const post = (body: unknown, ip = '1.1.1.1') =>
  new Request(BASE, { method: 'POST', body: JSON.stringify(body), headers: { 'x-forwarded-for': ip } });
const get = (q: string, ip = '1.1.1.1') => new Request(`${BASE}?${q}`, { headers: { 'x-forwarded-for': ip } });

test('upload, peek, download once', async () => {
  const store = memoryStore();
  const res = await handleTransfer(post({ data: 'QUJD' }), store);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const { id } = (await res.json()) as { id: string };
  assert.equal(id.length, ID_LENGTH);
  assert.deepEqual(await (await handleTransfer(get(`id=${id}&peek=1`), store)).json(), { waiting: true });
  assert.deepEqual(await (await handleTransfer(get(`id=${id.toLowerCase()}`), store)).json(), { data: 'QUJD' });
  assert.equal((await handleTransfer(get(`id=${id}`), store)).status, 404, 'second download fails');
  assert.deepEqual(await (await handleTransfer(get(`id=${id}&peek=1`), store)).json(), { waiting: false });
});

test('rejects bad input', async () => {
  const store = memoryStore();
  assert.equal((await handleTransfer(post({ data: 'not base64!' }), store)).status, 400);
  assert.equal((await handleTransfer(post({ data: 42 }), store)).status, 400);
  assert.equal((await handleTransfer(get('id=SHORT'), store)).status, 400);
  assert.equal((await handleTransfer(get('id=IIIIII'), store)).status, 400, 'letters outside the alphabet');
  assert.equal((await handleTransfer(new Request(BASE, { method: 'DELETE' }), store)).status, 405);
  assert.equal((await handleTransfer(new Request(BASE, { method: 'OPTIONS' }), store)).status, 204);
});

test('rate limits guessing codes', async () => {
  const store = memoryStore();
  let last = 0;
  for (let i = 0; i < 41; i++) last = (await handleTransfer(get('id=ABCDEF', '9.9.9.9'), store)).status;
  assert.equal(last, 429);
  assert.equal((await handleTransfer(get('id=ABCDEF', '8.8.8.8'), store)).status, 404, 'other clients unaffected');
});
