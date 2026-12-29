import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tap } from '../haptics';
import { describeSchedule } from '../schedule';
import type { Schedule } from '../types';
import type { Theme } from '../theme';
import { Segmented, Stepper } from './ui';

// Monday-first display order; values are JS weekdays (0 = Sunday).
const DAYS = [
  { value: 1, label: 'M', name: 'Monday' },
  { value: 2, label: 'T', name: 'Tuesday' },
  { value: 3, label: 'W', name: 'Wednesday' },
  { value: 4, label: 'T', name: 'Thursday' },
  { value: 5, label: 'F', name: 'Friday' },
  { value: 6, label: 'S', name: 'Saturday' },
  { value: 0, label: 'S', name: 'Sunday' },
];

type Kind = Schedule['kind'];

type Props = { value: Schedule; onChange: (s: Schedule) => void; color: string; theme: Theme };

export function ScheduleEditor({ value, onChange, color, theme }: Props) {
  const setKind = (kind: Kind) => {
    tap();
    if (kind === value.kind) return;
    if (kind === 'daily') onChange({ kind: 'daily' });
    else if (kind === 'weekdays') onChange({ kind: 'weekdays', days: [1, 2, 3, 4, 5] });
    else onChange({ kind: 'weekly', times: 3 });
  };

  const toggleDay = (day: number) => {
    if (value.kind !== 'weekdays') return;
    tap();
    const has = value.days.includes(day);
    // Keep at least one day selected.
    if (has && value.days.length === 1) return;
    onChange({ kind: 'weekdays', days: has ? value.days.filter((d) => d !== day) : [...value.days, day] });
  };

  return (
    <View style={styles.wrap}>
      <Segmented
        options={[
          { value: 'daily', label: 'Every day' },
          { value: 'weekdays', label: 'Some days' },
          { value: 'weekly', label: 'Per week' },
        ]}
        value={value.kind}
        onChange={setKind}
        theme={theme}
      />

      {value.kind === 'weekdays' && (
        <View style={styles.days} accessibilityRole="none">
          {DAYS.map((d) => {
            const on = value.days.includes(d.value);
            return (
              <Pressable
                key={d.value}
                onPress={() => toggleDay(d.value)}
                accessibilityRole="checkbox"
                accessibilityLabel={d.name}
                aria-checked={on}
                style={({ pressed }) => [
                  styles.day,
                  { backgroundColor: on ? color : theme.empty, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text style={[styles.dayText, { color: on ? '#fff' : theme.muted }]}>{d.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {value.kind === 'weekly' && (
        <View style={styles.weekly}>
          <Text style={[styles.label, { color: theme.text }]}>Times per week</Text>
          <Stepper
            value={value.times}
            min={1}
            max={7}
            onChange={(times) => {
              tap();
              onChange({ kind: 'weekly', times });
            }}
            theme={theme}
            label="times per week"
          />
        </View>
      )}

      <Text style={[styles.summary, { color: theme.muted }]}>
        {value.kind === 'daily' && 'Every day counts toward the streak.'}
        {value.kind === 'weekdays' &&
          `${describeSchedule(value)}. Other days are rest days: they won't break your streak, and doing it anyway still counts.`}
        {value.kind === 'weekly' &&
          `Any ${value.times} day${value.times === 1 ? '' : 's'} each week (Mon–Sun). The streak counts weeks in a row.`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  days: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  day: { flex: 1, maxWidth: 44, aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 14, fontWeight: '700' },
  weekly: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 16 },
  summary: { fontSize: 13, lineHeight: 18 },
});
