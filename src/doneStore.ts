// Web storage for the "Done" queue (doneQueue.ts). It lives in Cache Storage
// because the service worker (public/sw.js), which handles a Done tap while
// no Streaks tab is open, can't reach localStorage. Keep the names in step
// with sw.js.

import { enqueue, parseQueue, take, type DoneEntry, type DoneQueue } from './doneQueue';

const CACHE = 'streaks-meta';
const URL = '/__streaks-done';
const available = typeof caches !== 'undefined';

async function read(): Promise<DoneQueue> {
  try {
    const res = await (await caches.open(CACHE)).match(URL);
    return parseQueue(res ? await res.json() : null);
  } catch {
    return parseQueue(null);
  }
}

async function write(q: DoneQueue): Promise<void> {
  const cache = await caches.open(CACHE);
  await cache.put(URL, new Response(JSON.stringify(q), { headers: { 'Content-Type': 'application/json' } }));
}

export async function addDone(entry: DoneEntry): Promise<void> {
  if (available) await write(enqueue(await read(), entry));
}

/** Taps waiting to be applied; each is returned only once. */
export async function takeDone(): Promise<DoneEntry[]> {
  if (!available) return [];
  const q = await read();
  if (q.pending.length === 0) return [];
  const { entries, next } = take(q);
  await write(next);
  return entries;
}
