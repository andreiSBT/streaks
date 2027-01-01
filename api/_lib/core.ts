// Pure logic for the web-push server: validating what the app sends, merging
// updates, and deciding which reminders are due. No I/O, so it's unit-tested
// in core.test.ts. The server never learns habit names: rules carry only
// times, weekdays and opaque keys; the service worker looks names up locally.

export type Rule = { key: string; habitId?: string; hour: number; minute: number; days?: number[] };

export type Subscription = {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
};

export type PushRecord = {
  subscription: Subscription;
  /** IANA time zone the reminder times are in. */
  tz: string;
  rules: Rule[];
  /** "key|YYYY-MM-DD" occurrences to skip: nothing left to do that day. */
  quiet: string[];
  /** The local date each rule last sent, so a reminder goes out once a day. */
  sent: Record<string, string>;
  updatedAt: number;
};

export type Update = Pick<PushRecord, 'subscription' | 'tz' | 'rules' | 'quiet'>;

/** Reminders arriving later than this (the scheduler was down, say) are dropped. */
export const MAX_LATE_MINUTES = 120;

const KEY = /^[\w.-]{1,100}$/;
const QUIET = /^[\w.-]{1,100}\|\d{4}-\d{2}-\d{2}$/;

function isInt(n: unknown, min: number, max: number): n is number {
  return Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
}

export function validTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function parseSubscription(value: unknown): Subscription | null {
  const s = value as Subscription;
  if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1000 || !s.endpoint.startsWith('https://')) return null;
  const keys = s.keys;
  if (!keys || typeof keys.p256dh !== 'string' || typeof keys.auth !== 'string') return null;
  if (keys.p256dh.length > 200 || keys.auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** Validates a request body from the app. Returns null if anything is off. */
export function parseUpdate(body: unknown): Update | null {
  const b = body as Update;
  if (!b || typeof b !== 'object') return null;
  const subscription = parseSubscription(b.subscription);
  if (!subscription || !validTimeZone(b.tz)) return null;
  if (!Array.isArray(b.rules) || b.rules.length > 50) return null;
  if (!Array.isArray(b.quiet) || b.quiet.length > 2000) return null;

  const rules: Rule[] = [];
  for (const r of b.rules) {
    if (!r || typeof r.key !== 'string' || !KEY.test(r.key)) return null;
    if (!isInt(r.hour, 0, 23) || !isInt(r.minute, 0, 59)) return null;
    const rule: Rule = { key: r.key, hour: r.hour, minute: r.minute };
    if (r.habitId !== undefined) {
      if (typeof r.habitId !== 'string' || !KEY.test(r.habitId)) return null;
      rule.habitId = r.habitId;
    }
    if (r.days !== undefined) {
      if (!Array.isArray(r.days) || r.days.length > 7 || !r.days.every((d) => isInt(d, 0, 6))) return null;
      rule.days = [...new Set(r.days)].sort();
    }
    rules.push(rule);
  }
  if (!b.quiet.every((q) => typeof q === 'string' && QUIET.test(q))) return null;
  return { subscription, tz: b.tz, rules, quiet: b.quiet };
}

/** The wall-clock date, weekday (0 = Sunday) and minute of the day in a time zone. */
export function localNow(tz: string, now: Date): { date: string; weekday: number; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/**
 * Applies an update from the app. A rule that is new, or whose time moved,
 * and whose time has already passed today counts as sent for today, so
 * turning a reminder on at 20:10 for 20:00 doesn't fire one straight away.
 */
export function mergeUpdate(old: PushRecord | null, update: Update, now: Date): PushRecord {
  const local = localNow(update.tz, now);
  const sent: Record<string, string> = {};
  for (const rule of update.rules) {
    const before = old?.rules.find((r) => r.key === rule.key);
    const unchanged = before && before.hour === rule.hour && before.minute === rule.minute && old?.tz === update.tz;
    if (unchanged && old?.sent[rule.key]) sent[rule.key] = old.sent[rule.key];
    else if (!unchanged && rule.hour * 60 + rule.minute <= local.minutes) sent[rule.key] = local.date;
  }
  return { ...update, sent, updatedAt: now.getTime() };
}

/** Rules whose time has come today and that haven't been sent or silenced. */
export function dueRules(record: PushRecord, now: Date): { rule: Rule; date: string }[] {
  const local = localNow(record.tz, now);
  const quiet = new Set(record.quiet);
  return record.rules
    .filter((rule) => {
      if (rule.days && !rule.days.includes(local.weekday)) return false;
      const late = local.minutes - (rule.hour * 60 + rule.minute);
      if (late < 0 || late > MAX_LATE_MINUTES) return false;
      if (record.sent[rule.key] === local.date) return false;
      return !quiet.has(`${rule.key}|${local.date}`);
    })
    .map((rule) => ({ rule, date: local.date }));
}

/** What the service worker receives. It fills in habit names from on-device data. */
export function payloadFor(rule: Rule, date: string): string {
  return JSON.stringify({ key: rule.key, habitId: rule.habitId, date });
}
