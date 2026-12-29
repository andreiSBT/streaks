// The app's endpoint for web-push reminders.
//   GET    → the VAPID public key, needed to subscribe.
//   PUT    → create or update this browser's reminders (rules, time zone, quiet days).
//   DELETE → forget this browser.
// A push endpoint is an unguessable URL only its browser knows, so it doubles
// as the credential for changing its own record.

import { mergeUpdate, parseUpdate } from './_lib/core';
import { deleteRecord, getRecord, keyFor, putRecord } from './_lib/store';
import { vapid } from './_lib/vapid';

const MAX_BODY = 64 * 1024;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function GET(): Response {
  return json({ publicKey: vapid().publicKey });
}

export async function PUT(request: Request): Promise<Response> {
  const update = parseUpdate(await readJson(request));
  if (!update) return json({ error: 'Invalid reminder data' }, 400);
  const key = keyFor(update.subscription.endpoint);
  if (update.rules.length === 0) {
    await deleteRecord(key);
    return json({ ok: true, rules: 0 });
  }
  const record = mergeUpdate(await getRecord(key), update, new Date());
  await putRecord(key, record);
  return json({ ok: true, rules: record.rules.length });
}

export async function DELETE(request: Request): Promise<Response> {
  const body = (await readJson(request)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== 'string' || body.endpoint.length > 1000) return json({ error: 'Invalid endpoint' }, 400);
  await deleteRecord(keyFor(body.endpoint));
  return json({ ok: true });
}
