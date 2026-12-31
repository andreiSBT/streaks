// "Done" taps on reminders that the app hasn't applied yet. Taps can arrive
// while the app is closed (Android's background task, the website's service
// worker), and the same tap can be reported twice (a listener and the task),
// so each one carries an id and applied ids are remembered. Pure; the storage
// lives in doneStore(.native).ts. Unit-tested in doneQueue.test.ts.

export type DoneEntry = { id: string; habitId: string; date: string };
export type DoneQueue = { pending: DoneEntry[]; handled: string[] };

/** How many applied ids to remember: far more than taps between two app opens. */
const HANDLED_MAX = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const emptyQueue = (): DoneQueue => ({ pending: [], handled: [] });

function isEntry(e: unknown): e is DoneEntry {
  const x = e as DoneEntry;
  return !!x && typeof x.id === 'string' && typeof x.habitId === 'string' && typeof x.date === 'string' && DAY.test(x.date);
}

/** Saved data with anything malformed dropped. */
export function parseQueue(raw: unknown): DoneQueue {
  const q = (raw && typeof raw === 'object' ? raw : {}) as Partial<DoneQueue>;
  return {
    pending: Array.isArray(q.pending) ? q.pending.filter(isEntry) : [],
    handled: Array.isArray(q.handled) ? q.handled.filter((id): id is string => typeof id === 'string').slice(-HANDLED_MAX) : [],
  };
}

/** Adds a tap unless it is already waiting or was applied before. */
export function enqueue(q: DoneQueue, e: DoneEntry): DoneQueue {
  if (!isEntry(e) || q.handled.includes(e.id) || q.pending.some((p) => p.id === e.id)) return q;
  return { ...q, pending: [...q.pending, e] };
}

/** The taps to apply now, and the queue with them marked as handled. */
export function take(q: DoneQueue): { entries: DoneEntry[]; next: DoneQueue } {
  // Writers check for repeats, but two of them racing could still add one.
  const seen = new Set(q.handled);
  const entries = q.pending.filter((e) => !seen.has(e.id) && (seen.add(e.id), true));
  return {
    entries,
    next: { pending: [], handled: [...q.handled, ...entries.map((e) => e.id)].slice(-HANDLED_MAX) },
  };
}
