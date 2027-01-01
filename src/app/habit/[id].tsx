import { Link, Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ColorPicker } from '../../components/ColorPicker';
import { Heatmap } from '../../components/Heatmap';
import { IconPicker } from '../../components/IconPicker';
import { useScreenHeader } from '../../components/HomeButton';
import { Icon, type IconName } from '../../components/Icon';
import { ScheduleEditor } from '../../components/ScheduleEditor';
import { Toggle } from '../../components/Toggle';
import { Button, Row, Section, Segmented, Stepper } from '../../components/ui';
import { addDays, fromKey, shortDate, weekGrid } from '../../dates';
import { formatGoal, stepTimer, timeChoices, type TimeChoice } from '../../components/AddHabit';
import { GOAL_MAX, labelOf, NOTE_MAX, pausedOn, stepGoal, TIMER_MAX, UNIT_MAX } from '../../habitOps';
import { locale, t as tr, tn } from '../../i18n';
import { enter, exit, layout } from '../../motion';
import { tap } from '../../haptics';
import { formatTime } from '../../reminderPlan';
import { ensurePermission, reminderMode, remindersSupported } from '../../reminders';
import { completionRate, formatStreak, isQuit, milestonesFor, scheduleOf, startOf, streakOf, todayOf } from '../../schedule';
import { useStore, type Habit } from '../../store';
import type { TimeOfDay } from '../../types';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { useToday } from '../../useToday';

const WEEKS = 12;

/** Reminder times that match each time of day. */
export const TIME_DEFAULTS: Record<TimeOfDay | 'any', { hour: number; minute: number }> = {
  morning: { hour: 8, minute: 0 },
  afternoon: { hour: 13, minute: 0 },
  evening: { hour: 19, minute: 0 },
  any: { hour: 9, minute: 0 },
};

