// Runs on a schedule (see vercel.json) and sends every reminder that has come
// due since the last run. Private: only Vercel's scheduler can invoke it.

import { handleSchedule } from '@vercel/schedules';
import { sendNotification, WebPushError } from 'web-push';

import { dueRules, payloadFor, type PushRecord } from './_lib/core';
import { allKeys, deleteRecord, getMany, putRecord } from './_lib/store';
import { vapid } from './_lib/vapid';

const BATCH = 100;

export const POST = handleSchedule(async (metadata) => {
  const { publicKey, privateKey, subject } = vapid();
  const now = new Date();
  const keys = await allKeys();
  let sent = 0;
  let removed = 0;

  for (let i = 0; i < keys.length; i += BATCH) {
    const batch = keys.slice(i, i + BATCH);
    const records = await getMany(batch);
    await Promise.all(
      records.map(async (record, j) => {
        const key = batch[j];
        if (!record) return deleteRecord(key);
        const due = dueRules(record, now);
        if (due.length === 0) return;
        const next: PushRecord = { ...record, sent: { ...record.sent } };
        for (const { rule, date } of due) {
          try {
            await sendNotification(record.subscription, payloadFor(rule, date), {
              vapidDetails: { subject, publicKey, privateKey },
              TTL: 3 * 3600,
              urgency: 'normal',
            });
            next.sent[rule.key] = date;
            sent++;
          } catch (error) {
            // 404/410: the browser dropped this subscription. Forget it.
            if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
              await deleteRecord(key);
              removed++;
              return;
            }
            console.error(`Push failed for ${key}:`, error instanceof Error ? error.message : error);
          }
        }
        await putRecord(key, next);
      }),
    );
  }
  console.log(`${metadata.name} ${metadata.executionId}: ${keys.length} subscribers, ${sent} sent, ${removed} removed`);
});
