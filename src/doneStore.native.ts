// iOS/Android storage for the "Done" queue (doneQueue.ts). Android's
// background task writes here while the app is closed; the app applies it.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { enqueue, parseQueue, take, type DoneEntry } from './doneQueue';

const KEY = 'streaks.done-queue';

async function read() {
  try {
    return parseQueue(JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null'));
  } catch {
    return parseQueue(null);
  }
}

export async function addDone(entry: DoneEntry): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(enqueue(await read(), entry)));
}

/** Taps waiting to be applied; each is returned only once. */
export async function takeDone(): Promise<DoneEntry[]> {
  const q = await read();
  if (q.pending.length === 0) return [];
  const { entries, next } = take(q);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return entries;
}
