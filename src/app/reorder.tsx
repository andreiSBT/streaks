import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenHeader } from '../components/HomeButton';
import { Icon } from '../components/Icon';
import { tap } from '../haptics';
import { labelOf } from '../habitOps';
import { t } from '../i18n';
import { describeSchedule, scheduleOf } from '../schedule';
import { useStore, type Habit } from '../store';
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

const SLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };

type RowProps = {
  habit: Habit;
  index: number;
  count: number;
  /** Where the row should rest: its slot, shifted while another row is dragged past it. */
  target: number;
  dragging: boolean;
  /** Finger movement of the row being dragged. */
  dragY: SharedValue<number>;
  theme: Theme;
  onDragStart: (pageY: number) => void;
  onDragMove: (pageY: number) => void;
  onDragEnd: (pageY: number) => void;
  onMove: (to: number) => void;
};

/**
 * One habit. Rows are absolutely positioned and glide to their target, so
 * neighbours slide out of the way during a drag and a dropped row settles
 * from where it was let go.
 */
function ReorderRow({ habit, index, count, target, dragging, dragY, theme, onDragStart, onDragMove, onDragEnd, onMove }: RowProps) {
  const y = useSharedValue(target);
  useEffect(() => {
    if (!dragging) y.set(withTiming(target, SLIDE));
  }, [target, dragging, y]);
  const position = useAnimatedStyle(
    () => ({ transform: [{ translateY: dragging ? index * STEP + dragY.get() : y.get() }] }),
    [dragging, index],
  );

  return (
    <Animated.View
      style={[
        styles.row,
        { backgroundColor: theme.card, borderColor: dragging ? habit.color : theme.border, zIndex: dragging ? 10 : 1 },
        dragging && styles.lifted,
        position,
      ]}
    >
      <DragHandle
        theme={theme}
        label={t('Drag to reorder {name}', { name: habit.name })}
        onStart={onDragStart}
        onMove={onDragMove}
        onEnd={(pageY) => {
          // Settle from the drop point rather than jumping to the slot.
          y.set(index * STEP + dragY.get());
          onDragEnd(pageY);
        }}
      />
      <View style={[styles.dot, { backgroundColor: habit.color }]} />
      <View style={styles.text}>
        <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
          {labelOf(habit)}
        </Text>
        <Text style={[styles.meta, { color: theme.muted }]} numberOfLines={1}>
          {describeSchedule(scheduleOf(habit))}
        </Text>
      </View>
      <Pressable
        onPress={() => onMove(index - 1)}
        disabled={index === 0}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('Move {name} up', { name: habit.name })}
        style={[styles.arrow, { opacity: index === 0 ? 0.25 : 1 }]}
      >
        <Icon name="arrow-up" size={18} color={theme.text} />
      </Pressable>
      <Pressable
        onPress={() => onMove(index + 1)}
        disabled={index === count - 1}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t('Move {name} down', { name: habit.name })}
        style={[styles.arrow, { opacity: index === count - 1 ? 0.25 : 1 }]}
      >
        <Icon name="arrow-down" size={18} color={theme.text} />
      </Pressable>
    </Animated.View>
  );
}

export default function ReorderScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { active, reorder } = useStore();
  const header = useScreenHeader(theme, t('Reorder'));
  const ids = active.map((h) => h.id);
  const [drag, setDrag] = useState<{ from: number; hover: number; startY: number } | null>(null);
  const dragY = useSharedValue(0);

  const clampIndex = (i: number) => Math.max(0, Math.min(ids.length - 1, i));

  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= ids.length) return;
    tap();
    const next = [...ids];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    reorder(next);
  };

  return (
    <ScrollView scrollEnabled={!drag} contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
      <Stack.Screen options={header} />
      <Text style={[styles.intro, { color: theme.muted }]}>
        {t('Drag the handle to change the order on your home screen, or use the arrows.')}
      </Text>

      <View style={{ height: ids.length * STEP - GAP }}>
        {active.map((habit, i) => {
          let offset = 0;
          if (drag && i !== drag.from) {
            if (drag.from < drag.hover && i > drag.from && i <= drag.hover) offset = -STEP;
            if (drag.from > drag.hover && i >= drag.hover && i < drag.from) offset = STEP;
          }
          return (
            <ReorderRow
              key={habit.id}
              habit={habit}
              index={i}
              count={ids.length}
              target={i * STEP + offset}
              dragging={drag?.from === i}
              dragY={dragY}
              theme={theme}
              onDragStart={(pageY) => {
                tap();
                dragY.set(0);
                setDrag({ from: i, hover: i, startY: pageY });
              }}
              onDragMove={(pageY) => {
                if (drag?.from !== i) return;
                // Keep the row inside the list.
                const d = Math.max(-i * STEP, Math.min((ids.length - 1 - i) * STEP, pageY - drag.startY));
                dragY.set(d);
                const hover = clampIndex(Math.round(i + d / STEP));
                if (hover !== drag.hover) setDrag({ ...drag, hover });
              }}
              onDragEnd={(pageY) => {
                if (drag?.from !== i) return;
                const to = clampIndex(Math.round(i + (pageY - drag.startY) / STEP));
                setDrag(null);
                moveTo(i, to);
              }}
              onMove={(to) => moveTo(i, to)}
            />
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
    top: 0,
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
