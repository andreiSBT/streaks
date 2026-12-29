import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fromKey, weekdayOrder, weekGrid, weekStart } from '../dates';
import { countOn, dayState, goalOf } from '../schedule';
import type { Habit } from '../types';
import { tap } from '../haptics';
import { withAlpha, type Theme } from '../theme';
import { Icon } from './Icon';

const GAP = 4;
const PAD = 14;
const LABEL_W = 16;

type Props = {
  weeks: number;
  /** The grid ends with the week containing this day (default: today). */
  end?: string;
  habit: Habit;
  today: string;
  theme: Theme;
  /** Tap on a day: empty → done → skipped → empty. */
  onCycle: (day: string) => void;
};

/** A weeks × 7 calendar that sizes its squares to fit the available width. */
export function Heatmap({ weeks, end, habit, today, theme, onCycle }: Props) {
  const color = habit.color;
  const [width, setWidth] = useState(0);
  const last = end ?? today;
  const first = weekStart();
  // `first` is a dependency because weekGrid reads the week-start setting.
  const grid = useMemo(() => weekGrid(weeks, last), [weeks, last, first]); // eslint-disable-line react-hooks/exhaustive-deps
  // Label every other row, e.g. M · W · F · S.
  const rowLabels = weekdayOrder().map((d, i) => (i % 2 === 0 ? 'SMTWTFS'[d] : ''));

  const cell = width ? Math.max(10, Math.min(24, Math.floor((width - PAD * 2 - LABEL_W - GAP * weeks) / weeks))) : 18;

  // Label a column when its month differs from the previous column's.
  const months = grid.map((week, i) => {
    const month = fromKey(week[0]).getMonth();
    const prev = i > 0 ? fromKey(grid[i - 1][0]).getMonth() : -1;
    if (month === prev) return '';
    // Skip a label on the first column if the next month starts very soon after.
    if (i === 0 && fromKey(week[0]).getDate() > 21) return '';
    return fromKey(week[0]).toLocaleDateString(undefined, { month: 'short' });
  });

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.row, { gap: GAP }]}>
        <View style={{ width: LABEL_W }} />
        {months.map((m, i) => (
          <View key={i} style={{ width: cell, height: 16, overflow: 'visible' }}>
            {m ? (
              // Wider than its column on purpose: the label overhangs into the empty columns beside it.
              <Text style={[styles.month, { color: theme.muted }]}>{m}</Text>
            ) : null}
          </View>
        ))}
      </View>
      <View style={[styles.row, { gap: GAP }]}>
        <View style={[styles.column, { width: LABEL_W, gap: GAP }]}>
          {rowLabels.map((l, i) => (
            <Text key={i} style={[styles.rowLabel, { color: theme.muted, height: cell, lineHeight: cell }]}>
              {l}
            </Text>
          ))}
        </View>
        {grid.map((week) => (
          <View key={week[0]} style={[styles.column, { gap: GAP }]}>
            {week.map((day) => {
              const future = day > today;
              const state = dayState(habit, day);
              const isDone = state === 'done';
              const bg = future
                ? 'transparent'
                : isDone
                  ? color
                  : state === 'partial'
                    ? withAlpha(color, 0.2 + (countOn(habit, day) / goalOf(habit)) * 0.5)
                    : state === 'rest'
                      ? withAlpha(theme.empty, 0.45)
                      : theme.empty;
              return (
                <Pressable
                  key={day}
                  disabled={future}
                  onPress={() => {
                    tap();
                    onCycle(day);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${fromKey(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}${state === 'skipped' ? ', skipped' : state === 'rest' ? ', rest day' : ''}`}
                  aria-checked={isDone}
                  aria-disabled={future}
                  style={({ pressed }) => [
                    {
                      width: cell,
                      height: cell,
                      borderRadius: Math.round(cell / 4.5),
                      backgroundColor: bg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    day === today && { borderWidth: 2, borderColor: color },
                    pressed && styles.pressed,
                  ]}
                >
                  {state === 'skipped' && !future ? (
                    <Icon name="minus" size={Math.max(8, cell - 8)} color={theme.muted} strokeWidth={3} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: PAD, gap: 6 },
  row: { flexDirection: 'row' },
  column: { flexDirection: 'column' },
  month: { position: 'absolute', left: 0, width: 48, fontSize: 11, fontWeight: '600' },
  rowLabel: { fontSize: 10, fontWeight: '600' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.88 }] },
});
