// Streaks service worker: shows reminder notifications sent by the push
// server, even when no Streaks tab is open. The server only knows times and
// opaque ids; names and today's summary come from data the app stores on this
// device (Cache Storage, written by src/webPush.ts).

const META_CACHE = 'streaks-meta';
const META_URL = '/__streaks-meta';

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
      if (data.habitId) {
        title = (meta.names && meta.names[data.habitId]) || 'Habit reminder';
        body = 'Time to tick it off.';
        url = `/habit/${data.habitId}`;
      } else if (meta.summary && meta.summary.date === data.date && meta.summary.body) {
        body = meta.summary.body;
      }
      await self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/badge-96.png',
        tag: `${data.key || 'streaks'}-${data.date || ''}`,
        data: { url },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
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
