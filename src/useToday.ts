import { useEffect, useState } from 'react';

import { todayKey } from './dates';

/** Today's day key; re-renders when the calendar day changes so "today" rolls over at midnight. */
export function useToday(): string {
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const id = setInterval(() => setToday(todayKey()), 60_000);
    return () => clearInterval(id);
  }, []);
  return today;
}
