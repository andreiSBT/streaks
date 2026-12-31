import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';


import { addDays, setWeekStart } from './dates';
import { cycleDay, decrement, endPause, increment, markFromReminder, normalizeHabit, setNote, startPause, toggleDone, toggleSkip, toggleSlip } from './habitOps';
import { setHapticsEnabled } from './haptics';
import { resolveLanguage, setLanguage, t } from './i18n';
import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from './settings';
import type { Habit, Schedule, TimeOfDay } from './types';

export type { Habit, Schedule } from './types';

export type { FinishedSetting, Settings, ThemeSetting } from './settings';
export { COLORS, DEFAULT_SETTINGS } from './settings';

/** What the Undo bar can take back. */
export type Undoable = { kind: 'delete'; habit: Habit; index: number } | { kind: 'archive'; habit: Habit };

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
    throw new Error(t("That isn't valid JSON."));
  }
  const raw = (data as { habits?: unknown })?.habits;
  if (!Array.isArray(raw)) throw new Error(t("That doesn't look like a Streaks backup."));
  const habits = normalizeAll(raw);
  if (habits.length !== raw.length) throw new Error(t('Some habits in that backup are damaged, so nothing was imported.'));
  return habits;
}

export type HabitChanges = Partial<Pick<Habit, 'name' | 'color' | 'schedule' | 'goal' | 'reminder' | 'icon' | 'unit' | 'timeOfDay' | 'timer'>>;

export type NewHabit = {
  name: string;
  color: string;
  schedule?: Schedule;
  goal?: number;
  unit?: string;
  icon?: string;
  kind?: 'quit';
  timeOfDay?: TimeOfDay;
  timer?: number;
};

function useStoreState() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  /** The last delete or archive, so the Undo bar can reverse it. */
  const [undoable, setUndoable] = useState<Undoable | null>(null);

  useEffect(() => {
    Promise.all([read<unknown>(HABITS_KEY, []), read<unknown>(SETTINGS_KEY, {})]).then(([h, s]) => {
      setHabits(normalizeAll(h));
      setSettings(normalizeSettings(s));
      setLoaded(true);
    });
  }, []);

  // Settings read outside React (date maths, haptics) follow the saved values.
  // Set during render, before children compute anything from them.
  setWeekStart(settings.weekStart);
  setHapticsEnabled(settings.haptics);
  setLanguage(resolveLanguage(settings.language));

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
      add({ name, color, schedule, goal, unit, icon, kind, timeOfDay, timer }: NewHabit) {
        const habit: Habit = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: name.trim(),
          color,
          createdAt: Date.now(),
          done: [],
          celebrated: [],
        };
        if (schedule && schedule.kind !== 'daily') habit.schedule = schedule;
        if (goal && goal > 1) habit.goal = goal;
        if (unit?.trim() && habit.goal) habit.unit = unit.trim();
        if (icon) habit.icon = icon;
        if (kind === 'quit') {
          habit.kind = 'quit';
          delete habit.schedule;
          delete habit.goal;
          delete habit.unit;
        }
        if (timeOfDay) habit.timeOfDay = timeOfDay;
        if (timer && timer > 0 && kind !== 'quit') habit.timer = timer;
        // Through normalizeHabit, so a new habit obeys the same limits as saved ones.
        const clean = normalizeHabit(habit);
        if (clean) setHabits((h) => [...h, clean]);
      },
      /** Plain done ⇄ not done for a day. */
      toggle(id: string, day: string) {
        update(id, (h) => (h.kind === 'quit' ? toggleSlip(h, day) : toggleDone(h, day)));
      },
      /** "Done" on a reminder: +1 toward the goal, never undoing a finished day. */
      markFromReminder(id: string, day: string) {
        update(id, (h) => markFromReminder(h, day));
      },
      /** +1 (or `by`) toward the day's goal (a plain tick when the goal is 1). */
      increment(id: string, day: string, by = 1) {
        update(id, (h) => increment(h, day, by));
      },
      /** Quit habits: slipped ⇄ clean. */
      toggleSlip(id: string, day: string) {
        update(id, (h) => toggleSlip(h, day));
      },
      setNote(id: string, day: string, text: string) {
        update(id, (h) => setNote(h, day, text));
      },
      /** Pauses a habit for `days` days starting `today`. */
      pause(id: string, today: string, days: number) {
        update(id, (h) => startPause(h, today, addDays(today, days - 1)));
      },
      resume(id: string, today: string) {
        update(id, (h) => endPause(h, today));
      },
      /** Vacation mode: pauses every active habit (quit habits excepted) for `days` days. */
      startVacation(today: string, days: number) {
        const to = addDays(today, days - 1);
        setHabits((list) => list.map((h) => (h.archived || h.kind === 'quit' ? h : startPause(h, today, to))));
      },
      endVacation(today: string) {
        setHabits((list) => list.map((h) => endPause(h, today)));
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
          if ('icon' in changes && !changes.icon) delete next.icon;
          if (('unit' in changes && !changes.unit?.trim()) || !next.goal) delete next.unit;
          if ('timeOfDay' in changes && !changes.timeOfDay) delete next.timeOfDay;
          if ('timer' in changes && !changes.timer) delete next.timer;
          return normalizeHabit(next) ?? h;
        });
      },
      setArchived(id: string, archived: boolean) {
        const habit = habits.find((h) => h.id === id);
        if (!habit) return;
        // Archiving offers an Undo; restoring is its own undo.
        if (archived && !habit.archived) setUndoable({ kind: 'archive', habit });
        else if (!archived && undoable?.habit.id === id) setUndoable(null);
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
        setUndoable({ kind: 'delete', habit: habits[index], index });
        setHabits((list) => list.filter((h) => h.id !== id));
      },
      undo() {
        if (!undoable) return;
        if (undoable.kind === 'delete') {
          const { habit, index } = undoable;
          setHabits((list) => (list.some((h) => h.id === habit.id) ? list : [...list.slice(0, index), habit, ...list.slice(index)]));
        } else {
          const { id } = undoable.habit;
          update(id, (h) => {
            const next = { ...h };
            delete next.archived;
            return next;
          });
        }
        setUndoable(null);
      },
      dismissUndo() {
        setUndoable(null);
      },
      replaceAll(next: Habit[]) {
        // An Undo from before the import would bring an old habit back into the new set.
        setUndoable(null);
        setHabits(next);
      },
      resetAll() {
        setHabits([]);
        setUndoable(null);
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
    [habits, undoable, update],
  );

  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const archived = useMemo(() => habits.filter((h) => h.archived), [habits]);

  return { habits, active, archived, settings, loaded, undoable, ...actions };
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

