import { useEffect } from 'react';
import { Platform } from 'react-native';

import type { Habit } from './types';
import { midnightAfter, todayProps } from './widgetData';
import { TodayWidget } from './widgets/TodayWidget';

/**
 * Keeps the Home Screen widget in step with today's habits. On iPhone it also
 * queues tomorrow's view for midnight, so the widget rolls over on its own.
 * `language` is a dependency because the widget's text is translated here.
 */
export function useWidgetSync(habits: Habit[] | null, today: string, language: string) {
  useEffect(() => {
    if (!habits || Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      try {
        const now = todayProps(habits, today);
        if (Platform.OS === 'ios') {
          const next = midnightAfter(today);
          const tomorrow = todayProps(habits, `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`);
          TodayWidget.updateTimeline([
            { date: new Date(), props: now },
            { date: next, props: tomorrow },
          ]);
        } else {
          TodayWidget.updateSnapshot(now);
        }
      } catch (error) {
        // Builds without the widget extension (e.g. Expo Go) have no native widget module.
        console.warn('Home Screen widget unavailable', error);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [habits, today, language]);
}
