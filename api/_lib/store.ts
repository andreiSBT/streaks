// Subscriptions live in Redis: one JSON record per browser, keyed by a hash
// of its push endpoint, plus a set of all record keys for the sender to walk.

import { Redis } from '@upstash/redis';
import { createHash } from 'node:crypto';

import type { PushRecord } from './core';

const ALL = 'push:all';

let client: Redis | null = null;
function redis(): Redis {
  // The Vercel integration sets KV_REST_API_*; a direct Upstash setup uses UPSTASH_REDIS_REST_*.
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis is not configured: set KV_REST_API_URL and KV_REST_API_TOKEN');
  client ??= new Redis({ url, token });
  return client;
}

export function keyFor(endpoint: string): string {
  return `push:${createHash('sha256').update(endpoint).digest('hex').slice(0, 32)}`;
}

export async function getRecord(key: string): Promise<PushRecord | null> {
  return (await redis().get<PushRecord>(key)) ?? null;
}

export async function putRecord(key: string, record: PushRecord): Promise<void> {
  await redis().pipeline().set(key, record).sadd(ALL, key).exec();
}

export async function deleteRecord(key: string): Promise<void> {
  await redis().pipeline().del(key).srem(ALL, key).exec();
}

export async function allKeys(): Promise<string[]> {
  return redis().smembers(ALL);
}

export async function getMany(keys: string[]): Promise<(PushRecord | null)[]> {
  return keys.length ? redis().mget<(PushRecord | null)[]>(...keys) : [];
}

/** Counts a call in a fixed window; returns how many so far (for rate limits). */
export async function countHit(key: string, seconds: number): Promise<number> {
  const [n] = await redis().pipeline().incr(key).expire(key, seconds, 'NX').exec<[number, number]>();
  return n;
}
