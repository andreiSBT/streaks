// iPhone and iPad Home Screen widget (small and medium). Runs in the widget's
// own runtime: everything it uses must be inside the 'widget' function.
import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, lineLimit, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';

import type { TodayProps } from '../widgetData';

const Today = (props: TodayProps, environment: WidgetEnvironment) => {
  'widget';
  const small = environment.widgetFamily === 'systemSmall';
  const names = props.pending.slice(0, small ? 2 : 4);
  const more = small ? props.moreSmall : props.moreMedium;
  return (
    <VStack
      alignment="leading"
      spacing={4}
      modifiers={[containerBackground(PlatformColor('systemBackground'), 'widget'), widgetURL('streaks://')]}
    >
      <HStack spacing={4}>
        <Image systemName="flame.fill" color="#F97316" size={13} />
        <Text modifiers={[font({ weight: 'bold', size: 13 }), foregroundStyle('#F97316')]}>{props.title}</Text>
        <Spacer />
      </HStack>
      <Text modifiers={[font({ weight: 'bold', size: small ? 19 : 21 }), lineLimit(2)]}>{props.summary}</Text>
      {names.map((name) => (
        <Text key={name} modifiers={[font({ size: 13 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>
          {`○ ${name}`}
        </Text>
      ))}
      {more ? <Text modifiers={[font({ size: 12 }), foregroundStyle({ type: 'hierarchical', style: 'tertiary' })]}>{more}</Text> : null}
      <Spacer />
      {!small && props.streak ? (
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>{props.streak}</Text>
      ) : null}
    </VStack>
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
