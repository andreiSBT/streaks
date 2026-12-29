import { Stack } from 'expo-router';
import { useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenHeader } from '../components/HomeButton';
import { Icon } from '../components/Icon';
import { tap } from '../haptics';
import { describeSchedule, scheduleOf } from '../schedule';
import { useStore } from '../store';
import { useTheme, type Theme } from '../theme';

const ROW = 60;
const GAP = 8;
const STEP = ROW + GAP;

type DragProps = {
  theme: Theme;
  label: string;
  onStart: (pageY: number) => void;
  onMove: (pageY: number) => void;
  onEnd: (pageY: number) => void;
};

/**
 * A grip that reports vertical drags through React Native's responder props.
 * These are ordinary props, so every event sees the latest state.
 */
function DragHandle({ theme, label, onStart, onMove, onEnd }: DragProps) {
  return (
    <View
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => onStart(e.nativeEvent.pageY)}
      onResponderMove={(e) => onMove(e.nativeEvent.pageY)}
      onResponderRelease={(e) => onEnd(e.nativeEvent.pageY)}
      onResponderTerminate={(e) => onEnd(e.nativeEvent.pageY)}
      accessibilityLabel={label}
      style={[styles.handle, { cursor: 'grab', userSelect: 'none', touchAction: 'none' } as object]}
    >
      <Icon name="grip" size={22} color={theme.muted} strokeWidth={3} />
    </View>
  );
}

export default function ReorderScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { active, reorder } = useStore();
  const header = useScreenHeader(theme, 'Reorder');
  const ids = active.map((h) => h.id);
  const [drag, setDrag] = useState<{ from: number; hover: number; startY: number } | null>(null);
  const [dy] = useState(() => new Animated.Value(0));

  const clampIndex = (i: number) => Math.max(0, Math.min(ids.length - 1, i));

  const moveTo = (from: number, to: number) => {
    if (from === to) return;
    const next = [...ids];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    reorder(next);
  };

  return (
    <ScrollView
      scrollEnabled={!drag}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
    >
      <Stack.Screen options={header} />
      <Text style={[styles.intro, { color: theme.muted }]}>
        Drag the handle to change the order on your home screen, or use the arrows.
      </Text>

      <View style={{ height: ids.length * STEP - GAP }}>
        {active.map((habit, i) => {
          let offset = 0;
          if (drag && i !== drag.from) {
            if (drag.from < drag.hover && i > drag.from && i <= drag.hover) offset = -STEP;
            if (drag.from > drag.hover && i >= drag.hover && i < drag.from) offset = STEP;
          }
          const dragging = drag?.from === i;
          return (
            <Animated.View
              key={habit.id}
              style={[
                styles.row,
                {
                  top: i * STEP,
                  backgroundColor: theme.card,
                  borderColor: dragging ? habit.color : theme.border,
                  zIndex: dragging ? 10 : 1,
                  transform: [{ translateY: dragging ? dy : offset }],
                },
                dragging && styles.lifted,
              ]}
            >
              <DragHandle
                theme={theme}
                label={`Drag to reorder ${habit.name}`}
                onStart={(pageY) => {
                  tap();
                  dy.setValue(0);
                  setDrag({ from: i, hover: i, startY: pageY });
                }}
                onMove={(pageY) => {
                  if (drag?.from !== i) return;
                  const d = pageY - drag.startY;
                  dy.setValue(d);
                  const hover = clampIndex(Math.round(i + d / STEP));
                  if (hover !== drag.hover) setDrag({ ...drag, hover });
                }}
                onEnd={(pageY) => {
                  if (drag?.from !== i) return;
                  const to = clampIndex(Math.round(i + (pageY - drag.startY) / STEP));
                  setDrag(null);
                  dy.setValue(0);
                  if (to !== i) tap();
                  moveTo(i, to);
                }}
              />
              <View style={[styles.dot, { backgroundColor: habit.color }]} />
              <View style={styles.text}>
                <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                  {habit.name}
                </Text>
                <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
                  {describeSchedule(scheduleOf(habit))}
                </Text>
              </View>
              <Pressable
                onPress={() => moveTo(i, i - 1)}
                disabled={i === 0}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Move ${habit.name} up`}
                style={[styles.arrow, { opacity: i === 0 ? 0.25 : 1 }]}
              >
                <Icon name="arrow-up" size={18} color={theme.text} />
              </Pressable>
              <Pressable
                onPress={() => moveTo(i, i + 1)}
                disabled={i === ids.length - 1}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Move ${habit.name} down`}
                style={[styles.arrow, { opacity: i === ids.length - 1 ? 0.25 : 1 }]}
              >
                <Icon name="arrow-down" size={18} color={theme.text} />
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { fontSize: 14, lineHeight: 20 },
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
    gap: 10,
  },
  lifted: { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  handle: { width: 44, height: ROW, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  text: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 12 },
  arrow: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
