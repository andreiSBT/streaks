// Streaks service worker: shows reminder notifications sent by the push
// server, even when no Streaks tab is open. The server only knows times and
// opaque ids; names and today's summary come from data the app stores on this
// device (Cache Storage, written by src/webPush.ts).

const META_CACHE = 'streaks-meta';
const META_URL = '/__streaks-meta';
// "Done" taps waiting for the app to apply them. Same format as src/doneQueue.ts.
const DONE_URL = '/__streaks-done';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function readMeta() {
  try {
    const cache = await caches.open(META_CACHE);
    const response = await cache.match(META_URL);
    return response ? await response.json() : {};
  } catch {
    return {};
  }
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let data = {};
      try {
        data = event.data ? event.data.json() : {};
      } catch {}
      const meta = await readMeta();
      let title = 'Keep your streaks going 🔥';
      let body = "Take a moment to tick off today's habits.";
      let url = '/';
      let actions = [];
      if (data.test) {
        title = (meta.labels && meta.labels.testTitle) || 'Notifications are working';
        body = (meta.labels && meta.labels.testBody) || "You'll get your Streaks reminders here.";
      } else if (data.habitId) {
        title = (meta.names && meta.names[data.habitId]) || 'Habit reminder';
        body = (meta.labels && meta.labels.body) || 'Time to tick it off.';
        url = `/habit/${data.habitId}`;
        const button = meta.buttons && meta.buttons[data.habitId];
        if (button) actions = [{ action: 'done', title: button }];
      } else {
        if (meta.labels && meta.labels.title) title = meta.labels.title;
        if (meta.summary && meta.summary.date === data.date && meta.summary.body) body = meta.summary.body;
        else if (meta.labels && meta.labels.body2) body = meta.labels.body2;
      }
      await self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/badge-96.png',
        tag: `${data.key || 'streaks'}-${data.date || ''}`,
        actions,
        data: { url, habitId: data.habitId, date: data.date },
      });
    })(),
  );
});

async function queueDone(entry) {
  const cache = await caches.open(META_CACHE);
  let q = { pending: [], handled: [] };
  try {
    const res = await cache.match(DONE_URL);
    if (res) q = await res.json();
  } catch {}
  const pending = Array.isArray(q.pending) ? q.pending : [];
  const handled = Array.isArray(q.handled) ? q.handled : [];
  if (handled.includes(entry.id) || pending.some((p) => p.id === entry.id)) return;
  const next = { pending: [...pending, entry], handled };
  await cache.put(DONE_URL, new Response(JSON.stringify(next), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const info = event.notification.data || {};
  if (event.action === 'done') {
    // Ticked off without opening Streaks: queue it, and tell any open tab.
    if (!info.habitId || !info.date) return;
    event.waitUntil(
      (async () => {
        await queueDone({ id: event.notification.tag, habitId: info.habitId, date: info.date });
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const w of windows) w.postMessage({ type: 'streaks:done' });
      })(),
    );
    return;
  }
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        await existing.focus();
        // The app listens for this and navigates in place, keeping its state.
        existing.postMessage({ type: 'streaks:navigate', url });
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
