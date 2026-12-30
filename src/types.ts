/** How often a habit is meant to happen. */
export type Schedule =
  | { kind: 'daily' }
  /** Specific weekdays; 0 = Sunday … 6 = Saturday. Other days are rest days. */
  | { kind: 'weekdays'; days: number[] }
  /** A number of times per week (starting on the user's first day of the week), on any days. */
  | { kind: 'weekly'; times: number };

export type Habit = {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  /** Day keys ("YYYY-MM-DD") on which the habit was completed (reached its goal). */
  done: string[];
  /** Optional fields below were added later; older data simply lacks them. */
  schedule?: Schedule;
  /** Times per day needed to complete the day. 1 = a simple tick. */
  goal?: number;
  /** Partial progress toward `goal` on days not yet completed. */
  counts?: Record<string, number>;
  /** Days marked as skipped (sick, travelling): they neither count nor break a streak. */
  skips?: string[];
  archived?: boolean;
  /** Streak milestones already celebrated, so each one shows only once. */
  celebrated?: number[];
  /** An optional emoji shown before the name. */
  icon?: string;
  /** A notification at this local time on days the habit is still to do. */
  reminder?: { hour: number; minute: number };
  /** 'quit': something to stop doing. Tracks slips instead of check-ins; absent = a habit to build. */
  kind?: 'quit';
  /** Quit habits: days the habit slipped. */
  slips?: string[];
  /** What the daily goal counts, e.g. "glasses" or "min". */
  unit?: string;
  /** Short notes on days, keyed by day. */
  notes?: Record<string, string>;
  /** A pause in progress: its days are skipped, so streaks are kept. */
  pause?: { from: string; to: string };
  /** When in the day it's usually done; absent = any time. */
  timeOfDay?: TimeOfDay;
  /** Length of the built-in timer, in minutes. */
  timer?: number;
};

export type TimeOfDay = 'morning' | 'afternoon' | 'evening';
