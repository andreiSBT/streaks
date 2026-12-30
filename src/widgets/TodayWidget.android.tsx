// Android Home Screen widget. Runs in the widget's own runtime: everything it
// uses must be inside the 'widget' function.
import { Column, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { TodayProps } from '../widgetData';

const Today = (props: TodayProps, environment: WidgetEnvironment) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const text = dark ? '#F3F1EC' : '#1C1B19';
  const muted = dark ? '#9A968C' : '#7A776F';
  return (
    <Column modifiers={[fillMaxSize(), background(dark ? '#1D1D1C' : '#FFFFFF'), cornerRadius(20), paddingAll(14)]}>
      <Text style={{ fontSize: 13, fontWeight: 'bold' }} color="#F97316">
        {`🔥 ${props.title}`}
      </Text>
      <Text style={{ fontSize: 20, fontWeight: 'bold' }} color={text} maxLines={2}>
        {props.summary}
      </Text>
      {props.pending.slice(0, 3).map((name) => (
        <Text style={{ fontSize: 13 }} key={name} color={muted} maxLines={1}>
          {`○ ${name}`}
        </Text>
      ))}
      {props.pending.length > 3 ? (
        <Text style={{ fontSize: 12 }} color={muted}>
          {props.moreSmall.replace(/\d+/, String(props.pending.length - 3))}
        </Text>
      ) : null}
      <Spacer />
      {props.streak ? (
        <Text style={{ fontSize: 12, fontWeight: '600' }} color={muted}>
          {props.streak}
        </Text>
      ) : null}
    </Column>
  );
};

export const TodayWidget = createWidget<TodayProps>('StreaksToday', Today, {
  title: 'Streaks',
  summary: 'Open Streaks',
  pending: [],
  moreSmall: '',
  moreMedium: '',
  streak: '',
  allDone: false,
});
