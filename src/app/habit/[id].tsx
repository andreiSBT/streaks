import { Link, Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ColorPicker } from '../../components/ColorPicker';
import { Heatmap } from '../../components/Heatmap';
import { IconPicker } from '../../components/IconPicker';
import { useScreenHeader } from '../../components/HomeButton';
import { Icon, type IconName } from '../../components/Icon';
import { ScheduleEditor } from '../../components/ScheduleEditor';
import { Toggle } from '../../components/Toggle';
import { Button, Row, Section, Stepper } from '../../components/ui';
import { addDays, fromKey, weekGrid } from '../../dates';
import { labelOf } from '../../habitOps';
import { enter, exit, layout } from '../../motion';
import { tap } from '../../haptics';
import { formatTime } from '../../reminderPlan';
import { ensurePermission, reminderMode, remindersSupported } from '../../reminders';
import { completionRate, formatStreak, milestonesFor, scheduleOf, startOf, streakOf, todayOf } from '../../schedule';
import { useStore, type Habit } from '../../store';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { useToday } from '../../useToday';

const WEEKS = 12;

function goHome() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function NameField({ initial, onSave, theme }: { initial: string; onSave: (name: string) => void; theme: Theme }) {
  const [name, setName] = useState(initial);
  const save = () => {
    const trimmed = name.trim();
    if (trimmed && trimmed !== initial) onSave(trimmed);
    else setName(initial);
  };
  return (
    <TextInput
      value={name}
      onChangeText={setName}
      onBlur={save}
      onSubmitEditing={save}
      maxLength={60}
      returnKeyType="done"
      accessibilityLabel="Habit name"
      style={[styles.input, { color: theme.text, borderColor: theme.border }]}
    />
  );
}

function Stat({ icon, value, label, color, theme }: { icon?: IconName; value: string; label: string; color: string; theme: Theme }) {
  return (
    <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.statTop}>
        <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
        {icon && (
          <View style={[styles.statIcon, { backgroundColor: withAlpha(color, 0.14) }]}>
            <Icon name={icon} size={15} color={color} filled={icon === 'flame'} strokeWidth={icon === 'flame' ? 1.5 : 2.2} />
          </View>
        )}
      </View>
      <Text style={[styles.statLabel, { color: theme.muted }]}>{label}</Text>
    </View>
  );
}

