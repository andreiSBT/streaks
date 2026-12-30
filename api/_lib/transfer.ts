// One-time handoff of an encrypted backup between two devices, with no account.
// The sending device encrypts its backup with a key that only exists in the
// transfer code (shown as text and a QR code), uploads the ciphertext here,
// and gets back a short id. The receiving device fetches it once by id and
// decrypts it locally. The server only ever sees ciphertext, keeps it for 10
// minutes, and deletes it on the first download. Unit-tested in transfer.test.ts.

import { randomInt } from 'node:crypto';

export const ID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O, U
export const ID_LENGTH = 6;
export const TTL_SECONDS = 600;
export const MAX_DATA = 1_500_000;
const UPLOADS_PER_WINDOW = 20;
const LOOKUPS_PER_WINDOW = 40;

export interface TransferStore {
  /** Stores only if the id is free. Returns whether it was stored. */
  put(id: string, data: string, ttlSeconds: number): Promise<boolean>;
  /** Returns the data and deletes it. */
  take(id: string): Promise<string | null>;
  exists(id: string): Promise<boolean>;
  /** Counts a request for rate limiting; returns the count within the window. */
  hit(key: string, windowSeconds: number): Promise<number>;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: CORS });

export function newId(): string {
  return Array.from({ length: ID_LENGTH }, () => ID_ALPHABET[randomInt(ID_ALPHABET.length)]).join('');
}

const validId = (id: unknown): id is string => typeof id === 'string' && id.length === ID_LENGTH && [...id].every((c) => ID_ALPHABET.includes(c));

export function clientIp(request: Request): string {
  return (request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'unknown').split(',')[0].trim();
}

export async function handleTransfer(request: Request, store: TransferStore): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const ip = clientIp(request);

  if (request.method === 'POST') {
    if ((await store.hit(`transfer:rl:put:${ip}`, TTL_SECONDS)) > UPLOADS_PER_WINDOW) return json({ error: 'Too many transfers. Try again in a few minutes.' }, 429);
    const text = await request.text();
    if (text.length > MAX_DATA + 100) return json({ error: 'That backup is too large to transfer.' }, 413);
    let data: unknown;
    try {
      data = (JSON.parse(text) as { data?: unknown }).data;
    } catch {
      return json({ error: 'Invalid request' }, 400);
    }
    if (typeof data !== 'string' || !data || data.length > MAX_DATA || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
      return json({ error: 'Invalid request' }, 400);
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = newId();
      if (await store.put(id, data, TTL_SECONDS)) return json({ id, expiresIn: TTL_SECONDS });
    }
    return json({ error: 'Try again' }, 503);
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const id = url.searchParams.get('id')?.toUpperCase();
    if (!validId(id)) return json({ error: 'Invalid code' }, 400);
    // The sender polls this to learn when the other device has the backup.
    if (url.searchParams.get('peek') === '1') return json({ waiting: await store.exists(id) });
    if ((await store.hit(`transfer:rl:get:${ip}`, TTL_SECONDS)) > LOOKUPS_PER_WINDOW) return json({ error: 'Too many attempts. Try again in a few minutes.' }, 429);
    const data = await store.take(id);
    return data ? json({ data }) : json({ error: 'That code has expired or was already used.' }, 404);
  }

  return json({ error: 'Method not allowed' }, 405);
}

/** For tests and local runs. */
export function memoryStore(): TransferStore & { items: Map<string, string> } {
  const items = new Map<string, string>();
  const hits = new Map<string, number>();
  return {
    items,
    async put(id, data) {
      if (items.has(id)) return false;
      items.set(id, data);
      return true;
    },
    async take(id) {
      const data = items.get(id) ?? null;
      items.delete(id);
      return data;
    },
    async exists(id) {
      return items.has(id);
    },
    async hit(key) {
      const n = (hits.get(key) ?? 0) + 1;
      hits.set(key, n);
      return n;
    },
  };
}
