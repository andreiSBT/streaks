import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { tap } from '../haptics';
import { enter, exit, layout } from '../motion';
import { COLORS, type NewHabit } from '../store';
import type { Theme } from '../theme';
import type { Schedule } from '../types';
import { ColorPicker } from './ColorPicker';
import { Icon } from './Icon';
import { ScheduleEditor } from './ScheduleEditor';
import { Stepper, type PressState } from './ui';

type Props = {
  theme: Theme;
  /** Colour to preselect, so new habits cycle through the palette. */
  nextColor: string;
  onAdd: (habit: NewHabit) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const DAILY: Schedule = { kind: 'daily' };

/** A "New habit" button that expands into a name + colour form, with schedule and goal under "More options". */
export function AddHabit({ theme, nextColor, onAdd, open, onOpenChange }: Props) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(nextColor);
  const [more, setMore] = useState(false);
  const [schedule, setSchedule] = useState<Schedule>(DAILY);
  const [goal, setGoal] = useState(1);
  // Reset the colour each time the form opens (adjusting state during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setColor(nextColor);
  }
  const canAdd = name.trim().length > 0;

  const close = () => {
    onOpenChange(false);
    setName('');
    setMore(false);
    setSchedule(DAILY);
    setGoal(1);
  };

  const submit = () => {
    if (!canAdd) return;
    tap();
    onAdd({ name, color, schedule, goal });
    close();
  };

  if (!open) {
    return (
      <Animated.View key="button" entering={enter} exiting={exit}>
        <Pressable
          onPress={() => onOpenChange(true)}
          accessibilityRole="button"
          style={({ pressed, hovered }: PressState) => [
            styles.collapsed,
            { borderColor: hovered ? theme.muted : theme.border, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Icon name="plus" size={18} color={theme.muted} />
          <Text style={[styles.collapsedText, { color: theme.muted }]}>New habit</Text>
        </Pressable>
      </Animated.View>
    );
  }

  return (
    <Animated.View key="form" entering={enter} exiting={exit} layout={layout} style={[styles.box, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.row}>
        <TextInput
          autoFocus
          value={name}
          onChangeText={setName}
          onSubmitEditing={submit}
          placeholder="e.g. Read 10 pages"
          placeholderTextColor={theme.muted}
          returnKeyType="done"
          maxLength={60}
          accessibilityLabel="New habit name"
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <Pressable
          onPress={close}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={[styles.close, { backgroundColor: theme.empty }]}
        >
          <Icon name="x" size={16} color={theme.muted} strokeWidth={2.4} />
        </Pressable>
      </View>
      {more ? (
        <Animated.View entering={enter} layout={layout} style={[styles.more, { borderColor: theme.border }]}>
          <ScheduleEditor value={schedule} onChange={setSchedule} color={color} theme={theme} />
          <View style={styles.goalRow}>
            <Text style={[styles.goalLabel, { color: theme.text }]}>Times per day</Text>
            <Stepper
              value={goal}
              min={1}
              max={20}
              onChange={(n) => {
                tap();
                setGoal(n);
              }}
              theme={theme}
              format={(n) => (n === 1 ? 'Once' : `${n}×`)}
              label="daily goal"
            />
          </View>
        </Animated.View>
      ) : (
        <Pressable onPress={() => setMore(true)} accessibilityRole="button" hitSlop={6} style={styles.moreLink}>
          <Text style={[styles.moreText, { color: theme.muted }]}>More options: schedule and daily goal</Text>
          <Icon name="chevron-right" size={15} color={theme.muted} />
        </Pressable>
      )}
      <Animated.View layout={layout} style={styles.footer}>
        <ColorPicker value={color} onChange={setColor} theme={theme} />
        <Pressable
          onPress={submit}
          disabled={!canAdd}
          style={({ pressed }) => [styles.add, { backgroundColor: color, opacity: !canAdd ? 0.4 : pressed ? 0.8 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Add habit"
        >
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

/** Picks the palette colour after the last habit's, so neighbours differ. */
export function colorAfter(lastColor: string | undefined): string {
  if (!lastColor) return COLORS[0];
  return COLORS[(COLORS.indexOf(lastColor) + 1) % COLORS.length];
}

const styles = StyleSheet.create({
  collapsed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 18,
    paddingVertical: 16,
  },
  collapsedText: { fontSize: 16, fontWeight: '600' },
  box: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  add: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 10 },
  addText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  moreLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  moreText: { fontSize: 14, fontWeight: '600' },
  more: { gap: 14, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 14 },
  goalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  goalLabel: { fontSize: 16 },
});
