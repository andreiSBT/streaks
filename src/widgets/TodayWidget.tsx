// Web and desktop have no Home Screen widgets; this stands in so the app can
// call the same methods everywhere.
import type { WidgetTimelineEntry } from 'expo-widgets';

import type { TodayProps } from '../widgetData';

export const TodayWidget = {
  updateSnapshot(_props: TodayProps): void {},
  updateTimeline(_entries: WidgetTimelineEntry<TodayProps>[]): void {},
};
