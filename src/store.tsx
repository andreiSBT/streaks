import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { cycleDay, decrement, increment, normalizeHabit, toggleDone, toggleSkip } from './habitOps';
import type { Habit } from './types';

export type { Habit, Schedule } from './types';

export type ThemeSetting = 'system' | 'light' | 'dark';

export type Settings = {
  theme: ThemeSetting;
  reminder: { enabled: boolean; hour: number; minute: number };
};

export const COLORS = ['#F97316', '#EF4444', '#EC4899', '#8B5CF6', '#3B82F6', '#14B8A6', '#22C55E', '#EAB308'];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  reminder: { enabled: false, hour: 20, minute: 0 },
};

// The storage key stays at v1: newer fields are optional, so old data loads as-is.
const HABITS_KEY = 'streaks.habits.v1';
const SETTINGS_KEY = 'streaks.settings.v1';
const BACKUP_VERSION = 2;

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeAll(list: unknown): Habit[] {
  return Array.isArray(list) ? list.map(normalizeHabit).filter((h): h is Habit => h !== null) : [];
}

/** Parses a backup file (any version). Throws with a readable message if it isn't one. */
export function parseBackup(text: string): Habit[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That isn't valid JSON.");
  }
  const raw = (data as { habits?: unknown })?.habits;
  if (!Array.isArray(raw)) throw new Error("That doesn't look like a Streaks backup.");
  const habits = normalizeAll(raw);
  if (habits.length !== raw.length) throw new Error('Some habits in that backup are damaged, so nothing was imported.');
  return habits;
}

export type HabitChanges = Partial<Pick<Habit, 'name' | 'color' | 'schedule' | 'goal' | 'reminder'>>;

function useStoreState() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  /** The most recently deleted habit and where it was, so it can be undone. */
  const [lastDeleted, setLastDeleted] = useState<{ habit: Habit; index: number } | null>(null);

  useEffect(() => {
    Promise.all([read<unknown>(HABITS_KEY, []), read<Partial<Settings>>(SETTINGS_KEY, {})]).then(([h, s]) => {
      setHabits(normalizeAll(h));
      setSettings({ ...DEFAULT_SETTINGS, ...s });
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(HABITS_KEY, JSON.stringify(habits)).catch(() => {});
  }, [habits, loaded]);

  useEffect(() => {
    if (loaded) AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => {});
  }, [settings, loaded]);

  const update = useCallback((id: string, fn: (h: Habit) => Habit) => {
    setHabits((list) => list.map((h) => (h.id === id ? fn(h) : h)));
  }, []);

  const actions = useMemo(
    () => ({
      add(name: string, color: string) {
        const habit: Habit = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: name.trim(),
          color,
          createdAt: Date.now(),
          done: [],
          celebrated: [],
        };
        setHabits((h) => [...h, habit]);
      },
      /** Plain done ⇄ not done for a day. */
      toggle(id: string, day: string) {
        update(id, (h) => toggleDone(h, day));
      },
      /** +1 toward the day's goal (a plain tick when the goal is 1). */
      increment(id: string, day: string) {
        update(id, (h) => increment(h, day));
      },
      decrement(id: string, day: string) {
        update(id, (h) => decrement(h, day));
      },
      toggleSkip(id: string, day: string) {
        update(id, (h) => toggleSkip(h, day));
      },
      /** Calendar tap: empty → done → skipped → empty. */
      cycle(id: string, day: string) {
        update(id, (h) => cycleDay(h, day));
      },
      edit(id: string, changes: HabitChanges) {
        update(id, (h) => {
          const next: Habit = { ...h, ...changes, name: (changes.name ?? h.name).trim() || h.name };
          // Partial counts were toward the old goal; completed days stay completed.
          if (changes.goal !== undefined && changes.goal !== h.goal) delete next.counts;
          if (next.goal === 1) delete next.goal;
          if ('reminder' in changes && !changes.reminder) delete next.reminder;
          return next;
        });
      },
      setArchived(id: string, archived: boolean) {
        update(id, (h) => {
          const next = { ...h };
          if (archived) next.archived = true;
          else delete next.archived;
          return next;
        });
      },
      /** Applies a new order for the active (non-archived) habits; archived ones keep their place after them. */
      reorder(activeIds: string[]) {
        setHabits((list) => {
          const byId = new Map(list.map((h) => [h.id, h]));
          const active = activeIds.map((id) => byId.get(id)).filter((h): h is Habit => !!h && !h.archived);
          const rest = list.filter((h) => !activeIds.includes(h.id) || h.archived);
          return [...active, ...rest];
        });
      },
      markCelebrated(id: string, milestones: number[]) {
        update(id, (h) => ({ ...h, celebrated: [...new Set([...(h.celebrated ?? []), ...milestones])] }));
      },
      remove(id: string) {
        const index = habits.findIndex((h) => h.id === id);
        if (index < 0) return;
        setLastDeleted({ habit: habits[index], index });
        setHabits((list) => list.filter((h) => h.id !== id));
      },
      undoRemove() {
        if (!lastDeleted) return;
        const { habit, index } = lastDeleted;
        setHabits((list) => (list.some((h) => h.id === habit.id) ? list : [...list.slice(0, index), habit, ...list.slice(index)]));
        setLastDeleted(null);
      },
      dismissUndo() {
        setLastDeleted(null);
      },
      replaceAll(next: Habit[]) {
        setHabits(next);
      },
      resetAll() {
        setHabits([]);
        setLastDeleted(null);
        setSettings(DEFAULT_SETTINGS);
      },
      setSettings(changes: Partial<Settings>) {
        setSettings((s) => ({ ...s, ...changes }));
      },
      exportBackup() {
        return JSON.stringify(
          { app: 'streaks', version: BACKUP_VERSION, exportedAt: new Date().toISOString(), habits },
          null,
          2,
        );
      },
    }),
    [habits, lastDeleted, update],
  );

  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const archived = useMemo(() => habits.filter((h) => h.archived), [habits]);

  return { habits, active, archived, settings, loaded, lastDeleted, ...actions };
}

type Store = ReturnType<typeof useStoreState>;

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useStoreState();
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <StoreProvider>');
  return store;
}