export default function HabitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { habits, cycle, edit, increment, decrement, toggleSkip, setArchived, remove } = useStore();
  const habit = habits.find((h) => h.id === id);
  /** How many blocks of WEEKS the calendar has been paged back. */
  const [page, setPage] = useState(0);
  const header = useScreenHeader(theme, habit ? labelOf(habit) : 'Not found');

  if (!habit) {
    return (
      <View style={[styles.missing, { backgroundColor: theme.bg }]}>
        <Stack.Screen options={header} />
        <Text style={[styles.missingText, { color: theme.muted }]}>{"This habit doesn't exist any more."}</Text>
        <Link href="/" style={[styles.link, { color: theme.accent }]}>
          Back to your habits
        </Link>
      </View>
    );
  }

  const { current, best, unit } = streakOf(habit, today);
  const rate = completionRate(habit, today);
  const t = todayOf(habit, today);
  const milestones = milestonesFor(unit);

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={header} />

      {habit.archived && (
        <Animated.View entering={enter} exiting={exit} layout={layout} style={[styles.banner, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Icon name="archive" size={18} color={theme.muted} />
          <Text style={[styles.bannerText, { color: theme.text }]}>Archived. Hidden from your daily list.</Text>
          <Button label="Restore" icon="restore" theme={theme} onPress={() => setArchived(habit.id, false)} />
        </Animated.View>
      )}

      <Animated.View layout={layout} style={styles.stats}>
        <Stat icon="flame" value={String(current)} label={`Current streak (${unit}s)`} color={habit.color} theme={theme} />
        <Stat icon="award" value={String(best)} label={`Best streak (${unit}s)`} color={habit.color} theme={theme} />
        <Stat value={String(habit.done.length)} label="Total check-ins" color={habit.color} theme={theme} />
        <Stat value={`${Math.round(rate.rate * 100)}%`} label={rate.label} color={habit.color} theme={theme} />
      </Animated.View>

      {!habit.archived && (
        <Section
          title="Today"
          theme={theme}
          footer={t.skipped ? 'Skipped days pause your streak without breaking it.' : t.rest ? 'Today is a rest day for this habit.' : undefined}
        >
          {t.goal > 1 && (
            <Row label={t.done ? 'Goal reached' : 'Progress'} theme={theme}>
              <Stepper
                value={t.count}
                min={0}
                max={t.goal}
                onChange={(n) => {
                  tap();
                  if (n > t.count) increment(habit.id, today);
                  else decrement(habit.id, today);
                }}
                theme={theme}
                format={(n) => `${n} / ${t.goal}`}
                label="today's count"
              />
            </Row>
          )}
          <Row label={t.skipped ? 'Skipped today' : 'Can’t do it today?'} theme={theme} last>
            <Button
              label={t.skipped ? 'Undo skip' : 'Skip today'}
              icon={t.skipped ? 'restore' : 'minus'}
              theme={theme}
              onPress={() => {
                tap();
                toggleSkip(habit.id, today);
              }}
            />
          </Row>
        </Section>
      )}

      <History habit={habit} today={today} page={page} onPage={setPage} onCycle={(day) => cycle(habit.id, day)} theme={theme} />

      <Section title="Milestones" theme={theme} footer={`Earned by your best streak. Next: ${milestones.find((m) => m > best) ?? '—'} ${unit}s.`}>
        <View style={[styles.padded, styles.milestones]}>
          {milestones.map((m) => {
            const earned = best >= m;
            return (
              <View
                key={m}
                style={styles.milestone}
                accessibilityLabel={`${m}-${unit} streak ${earned ? 'earned' : 'not yet earned'}`}
              >
                <View
                  style={[
                    styles.medal,
                    earned ? { backgroundColor: habit.color } : { backgroundColor: theme.empty, borderColor: theme.border, borderWidth: 1 },
                  ]}
                >
                  <Icon name={earned ? 'award' : 'flame'} size={20} color={earned ? '#fff' : theme.muted} filled={!earned} strokeWidth={2.2} />
                </View>
                <Text style={[styles.medalLabel, { color: earned ? theme.text : theme.muted }]}>
                  {formatStreak(m, unit)}
                </Text>
              </View>
            );
          })}
        </View>
      </Section>

      <Section title="Name, icon and colour" theme={theme}>
        <View style={styles.padded}>
          {/* Keyed on the saved name so the field resets if the name changes elsewhere. */}
          <NameField key={habit.name} initial={habit.name} onSave={(name) => edit(habit.id, { name })} theme={theme} />
          <IconPicker value={habit.icon} onChange={(icon) => edit(habit.id, { icon })} color={habit.color} theme={theme} />
          <ColorPicker value={habit.color} onChange={(color) => edit(habit.id, { color })} theme={theme} />
        </View>
      </Section>

      <Section title="Schedule" theme={theme}>
        <View style={styles.padded}>
          <ScheduleEditor value={scheduleOf(habit)} onChange={(schedule) => edit(habit.id, { schedule })} color={habit.color} theme={theme} />
        </View>
      </Section>

      <Section
        title="Daily goal"
        theme={theme}
        footer={
          t.goal > 1
            ? `Tap the circle on the home screen to count up; the day is done at ${t.goal}. Changing the goal keeps past days as they are.`
            : 'Set a number to count up to each day, like 8 glasses of water.'
        }
      >
        <Row label="Times per day" theme={theme} last>
          <Stepper
            value={t.goal}
            min={1}
            max={20}
            onChange={(goal) => {
              tap();
              edit(habit.id, { goal });
            }}
            theme={theme}
            format={(n) => (n === 1 ? 'Once' : `${n}×`)}
            label="daily goal"
          />
        </Row>
      </Section>

      <ReminderSection habitId={habit.id} reminder={habit.reminder} restDays={scheduleOf(habit).kind === 'weekdays'} theme={theme} />

      <Animated.View layout={layout} style={styles.actions}>
        {/* Both show an Undo bar for a few seconds. */}
        {!habit.archived && (
          <Button
            label="Archive"
            icon="archive"
            theme={theme}
            onPress={() => {
              tap();
              setArchived(habit.id, true);
              goHome();
            }}
            style={styles.flex}
          />
        )}
        <Button
          label="Delete"
          icon="trash"
          theme={theme}
          destructive
          onPress={() => {
            goHome();
            remove(habit.id);
          }}
          style={styles.flex}
        />
      </Animated.View>
      {!habit.archived && (
        <Animated.Text entering={enter} exiting={exit} layout={layout} style={[styles.hint, { color: theme.muted }]}>
          Archiving hides a habit from your daily list but keeps its history, so you can bring it back later.
        </Animated.Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, padding: 12 },
  bannerText: { flex: 1, fontSize: 14, fontWeight: '500' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexGrow: 1, flexBasis: '45%', borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  statTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statValue: { fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  statIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  statLabel: { fontSize: 13, fontWeight: '500' },
  padded: { padding: 14, gap: 14 },
  milestones: { flexDirection: 'row', justifyContent: 'space-around' },
  milestone: { alignItems: 'center', gap: 6 },
  medal: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  medalLabel: { fontSize: 12, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  hint: { fontSize: 13, lineHeight: 18, textAlign: 'center', marginTop: -12 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  missingText: { fontSize: 16 },
  link: { fontSize: 16, fontWeight: '600' },
  historyNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  later: { flexDirection: 'row-reverse' },
});

function shortDate(day: string, withYear: boolean) {
  return fromKey(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) });
}

/** The calendar, paged back WEEKS at a time through older history. */
function History({
  habit,
  today,
  page,
  onPage,
  onCycle,
  theme,
}: {
  habit: Habit;
  today: string;
  page: number;
  onPage: (page: number) => void;
  onCycle: (day: string) => void;
  theme: Theme;
}) {
  const end = addDays(today, -7 * WEEKS * page);
  const grid = weekGrid(WEEKS, end);
  const first = grid[0][0];
  const last = grid[WEEKS - 1][6] > today ? today : grid[WEEKS - 1][6];
  // Older pages are only worth showing while there's history before this one.
  const canGoBack = first > startOf(habit);
  const withYear = first.slice(0, 4) !== today.slice(0, 4);
  const title = page === 0 ? `Last ${WEEKS} weeks` : `${shortDate(first, withYear)} – ${shortDate(last, withYear)}`;

  return (
    <Section title={title} theme={theme} footer="Tap a square to cycle it: done → skipped → empty.">
      {/* Keyed by page so each page of history fades in. */}
      <Animated.View key={page} entering={enter}>
        <Heatmap weeks={WEEKS} end={end} habit={habit} today={today} theme={theme} onCycle={onCycle} />
      </Animated.View>
      {(page > 0 || canGoBack) && (
        <View style={[styles.historyNav, { borderTopColor: theme.border }]}>
          <Button label="Earlier" icon="chevron-left" theme={theme} disabled={!canGoBack} onPress={() => onPage(page + 1)} />
          {page > 1 && <Button label="Today" theme={theme} onPress={() => onPage(0)} />}
          <Button label="Later" icon="chevron-right" theme={theme} disabled={page === 0} onPress={() => onPage(page - 1)} style={styles.later} />
        </View>
      )}
    </Section>
  );
}

/** An optional notification for this habit, on days it's still to do. */
function ReminderSection({
  habitId,
  reminder,
  restDays,
  theme,
}: {
  habitId: string;
  reminder?: { hour: number; minute: number };
  restDays: boolean;
  theme: Theme;
}) {
  const { edit } = useStore();
  const [blocked, setBlocked] = useState(false);
  const slot = reminder ? reminder.hour * 4 + Math.round(reminder.minute / 15) : 0;

  let footer = `Only on days it's still to do${restDays ? ', never on rest days' : ''}. Nothing once you've ticked it off or skipped it.`;
  if (reminderMode === 'while-open') footer += ' This browser only shows reminders while Streaks is open.';
  if (!remindersSupported) footer = "This browser can't show notifications.";
  if (blocked) footer = 'Notifications are blocked for Streaks. Allow them in your settings, then try again.';

  return (
    <Section title="Reminder" theme={theme} footer={footer}>
      <Row label="Remind me" theme={theme} last={!reminder}>
        <Toggle
          value={!!reminder}
          disabled={!remindersSupported}
          onChange={async (on) => {
            if (on && !(await ensurePermission())) return setBlocked(true);
            setBlocked(false);
            tap();
            edit(habitId, { reminder: on ? { hour: 9, minute: 0 } : undefined });
          }}
          theme={theme}
          label="Habit reminder"
        />
      </Row>
      {reminder && (
        <Row label="Time" theme={theme} last>
          <Stepper
            value={slot}
            min={0}
            max={95}
            onChange={(s) => edit(habitId, { reminder: { hour: Math.floor(s / 4), minute: (s % 4) * 15 } })}
            theme={theme}
            format={(s) => formatTime(Math.floor(s / 4), (s % 4) * 15)}
            label="reminder time"
          />
        </Row>
      )}
    </Section>
  );
}
