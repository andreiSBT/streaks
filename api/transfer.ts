// One-time encrypted handoff between devices (see _lib/transfer.ts).
import { Redis } from '@upstash/redis';

import { handleTransfer, type TransferStore } from './_lib/transfer';

let client: Redis | null = null;
function redis(): Redis {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis is not configured: set KV_REST_API_URL and KV_REST_API_TOKEN');
  client ??= new Redis({ url, token });
  return client;
}

const store: TransferStore = {
  async put(id, data, ttlSeconds) {
    return (await redis().set(`transfer:${id}`, data, { ex: ttlSeconds, nx: true })) === 'OK';
  },
  async take(id) {
    return (await redis().getdel<string>(`transfer:${id}`)) ?? null;
  },
  async exists(id) {
    return (await redis().exists(`transfer:${id}`)) === 1;
  },
  async hit(key, windowSeconds) {
    const [count] = await redis().pipeline().incr(key).expire(key, windowSeconds, 'NX').exec<[number, number]>();
    return count;
  },
};

const handle = (request: Request) => handleTransfer(request, store);
export { handle as GET, handle as POST, handle as OPTIONS };
