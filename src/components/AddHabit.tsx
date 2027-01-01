import { useEffect, useEffectEvent, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { stepGoal, GOAL_MAX, UNIT_MAX, TIMER_MAX } from '../habitOps';
import { tap } from '../haptics';
import { t } from '../i18n';
import { enter, exit, layout } from '../motion';
import { COLORS, type NewHabit } from '../store';
import { describeTemplate, templates } from '../templates';
import type { Theme } from '../theme';
import type { Schedule, TimeOfDay } from '../types';
import { ColorPicker } from './ColorPicker';
import { Icon } from './Icon';
import { ScheduleEditor } from './ScheduleEditor';
import { Segmented, Stepper, type PressState } from './ui';

type Props = {
  theme: Theme;
  /** Colour to preselect, so new habits cycle through the palette. */
  nextColor: string;
  onAdd: (habit: NewHabit) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const DAILY: Schedule = { kind: 'daily' };

type Kind = 'build' | 'quit';
const kinds = (): { value: Kind; label: string }[] => [
  { value: 'build', label: t('To build') },
  { value: 'quit', label: t('To quit') },
];

export type TimeChoice = TimeOfDay | 'any';
export const timeChoices = (): { value: TimeChoice; label: string }[] => [
  { value: 'any', label: t('Any') },
  { value: 'morning', label: t('Morning') },
  { value: 'afternoon', label: t('Afternoon') },
  { value: 'evening', label: t('Evening') },
];

/** Timer lengths: 1–10 minutes by 1, then by 5. 0 = no timer. */
export function stepTimer(v: number, dir: 1 | -1): number {
  if (dir > 0) return v < 10 ? v + 1 : v + 5;
  return v <= 10 ? v - 1 : v - 5;
}

export const formatGoal = (n: number, unit?: string) => (n === 1 ? t('Once') : unit ? `${n} ${unit}` : `${n}×`);

/** Ready-made habits; one tap adds one. */
export function TemplateChips({ theme, onPick }: { theme: Theme; onPick: (habit: NewHabit) => void }) {
  return (
    <View style={styles.chips}>
      {templates().map((tpl) => (
        <Pressable
          key={tpl.name}
          onPress={() => {
            tap();
            onPick(tpl);
          }}
          accessibilityRole="button"
          accessibilityLabel={t('Add {name}: {detail}', { name: tpl.name, detail: describeTemplate(tpl) })}
          style={({ pressed, hovered }: PressState) => [
            styles.chip,
            { borderColor: hovered ? theme.muted : theme.border, backgroundColor: theme.card, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <Text style={styles.chipIcon}>{tpl.icon}</Text>
          <View>
            <Text style={[styles.chipText, { color: theme.text }]}>{tpl.name}</Text>
            <Text style={[styles.chipDetail, { color: theme.muted }]}>{describeTemplate(tpl)}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** A "New habit" button that expands into a form, with schedule, goal and more under "More options". */
export function AddHabit({ theme, nextColor, onAdd, open, onOpenChange }: Props) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(nextColor);
  const [kind, setKind] = useState<Kind>('build');
  const [more, setMore] = useState(false);
  const [schedule, setSchedule] = useState<Schedule>(DAILY);
  const [goal, setGoal] = useState(1);
  const [unit, setUnit] = useState('');
  const [time, setTime] = useState<TimeChoice>('any');
  const [timer, setTimer] = useState(0);
  // Reset the colour each time the form opens (adjusting state during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setColor(nextColor);
  }
  const canAdd = name.trim().length > 0;
  const quit = kind === 'quit';

  const close = () => {
    onOpenChange(false);
    setName('');
    setKind('build');
    setMore(false);
    setSchedule(DAILY);
    setGoal(1);
    setUnit('');
    setTime('any');
    setTimer(0);
  };

  // Android's back gesture closes the open form before leaving the screen.
  const onBack = useEffectEvent(() => {
    close();
    return true;
  });
  useEffect(() => {
    if (!open || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
    return () => sub.remove();
  }, [open]);

  const submit = () => {
    if (!canAdd) return;
    tap();
    onAdd(
      quit
        ? { name, color, kind: 'quit' }
        : { name, color, schedule, goal, unit, timeOfDay: time === 'any' ? undefined : time, timer: timer || undefined },
    );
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
          <Text style={[styles.collapsedText, { color: theme.muted }]}>{t('New habit')}</Text>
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
          placeholder={quit ? t('e.g. No snacks after dinner') : t('e.g. Read 10 pages')}
          placeholderTextColor={theme.muted}
          returnKeyType="done"
          maxLength={60}
          accessibilityLabel={t('New habit name')}
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <Pressable
          onPress={close}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('Cancel')}
          style={[styles.close, { backgroundColor: theme.empty }]}
        >
          <Icon name="x" size={16} color={theme.muted} strokeWidth={2.4} />
        </Pressable>
      </View>

      <Animated.View layout={layout} style={styles.kindRow}>
        <Text style={[styles.goalLabel, { color: theme.text }]}>{t('A habit')}</Text>
        <Segmented
          options={kinds()}
          value={kind}
          onChange={(k) => {
            tap();
            setKind(k);
          }}
          theme={theme}
        />
      </Animated.View>
      {quit && (
        <Animated.Text entering={enter} exiting={exit} layout={layout} style={[styles.hint, { color: theme.muted }]}>
          {t('Counts the days since you last slipped. Tap its circle on a day you slip.')}
        </Animated.Text>
      )}

      {!name.trim() && (
        <Animated.View entering={enter} exiting={exit} layout={layout} style={styles.ideas}>
          <Text style={[styles.ideasTitle, { color: theme.muted }]}>{t('Or pick an idea').toUpperCase()}</Text>
          <TemplateChips
            theme={theme}
            onPick={(tpl) => {
              onAdd(tpl);
              close();
            }}
          />
        </Animated.View>
      )}

      {!quit &&
        (more ? (
          <Animated.View entering={enter} exiting={exit} layout={layout} style={[styles.more, { borderColor: theme.border }]}>
            <ScheduleEditor value={schedule} onChange={setSchedule} color={color} theme={theme} />
            <View style={styles.goalRow}>
              <Text style={[styles.goalLabel, { color: theme.text }]}>{t('Daily goal')}</Text>
              <Stepper
                value={goal}
                min={1}
                max={GOAL_MAX}
                step={stepGoal}
                onChange={(n) => {
                  tap();
                  setGoal(n);
                }}
                theme={theme}
                format={(n) => formatGoal(n, unit.trim())}
                label={t('daily goal')}
              />
            </View>
            {goal > 1 && (
              <Animated.View entering={enter} exiting={exit} style={styles.goalRow}>
                <Text style={[styles.goalLabel, { color: theme.text }]}>{t('Counted in')}</Text>
                <TextInput
                  value={unit}
                  onChangeText={setUnit}
                  placeholder={t('times, glasses, min…')}
                  placeholderTextColor={theme.muted}
                  maxLength={UNIT_MAX}
                  accessibilityLabel={t('Unit')}
                  style={[styles.input, styles.unitInput, { color: theme.text, borderColor: theme.border }]}
                />
              </Animated.View>
            )}
            <Text style={[styles.goalLabel, { color: theme.text }]}>{t('Time of day')}</Text>
            <Segmented
              options={timeChoices()}
              value={time}
              onChange={(v) => {
                tap();
                setTime(v);
              }}
              theme={theme}
            />
            <View style={styles.goalRow}>
              <Text style={[styles.goalLabel, { color: theme.text }]}>{t('Timer')}</Text>
              <Stepper
                value={timer}
                min={0}
                max={TIMER_MAX}
                step={stepTimer}
                onChange={(n) => {
                  tap();
                  setTimer(n);
                }}
                theme={theme}
                format={(n) => (n === 0 ? t('Off') : t('{n} min', { n }))}
                label={t('timer length')}
              />
            </View>
          </Animated.View>
        ) : (
          <Pressable onPress={() => setMore(true)} accessibilityRole="button" hitSlop={6} style={styles.moreLink}>
            <Text style={[styles.moreText, { color: theme.muted }]}>{t('More options: schedule, goal, time and timer')}</Text>
            <Icon name="chevron-right" size={15} color={theme.muted} />
          </Pressable>
        ))}
      <Animated.View layout={layout} style={styles.footer}>
        <ColorPicker value={color} onChange={setColor} theme={theme} />
        <Pressable
          onPress={submit}
          disabled={!canAdd}
          style={({ pressed }) => [styles.add, { backgroundColor: color, opacity: !canAdd ? 0.4 : pressed ? 0.8 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel={t('Add habit')}
        >
          <Text style={styles.addText}>{t('Add')}</Text>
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
  unitInput: { flex: 0, width: 170, paddingVertical: 8 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  kindRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  hint: { fontSize: 13, lineHeight: 18, marginTop: -6 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  add: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 10 },
  addText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  moreLink: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  moreText: { fontSize: 14, fontWeight: '600' },
  more: { gap: 14, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 14 },
  goalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  goalLabel: { fontSize: 16 },
  ideas: { gap: 8 },
  ideasTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  chipIcon: { fontSize: 20 },
  chipText: { fontSize: 14, fontWeight: '600' },
  chipDetail: { fontSize: 12, fontWeight: '500' },
});
