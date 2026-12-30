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
import { formatGoal, stepTimer, TIME_CHOICES, type TimeChoice } from '../../components/AddHabit';
import { GOAL_MAX, labelOf, NOTE_MAX, pausedOn, stepGoal, TIMER_MAX, UNIT_MAX } from '../../habitOps';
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

const PAUSES = [
  { days: 3, label: '3 days' },
  { days: 7, label: '1 week' },
  { days: 14, label: '2 weeks' },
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
  const { habits, cycle, edit, increment, decrement, toggleSkip, toggleSlip, setArchived, remove, setNote, pause, resume } = useStore();
  const habit = habits.find((h) => h.id === id);
  /** How many blocks of WEEKS the calendar has been paged back. */
  const [page, setPage] = useState(0);
  /** The day whose note is open. */
  const [noteDay, setNoteDay] = useState<string | null>(null);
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
  const quit = isQuit(habit);
  const paused = pausedOn(habit, today);
  const quick = t.goal >= 50 ? 10 : 5;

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
        <Stat icon="flame" value={String(current)} label={quit ? 'Days clean' : `Current streak (${unit}s)`} color={habit.color} theme={theme} />
        <Stat icon="award" value={String(best)} label={quit ? 'Longest run (days)' : `Best streak (${unit}s)`} color={habit.color} theme={theme} />
        {quit ? (
          <Stat value={String(habit.slips?.length ?? 0)} label="Slips" color={habit.color} theme={theme} />
        ) : (
          <Stat value={String(habit.done.length)} label="Total check-ins" color={habit.color} theme={theme} />
        )}
        <Stat value={`${Math.round(rate.rate * 100)}%`} label={rate.label} color={habit.color} theme={theme} />
      </Animated.View>

      {!habit.archived && quit && (
        <Section title="Today" theme={theme} footer="A slip resets the count of days clean. Your longest run is kept.">
          <Row label={t.slipped ? 'Slipped today' : 'Slipped today?'} theme={theme} last>
            <Button
              label={t.slipped ? 'Undo' : 'Log a slip'}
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
          title="Today"
          theme={theme}
          footer={
            paused
              ? `Paused until ${shortDate(habit.pause!.to)}. Paused days are skipped, so your streak is safe.`
              : t.skipped
                ? 'Skipped days pause your streak without breaking it.'
                : t.rest
                  ? 'Today is a rest day for this habit.'
                  : undefined
          }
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
                format={(n) => `${n} / ${t.goal}${habit.unit ? ` ${habit.unit}` : ''}`}
                label="today's count"
              />
            </Row>
          )}
          {t.goal >= 10 && !t.done && (
            <Row label="Add more at once" theme={theme}>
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

      {!quit && (
      <Section title="Schedule" theme={theme}>
        <View style={styles.padded}>
          <ScheduleEditor value={scheduleOf(habit)} onChange={(schedule) => edit(habit.id, { schedule })} color={habit.color} theme={theme} />
        </View>
      </Section>

      )}

      {!quit && (
      <Section
        title="Daily goal"
        theme={theme}
        footer={
          t.goal > 1
            ? `Tap the circle on the home screen to count up; the day is done at ${t.goal}${habit.unit ? ` ${habit.unit}` : ''}. Changing the goal keeps past days as they are.`
            : 'Set an amount to reach each day, like 8 glasses of water or 20 pages.'
        }
      >
        <Row label="Each day" theme={theme} last={t.goal === 1}>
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
            label="daily goal"
          />
        </Row>
        {t.goal > 1 && (
          <Row label="Counted in" theme={theme} last>
            <UnitField key={habit.unit ?? ''} initial={habit.unit ?? ''} onSave={(unit) => edit(habit.id, { unit })} theme={theme} />
          </Row>
        )}
      </Section>
      )}

      {!quit && (
        <Section
          title="Time of day"
          theme={theme}
          footer={
            habit.reminder
              ? 'Groups it on the home screen when grouping is on in Settings. Changing it moves the reminder to match.'
              : 'Groups it on the home screen when grouping is on in Settings.'
          }
        >
          <View style={styles.padded}>
            <Segmented
              options={TIME_CHOICES}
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
          title="Timer"
          theme={theme}
          footer={
            habit.unit && /^min/i.test(habit.unit)
              ? 'When the timer ends, its minutes are added to today.'
              : 'When the timer ends, today is ticked off.'
          }
        >
          <Row label="Length" theme={theme} last={!habit.timer}>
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
              format={(n) => (n === 0 ? 'Off' : `${n} min`)}
              label="timer length"
            />
          </Row>
          {!!habit.timer && !habit.archived && (
            <Row label="Ready when you are" theme={theme} last>
              <Button label="Start" icon="play" theme={theme} onPress={() => router.push({ pathname: '/timer/[id]', params: { id: habit.id } })} />
            </Row>
          )}
        </Section>
      )}

      {!quit && !habit.archived && (
        <Section
          title="Pause"
          theme={theme}
          footer={
            paused
              ? 'Resuming clears the rest of the pause, so today counts again.'
              : 'Away or ill? Paused days are skipped, so your streak is kept and reminders stay quiet.'
          }
        >
          {habit.pause && habit.pause.to >= today ? (
            <Row label={`Paused until ${shortDate(habit.pause.to)}`} theme={theme} last>
              <Button
                label="Resume"
                icon="play"
                theme={theme}
                onPress={() => {
                  tap();
                  resume(habit.id, today);
                }}
              />
            </Row>
          ) : (
            <Row label="Pause for" theme={theme} last>
              {PAUSES.map((p) => (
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
      placeholder="times"
      placeholderTextColor={theme.muted}
      maxLength={UNIT_MAX}
      returnKeyType="done"
      accessibilityLabel="Unit"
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
  const label = day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : fromKey(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const earliest = startOf(habit);

  return (
    <Section title="Notes" theme={theme} footer="A line about how it went, like “ran 5 km” or “felt tired”. Days with a note have a dot on the calendar.">
      <View style={styles.padded}>
        <View style={styles.noteHead}>
          <Pressable
            onPress={() => onDay(addDays(day, -1))}
            disabled={day <= earliest}
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            style={[styles.noteNav, { borderColor: theme.border, opacity: day <= earliest ? 0.35 : 1 }]}
          >
            <Icon name="chevron-left" size={16} color={theme.text} />
          </Pressable>
          <Text style={[styles.noteDay, { color: theme.text }]}>{label}</Text>
          <Pressable
            onPress={() => onDay(addDays(day, 1))}
            disabled={day >= today}
            accessibilityRole="button"
            accessibilityLabel="Next day"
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
          accessibilityLabel={`Note on ${shortDate(d, true)}: ${text}`}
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
          <Button label={showAll ? 'Show fewer' : `Show all ${past.length + (saved ? 1 : 0)} notes`} theme={theme} onPress={() => setShowAll((v) => !v)} />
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
        placeholder="How did it go?"
        placeholderTextColor={theme.muted}
        accessibilityLabel={`Note for ${label}`}
        style={[styles.noteInput, { color: theme.text, borderColor: theme.border }]}
      />
      <View style={styles.noteHead}>
        <Text style={[styles.noteCount, { color: theme.muted }]}>
          {text.length > NOTE_MAX - 40 ? `${NOTE_MAX - text.length} left` : ''}
        </Text>
        {dirty && <Button label="Save note" theme={theme} tone="primary" onPress={save} />}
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
  const title = page === 0 ? `Last ${WEEKS} weeks` : `${shortDate(first, withYear)} – ${shortDate(last, withYear)}`;

  return (
    <Section
      title={title}
      theme={theme}
      footer={`${habit.kind === 'quit' ? 'Tap a square to log or clear a slip.' : 'Tap a square to cycle it: done → skipped → empty.'} Press and hold one to write a note for that day.`}
    >
      {/* Keyed by page so each page of history fades in. */}
      <Animated.View key={page} entering={enter}>
        <Heatmap weeks={WEEKS} end={end} habit={habit} today={today} theme={theme} onCycle={onCycle} onLongPress={onLongPress} selected={selected} />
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
            edit(habitId, { reminder: on ? defaultTime : undefined });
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