const pauses = () => [
  { days: 3, label: tn(3, '{n} day', '{n} days') },
  { days: 7, label: tn(1, '{n} week', '{n} weeks') },
  { days: 14, label: tn(2, '{n} week', '{n} weeks') },
];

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
      accessibilityLabel={tr('Habit name')}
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
  const { habits, cycle, edit, increment, decrement, toggleSkip, toggleSlip, setArchived, remove, setNote, pause, resume } = useStore();
  const habit = habits.find((h) => h.id === id);
  /** How many blocks of WEEKS the calendar has been paged back. */
  const [page, setPage] = useState(0);
  /** The day whose note is open. */
  const [noteDay, setNoteDay] = useState<string | null>(null);
  const header = useScreenHeader(theme, habit ? labelOf(habit) : tr('Not found'));

  if (!habit) {
    return (
      <View style={[styles.missing, { backgroundColor: theme.bg }]}>
        <Stack.Screen options={header} />
        <Text style={[styles.missingText, { color: theme.muted }]}>{tr("This habit doesn't exist any more.")}</Text>
        <Link href="/" style={[styles.link, { color: theme.accent }]}>
          {tr('Back to your habits')}
        </Link>
      </View>
    );
  }

  const { current, best, unit } = streakOf(habit, today);
  const rate = completionRate(habit, today);
  const t = todayOf(habit, today);
  const milestones = milestonesFor(unit);
  const nextMilestone = milestones.find((m) => m > best);
  const quit = isQuit(habit);
  const paused = pausedOn(habit, today);
  const quick = t.goal >= 50 ? 10 : 5;

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <Stack.Screen options={header} />

      {habit.archived && (
        <Animated.View entering={enter} exiting={exit} layout={layout} style={[styles.banner, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Icon name="archive" size={18} color={theme.muted} />
          <Text style={[styles.bannerText, { color: theme.text }]}>{tr('Archived. Hidden from your daily list.')}</Text>
          <Button label={tr('Restore')} icon="restore" theme={theme} onPress={() => setArchived(habit.id, false)} />
        </Animated.View>
      )}

      <Animated.View layout={layout} style={styles.stats}>
        <Stat icon="flame" value={String(current)} label={quit ? tr('Days clean') : unit === 'week' ? tr('Current streak (weeks)') : tr('Current streak (days)')} color={habit.color} theme={theme} />
        <Stat icon="award" value={String(best)} label={quit ? tr('Longest run (days)') : unit === 'week' ? tr('Best streak (weeks)') : tr('Best streak (days)')} color={habit.color} theme={theme} />
        {quit ? (
          <Stat value={String(habit.slips?.length ?? 0)} label={tr('Slips')} color={habit.color} theme={theme} />
        ) : (
          <Stat value={String(habit.done.length)} label={tr('Total check-ins')} color={habit.color} theme={theme} />
        )}
        <Stat value={`${Math.round(rate.rate * 100)}%`} label={rate.label} color={habit.color} theme={theme} />
      </Animated.View>

      {!habit.archived && quit && (
        <Section title={tr('Today')} theme={theme} footer={tr('A slip resets the count of days clean. Your longest run is kept.')}>
          <Row label={t.slipped ? tr('Slipped today') : tr('Slipped today?')} theme={theme} last>
            <Button
              label={t.slipped ? tr('Undo') : tr('Log a slip')}
              icon={t.slipped ? 'restore' : 'x'}
              theme={theme}
              destructive={!t.slipped}
              onPress={() => {
                tap();
                toggleSlip(habit.id, today);
              }}
            />
          </Row>
        </Section>
      )}

      {!habit.archived && !quit && (
        <Section
          title={tr('Today')}
          theme={theme}
          footer={
            paused
              ? tr('Paused until {date}. Paused days are skipped, so your streak is safe.', { date: shortDate(habit.pause!.to) })
              : t.skipped
                ? tr('Skipped days pause your streak without breaking it.')
                : t.rest
                  ? tr('Today is a rest day for this habit.')
                  : undefined
          }
        >
          {t.goal > 1 && (
            <Row label={t.done ? tr('Goal reached') : tr('Progress')} theme={theme}>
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
                format={(n) => `${n} / ${t.goal}${habit.unit ? ` ${habit.unit}` : ''}`}
                label={tr("today's count")}
              />
            </Row>
          )}
          {t.goal >= 10 && !t.done && (
            <Row label={tr('Add more at once')} theme={theme}>
              <Button
                label={`+${quick}`}
                theme={theme}
                onPress={() => {
                  tap();
                  increment(habit.id, today, quick);
                }}
              />
            </Row>
          )}
          <Row label={t.skipped ? tr('Skipped today') : tr('Can’t do it today?')} theme={theme} last>
            <Button
              label={t.skipped ? tr('Undo skip') : tr('Skip today')}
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

      <History
        habit={habit}
        today={today}
        page={page}
        onPage={setPage}
        onCycle={(day) => cycle(habit.id, day)}
        onLongPress={(day) => {
          tap();
          setNoteDay(day);
        }}
        selected={noteDay ?? undefined}
        theme={theme}
      />

      <NotesSection
        habit={habit}
        day={noteDay ?? today}
        today={today}
        onDay={setNoteDay}
        onSave={(day, text) => setNote(habit.id, day, text)}
        theme={theme}
      />

      <Section title={tr('Milestones')} theme={theme} footer={tr('Earned by your best streak. Next: {next}.', { next: nextMilestone ? formatStreak(nextMilestone, unit) : '—' })}>
        <View style={[styles.padded, styles.milestones]}>
          {milestones.map((m) => {
            const earned = best >= m;
            return (
              <View
                key={m}
                style={styles.milestone}
                accessibilityLabel={`${unit === 'week' ? tn(m, '{n}-week streak', '{n}-week streak') : tn(m, '{n}-day streak', '{n}-day streak')} ${earned ? tr('earned') : tr('not yet earned')}`}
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

      <Section title={tr('Name, icon and colour')} theme={theme}>
        <View style={styles.padded}>
          {/* Keyed on the saved name so the field resets if the name changes elsewhere. */}
          <NameField key={habit.name} initial={habit.name} onSave={(name) => edit(habit.id, { name })} theme={theme} />
          <IconPicker value={habit.icon} onChange={(icon) => edit(habit.id, { icon })} color={habit.color} theme={theme} />
          <ColorPicker value={habit.color} onChange={(color) => edit(habit.id, { color })} theme={theme} />
        </View>
      </Section>

      {!quit && (
      <Section title={tr('Schedule')} theme={theme}>
        <View style={styles.padded}>
          <ScheduleEditor value={scheduleOf(habit)} onChange={(schedule) => edit(habit.id, { schedule })} color={habit.color} theme={theme} />
        </View>
      </Section>

      )}

      {!quit && (
      <Section
        title={tr('Daily goal')}
        theme={theme}
        footer={
          t.goal > 1
            ? tr('Tap the circle on the home screen to count up; the day is done at {goal}. Changing the goal keeps past days as they are.', {
                goal: `${t.goal}${habit.unit ? ` ${habit.unit}` : ''}`,
              })
            : tr('Set an amount to reach each day, like 8 glasses of water or 20 pages.')
        }
      >
        <Row label={tr('Each day')} theme={theme} last={t.goal === 1}>
          <Stepper
            value={t.goal}
            min={1}
            max={GOAL_MAX}
            step={stepGoal}
            onChange={(goal) => {
              tap();
              edit(habit.id, { goal });
            }}
            theme={theme}
            format={(n) => formatGoal(n, habit.unit)}
            label={tr('daily goal')}
          />
        </Row>
        {t.goal > 1 && (
          <Row label={tr('Counted in')} theme={theme} last>
            <UnitField key={habit.unit ?? ''} initial={habit.unit ?? ''} onSave={(unit) => edit(habit.id, { unit })} theme={theme} />
          </Row>
        )}
      </Section>
      )}

      {!quit && (
        <Section
          title={tr('Time of day')}
          theme={theme}
          footer={
            habit.reminder
              ? tr('Groups it on the home screen when grouping is on in Settings. Changing it moves the reminder to match.')
              : tr('Groups it on the home screen when grouping is on in Settings.')
          }
        >
          <View style={styles.padded}>
            <Segmented
              options={timeChoices()}
              value={(habit.timeOfDay ?? 'any') as TimeChoice}
              onChange={(v) => {
                tap();
                edit(habit.id, {
                  timeOfDay: v === 'any' ? undefined : v,
                  ...(habit.reminder ? { reminder: TIME_DEFAULTS[v] } : {}),
                });
              }}
              theme={theme}
            />
          </View>
        </Section>
      )}

      {!quit && (
        <Section
          title={tr('Timer')}
          theme={theme}
          footer={
            habit.unit && /^min/i.test(habit.unit)
              ? tr('When the timer ends, its minutes are added to today.')
              : tr('When the timer ends, today is ticked off.')
          }
        >
          <Row label={tr('Length')} theme={theme} last={!habit.timer}>
            <Stepper
              value={habit.timer ?? 0}
              min={0}
              max={TIMER_MAX}
              step={stepTimer}
              onChange={(n) => {
                tap();
                edit(habit.id, { timer: n || undefined });
              }}
              theme={theme}
              format={(n) => (n === 0 ? tr('Off') : tr('{n} min', { n }))}
              label={tr('timer length')}
            />
          </Row>
          {!!habit.timer && !habit.archived && (
            <Row label={tr('Ready when you are')} theme={theme} last>
              <Button label={tr('Start')} icon="play" theme={theme} onPress={() => router.push({ pathname: '/timer/[id]', params: { id: habit.id } })} />
            </Row>
          )}
        </Section>
      )}

      {!quit && !habit.archived && (
        <Section
          title={tr('Pause')}
          theme={theme}
          footer={
            paused
              ? tr('Resuming clears the rest of the pause, so today counts again.')
              : tr('Away or ill? Paused days are skipped, so your streak is kept and reminders stay quiet.')
          }
        >
          {habit.pause && habit.pause.to >= today ? (
            <Row label={tr('Paused until {date}', { date: shortDate(habit.pause.to) })} theme={theme} last>
              <Button
                label={tr('Resume')}
                icon="play"
                theme={theme}
                onPress={() => {
                  tap();
                  resume(habit.id, today);
                }}
              />
            </Row>
          ) : (
            <Row label={tr('Pause for')} theme={theme} last>
              {pauses().map((p) => (
                <Button
                  key={p.days}
                  label={p.label}
                  theme={theme}
                  style={styles.pauseButton}
                  onPress={() => {
                    tap();
                    pause(habit.id, today, p.days);
                  }}
                />
              ))}
            </Row>
          )}
        </Section>
      )}

      {!quit && (
        <ReminderSection
          habitId={habit.id}
          reminder={habit.reminder}
          defaultTime={TIME_DEFAULTS[habit.timeOfDay ?? 'any']}
          restDays={scheduleOf(habit).kind === 'weekdays'}
          theme={theme}
        />
      )}

      <Animated.View layout={layout} style={styles.actions}>
        {/* Both show an Undo bar for a few seconds. */}
        {!habit.archived && (
          <Button
            label={tr('Archive')}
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
          label={tr('Delete')}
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
          {tr('Archiving hides a habit from your daily list but keeps its history, so you can bring it back later.')}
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
  pauseButton: { paddingHorizontal: 10, paddingVertical: 7 },
  unitInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, fontSize: 15, width: 150 },
  noteInput: { borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15, minHeight: 72, textAlignVertical: 'top' },
  noteHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  noteDay: { fontSize: 15, fontWeight: '600', flex: 1, textAlign: 'center' },
  noteNav: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  noteCount: { fontSize: 12, textAlign: 'right' },
  pastNote: { paddingHorizontal: 14, paddingVertical: 11, gap: 2, borderTopWidth: StyleSheet.hairlineWidth },
  pastDate: { fontSize: 12, fontWeight: '700' },
  pastText: { fontSize: 14, lineHeight: 19 },
});

function UnitField({ initial, onSave, theme }: { initial: string; onSave: (unit: string) => void; theme: Theme }) {
  const [unit, setUnit] = useState(initial);
  const save = () => {
    if (unit.trim() !== initial) onSave(unit.trim());
  };
  return (
    <TextInput
      value={unit}
      onChangeText={setUnit}
      onBlur={save}
      onSubmitEditing={save}
      placeholder={tr('times')}
      placeholderTextColor={theme.muted}
      maxLength={UNIT_MAX}
      returnKeyType="done"
      accessibilityLabel={tr('Unit')}
      style={[styles.unitInput, { color: theme.text, borderColor: theme.border }]}
    />
  );
}

const RECENT_NOTES = 5;

/** A note for one day (today unless another is picked), and the latest notes below it. */
function NotesSection({
  habit,
  day,
  today,
  onDay,
  onSave,
  theme,
}: {
  habit: Habit;
  day: string;
  today: string;
  onDay: (day: string) => void;
  onSave: (day: string, text: string) => void;
  theme: Theme;
}) {
  const [showAll, setShowAll] = useState(false);
  const saved = habit.notes?.[day] ?? '';
  const past = Object.entries(habit.notes ?? {})
    .filter(([d]) => d !== day)
    .sort(([a], [b]) => b.localeCompare(a));
  const list = showAll ? past : past.slice(0, RECENT_NOTES);
  const label =
    day === today
      ? tr('Today')
      : day === addDays(today, -1)
        ? tr('Yesterday')
        : fromKey(day).toLocaleDateString(locale(), { weekday: 'short', month: 'short', day: 'numeric' });
  const earliest = startOf(habit);

  return (
    <Section title={tr('Notes')} theme={theme} footer={tr('A line about how it went, like “ran 5 km” or “felt tired”. Days with a note have a dot on the calendar.')}>
      <View style={styles.padded}>
        <View style={styles.noteHead}>
          <Pressable
            onPress={() => onDay(addDays(day, -1))}
            disabled={day <= earliest}
            accessibilityRole="button"
            accessibilityLabel={tr('Previous day')}
            style={[styles.noteNav, { borderColor: theme.border, opacity: day <= earliest ? 0.35 : 1 }]}
          >
            <Icon name="chevron-left" size={16} color={theme.text} />
          </Pressable>
          <Text style={[styles.noteDay, { color: theme.text }]}>{label}</Text>
          <Pressable
            onPress={() => onDay(addDays(day, 1))}
            disabled={day >= today}
            accessibilityRole="button"
            accessibilityLabel={tr('Next day')}
            style={[styles.noteNav, { borderColor: theme.border, opacity: day >= today ? 0.35 : 1 }]}
          >
            <Icon name="chevron-right" size={16} color={theme.text} />
          </Pressable>
        </View>
        {/* Keyed by day and saved text, so it resets when either changes. */}
        <NoteField key={`${day}|${saved}`} initial={saved} label={label} onSave={(text) => onSave(day, text)} theme={theme} />
      </View>
      {list.map(([d, text]) => (
        <Pressable
          key={d}
          onPress={() => onDay(d)}
          accessibilityRole="button"
          accessibilityLabel={tr('Note on {date}: {text}', { date: shortDate(d, true), text })}
          style={[styles.pastNote, { borderTopColor: theme.border }]}
        >
          <Text style={[styles.pastDate, { color: theme.muted }]}>{shortDate(d, d.slice(0, 4) !== today.slice(0, 4))}</Text>
          <Text style={[styles.pastText, { color: theme.text }]} numberOfLines={3}>
            {text}
          </Text>
        </Pressable>
      ))}
      {past.length > RECENT_NOTES && (
        <View style={[styles.historyNav, { borderTopColor: theme.border }]}>
          <Button label={showAll ? tr('Show fewer') : tn(past.length + (saved ? 1 : 0), 'Show all {n} notes', 'Show all {n} notes')} theme={theme} onPress={() => setShowAll((v) => !v)} />
        </View>
      )}
    </Section>
  );
}

function NoteField({ initial, label, onSave, theme }: { initial: string; label: string; onSave: (text: string) => void; theme: Theme }) {
  const [text, setText] = useState(initial);
  const dirty = text.trim() !== initial;
  const save = () => {
    if (dirty) onSave(text);
  };
  return (
    <>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={save}
        multiline
        maxLength={NOTE_MAX}
        placeholder={tr('How did it go?')}
        placeholderTextColor={theme.muted}
        accessibilityLabel={tr('Note for {day}', { day: label })}
        style={[styles.noteInput, { color: theme.text, borderColor: theme.border }]}
      />
      <View style={styles.noteHead}>
        <Text style={[styles.noteCount, { color: theme.muted }]}>
          {text.length > NOTE_MAX - 40 ? tr('{n} left', { n: NOTE_MAX - text.length }) : ''}
        </Text>
        {dirty && <Button label={tr('Save note')} theme={theme} tone="primary" onPress={save} />}
      </View>
    </>
  );
}


/** The calendar, paged back WEEKS at a time through older history. */
function History({
  habit,
  today,
  page,
  onPage,
  onCycle,
  onLongPress,
  selected,
  theme,
}: {
  habit: Habit;
  today: string;
  page: number;
  onPage: (page: number) => void;
  onCycle: (day: string) => void;
  onLongPress: (day: string) => void;
  selected?: string;
  theme: Theme;
}) {
  const end = addDays(today, -7 * WEEKS * page);
  const grid = weekGrid(WEEKS, end);
  const first = grid[0][0];
  const last = grid[WEEKS - 1][6] > today ? today : grid[WEEKS - 1][6];
  // Older pages are only worth showing while there's history before this one.
  const canGoBack = first > startOf(habit);
  const withYear = first.slice(0, 4) !== today.slice(0, 4);
  const title = page === 0 ? tn(WEEKS, 'Last {n} week', 'Last {n} weeks') : `${shortDate(first, withYear)} – ${shortDate(last, withYear)}`;

  return (
    <Section
      title={title}
      theme={theme}
      footer={`${habit.kind === 'quit' ? tr('Tap a square to log or clear a slip.') : tr('Tap a square to cycle it: done → skipped → empty.')} ${tr('Press and hold one to write a note for that day.')}`}
    >
      {/* Keyed by page so each page of history fades in. */}
      <Animated.View key={page} entering={enter}>
        <Heatmap weeks={WEEKS} end={end} habit={habit} today={today} theme={theme} onCycle={onCycle} onLongPress={onLongPress} selected={selected} />
      </Animated.View>
      {(page > 0 || canGoBack) && (
        <View style={[styles.historyNav, { borderTopColor: theme.border }]}>
          <Button label={tr('Earlier')} icon="chevron-left" theme={theme} disabled={!canGoBack} onPress={() => onPage(page + 1)} />
          {page > 1 && <Button label={tr('Today')} theme={theme} onPress={() => onPage(0)} />}
          <Button label={tr('Later')} icon="chevron-right" theme={theme} disabled={page === 0} onPress={() => onPage(page - 1)} style={styles.later} />
        </View>
      )}
    </Section>
  );
}

/** An optional notification for this habit, on days it's still to do. */
function ReminderSection({
  habitId,
  reminder,
  defaultTime,
  restDays,
  theme,
}: {
  habitId: string;
  reminder?: { hour: number; minute: number };
  /** Where a newly turned-on reminder starts, matching the habit's time of day. */
  defaultTime: { hour: number; minute: number };
  restDays: boolean;
  theme: Theme;
}) {
  const { edit } = useStore();
  const [blocked, setBlocked] = useState(false);
  const slot = reminder ? reminder.hour * 4 + Math.round(reminder.minute / 15) : 0;

  let footer = restDays
    ? tr("Only on days it's still to do, never on rest days. Nothing once you've ticked it off or skipped it.")
    : tr("Only on days it's still to do. Nothing once you've ticked it off or skipped it.");
  if (reminderMode === 'while-open') footer += ` ${tr('This browser only shows reminders while Streaks is open.')}`;
  if (!remindersSupported) footer = tr("This browser can't show notifications.");
  if (blocked) footer = tr('Notifications are blocked for Streaks. Allow them in your settings, then try again.');

  return (
    <Section title={tr('Reminder')} theme={theme} footer={footer}>
      <Row label={tr('Remind me')} theme={theme} last={!reminder}>
        <Toggle
          value={!!reminder}
          disabled={!remindersSupported}
          onChange={async (on) => {
            if (on && !(await ensurePermission())) return setBlocked(true);
            setBlocked(false);
            tap();
            edit(habitId, { reminder: on ? defaultTime : undefined });
          }}
          theme={theme}
          label={tr('Habit reminder')}
        />
      </Row>
      {reminder && (
        <Row label={tr('Time')} theme={theme} last>
          <Stepper
            value={slot}
            min={0}
            max={95}
            onChange={(s) => edit(habitId, { reminder: { hour: Math.floor(s / 4), minute: (s % 4) * 15 } })}
            theme={theme}
            format={(s) => formatTime(Math.floor(s / 4), (s % 4) * 15)}
            label={tr('reminder time')}
          />
        </Row>
      )}
    </Section>
  );
}
