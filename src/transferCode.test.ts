/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { formatCode, parseCode, secretFrom, transferLink } from './transferCode.ts';

test('codes format, parse back, and forgive typing', () => {
  const secret = secretFrom(new Uint8Array([0, 31, 32, 255, 10, 20, 30, 40, 50, 60]));
  assert.equal(secret, '0Z0ZAMY8JW');
  const code = formatCode('ABC123', secret);
  assert.equal(code, 'ABC1-230Z-0ZAM-Y8JW');
  assert.deepEqual(parseCode(code), { id: 'ABC123', secret });
  assert.deepEqual(parseCode(' abc1 230z 0zam y8jw '), { id: 'ABC123', secret });
  assert.deepEqual(parseCode('ABCI-23OZ-0ZAM-Y8JW'), { id: 'ABC123', secret: '0Z0ZAMY8JW' }, 'I→1, O→0');
  assert.deepEqual(parseCode(transferLink('https://x.app', 'ABC123', secret)), { id: 'ABC123', secret });
  assert.equal(parseCode('ABC1-230Z'), null);
  assert.equal(parseCode('ABC1-230Z-0ZAM-Y8JU'), null, 'U is not in the alphabet');
});
