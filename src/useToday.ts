import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayKey } from './dates';

/**
 * Today's day key; re-renders when the calendar day changes so "today" rolls
 * over at midnight. Also re-checks the moment the app returns to the
 * foreground: timers are paused in the background, so without this a phone
 * opened in the morning could show (and record ticks on) yesterday for up to
 * a minute.
 */
export function useToday(): string {
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const refresh = () => setToday(todayKey());
    const id = setInterval(refresh, 60_000);
    // AppState covers iOS/Android and, through visibilitychange, the web.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, []);
  return today;
}
