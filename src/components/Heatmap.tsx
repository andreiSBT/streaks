import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fromKey, weekdayLetters, weekdayOrder, weekGrid, weekStart } from '../dates';
import { locale, t } from '../i18n';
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
  /** Tap on a day: empty → done → skipped → empty (quit habits: slipped ⇄ clean). */
  onCycle: (day: string) => void;
  /** Long press on a day, e.g. to write a note for it. */
  onLongPress?: (day: string) => void;
  /** A day to outline, e.g. the one whose note is open. */
  selected?: string;
};

/** A weeks × 7 calendar that sizes its squares to fit the available width. */
export function Heatmap({ weeks, end, habit, today, theme, onCycle, onLongPress, selected }: Props) {
  const color = habit.color;
  const [width, setWidth] = useState(0);
  const last = end ?? today;
  const first = weekStart();
  // `first` is a dependency because weekGrid reads the week-start setting.
  const grid = useMemo(() => weekGrid(weeks, last), [weeks, last, first]); // eslint-disable-line react-hooks/exhaustive-deps
  // Label every other row, e.g. M · W · F · S.
  const letters = weekdayLetters();
  const rowLabels = weekdayOrder().map((d, i) => (i % 2 === 0 ? letters[d] : ''));

  const cell = width ? Math.max(10, Math.min(24, Math.floor((width - PAD * 2 - LABEL_W - GAP * weeks) / weeks))) : 18;

  // Label a column when its month differs from the previous column's.
  const months = grid.map((week, i) => {
    const month = fromKey(week[0]).getMonth();
    const prev = i > 0 ? fromKey(grid[i - 1][0]).getMonth() : -1;
    if (month === prev) return '';
    // Skip a label on the first column if the next month starts very soon after.
    if (i === 0 && fromKey(week[0]).getDate() > 21) return '';
    return fromKey(week[0]).toLocaleDateString(locale(), { month: 'short' });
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
                : state === 'slipped'
                  ? withAlpha(theme.danger, 0.2)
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
                  onLongPress={onLongPress ? () => onLongPress(day) : undefined}
                  delayLongPress={400}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`${fromKey(day).toLocaleDateString(locale(), { weekday: 'long', month: 'long', day: 'numeric' })}${state === 'skipped' ? t(', skipped') : state === 'rest' ? t(', rest day') : state === 'slipped' ? t(', slipped') : ''}${habit.notes?.[day] ? t(', note: {note}', { note: habit.notes[day] }) : ''}`}
                  aria-checked={habit.kind === 'quit' ? state === 'slipped' : isDone}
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
                    day === selected && { borderWidth: 2, borderColor: theme.text },
                    pressed && styles.pressed,
                  ]}
                >
                  {state === 'skipped' && !future ? (
                    <Icon name="minus" size={Math.max(8, cell - 8)} color={theme.muted} strokeWidth={3} />
                  ) : state === 'slipped' ? (
                    <Icon name="x" size={Math.max(8, cell - 8)} color={theme.danger} strokeWidth={3} />
                  ) : null}
                  {habit.notes?.[day] ? (
                    <View style={[styles.noteDot, { backgroundColor: isDone ? '#fff' : theme.text }]} />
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
  noteDot: { position: 'absolute', top: 2, right: 2, width: 4, height: 4, borderRadius: 2 },
});
