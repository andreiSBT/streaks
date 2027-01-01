// Web push for the website: reminders arrive even when no Streaks tab is open.
// The browser subscribes through the service worker (public/sw.js) and the
// app sends the push server (api/push.ts) only reminder times, weekdays,
// opaque ids and days to stay quiet. Habit names stay on the device, in Cache
// Storage, where the service worker reads them when a push arrives.

import { Platform } from 'react-native';

import { desktop } from './desktop';
import type { Rule } from './reminderPlan';

const web = Platform.OS === 'web' && typeof window !== 'undefined';

/** Real background push: needs a service worker and the Push API (not in the desktop app). */
export const webPushAvailable =
  web && !desktop && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** iPhone/iPad Safari only gets the Push API once Streaks is added to the Home Screen. */
export const needsHomeScreen =
  web &&
  !webPushAvailable &&
  /iPhone|iPad|iPod/.test(navigator.userAgent + (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent) ? 'iPad' : '')) &&
  !(navigator as Navigator & { standalone?: boolean }).standalone;

const META_CACHE = 'streaks-meta';
const META_URL = '/__streaks-meta';
const LAST_SENT = 'streaks.push.last';

export type PushMeta = {
  names: Record<string, string>;
  summary: { date: string; body: string };
  /** The Done / +1 button label for each habit's own reminder. */
  buttons: Record<string, string>;
  /** Fixed reminder texts in the current language (the service worker has English built in). */
  labels: { title: string; body: string; body2: string; testTitle: string; testBody: string };
};

let registration: Promise<ServiceWorkerRegistration> | null = null;
function register(): Promise<ServiceWorkerRegistration> {
  registration ??= navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready);
  return registration;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function writeMeta(meta: PushMeta): Promise<void> {
  const cache = await caches.open(META_CACHE);
  await cache.put(META_URL, new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
}

async function api(method: 'GET' | 'PUT' | 'DELETE', body?: unknown): Promise<Response> {
  const res = await fetch('/api/push', {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Reminder server returned ${res.status}`);
  return res;
}

/**
 * Brings this browser's push subscription in line with the reminders.
 * Resolves true when the server has them, false when there's nothing to
 * send or notifications aren't allowed. Throws if the server can't be reached.
 */
export async function syncWebPush(rules: Rule[], quiet: string[], meta: PushMeta): Promise<boolean> {
  if (!webPushAvailable) return false;
  await writeMeta(meta).catch(() => {});
  const reg = await register();
  let sub = await reg.pushManager.getSubscription();

  if (rules.length === 0 || Notification.permission !== 'granted') {
    if (sub) {
      await api('DELETE', { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
      localStorage.removeItem(LAST_SENT);
    }
    return false;
  }

  if (!sub) {
    const { publicKey } = (await (await api('GET')).json()) as { publicKey: string };
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  const body = { subscription: sub.toJSON(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, rules, quiet };
  const text = JSON.stringify(body);
  // Skip the request when nothing changed since the last successful one.
  if (localStorage.getItem(LAST_SENT) === text) return true;
  await api('PUT', body);
  localStorage.setItem(LAST_SENT, text);
  return true;
}

/**
 * While a Streaks tab is open: calls `navigate` with a path when a reminder is
 * clicked, and `done` when its Done button queued a habit to tick off.
 */
export function onPushNavigate(navigate: (url: string) => void, done: () => void): () => void {
  if (!webPushAvailable) return () => {};
  const listener = (event: MessageEvent) => {
    const data = event.data as { type?: string; url?: unknown };
    if (data?.type === 'streaks:done') done();
    if (data?.type === 'streaks:navigate' && typeof data.url === 'string' && data.url.startsWith('/')) navigate(data.url);
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}

/**
 * Sends this browser a test notification through the push server, the same
 * way reminders travel. Subscribes first if needed. Throws with the server's
 * message if it can't be sent.
 */
export async function sendTestPush(): Promise<void> {
  const reg = await register();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = (await (await api('GET')).json()) as { publicKey: string };
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  }
  const res = await fetch('/api/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  if (!res.ok) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(error ?? `Reminder server returned ${res.status}`);
  }
}

/** Shows a notification through the service worker right away (no server). */
export async function showLocal(title: string, body: string): Promise<void> {
  const reg = await register();
  await reg.showNotification(title, { body, icon: '/icon-192.png', badge: '/badge-96.png', tag: 'streaks-test' });
}
