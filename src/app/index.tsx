import { Link, router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddHabit, colorAfter, TemplateChips } from '../components/AddHabit';
import { useTabTitle } from '../components/HomeButton';
import { HabitCard } from '../components/HabitCard';
import { Icon, type IconName } from '../components/Icon';
import type { PressState } from '../components/ui';
import { fromKey, lastDays, shortDate } from '../dates';
import { success, tap } from '../haptics';
import { pausedOn } from '../habitOps';
import { arrangeHome, groupByTime, type Group } from '../homeList';
import { locale, t, tn } from '../i18n';
import { formatTime } from '../reminderPlan';
import { ensurePermission, needsHomeScreen, remindersSupported } from '../reminders';
import { enter, exit, layout, popIn } from '../motion';
import { todayOf } from '../schedule';
import { COLORS, useStore, type Habit, type NewHabit } from '../store';
import { useLayout, useTheme, withAlpha, type Theme } from '../theme';
import { useToday } from '../useToday';

function greeting(hour: number) {
  if (hour < 5) return t('Still up?');
  if (hour < 12) return t('Good morning');
  if (hour < 18) return t('Good afternoon');
  return t('Good evening');
}

function Progress({ done, total, celebrate, theme }: { done: number; total: number; celebrate: boolean; theme: Theme }) {
  const [value] = useState(() => new Animated.Value(total ? done / total : 0));
  useEffect(() => {
    Animated.spring(value, { toValue: total ? done / total : 0, useNativeDriver: false, speed: 14, bounciness: 4 }).start();
  }, [done, total, value]);

  const allDone = total > 0 && done === total;
  // A short moment when the last habit of the day is ticked off here (not
  // when Streaks opens with everything already done).
  const [wasDone, setWasDone] = useState(allDone);
  const [cheer, setCheer] = useState(false);
  if (wasDone !== allDone) {
    setWasDone(allDone);
    setCheer(allDone && celebrate);
  }
  useEffect(() => {
    if (!cheer) return;
    success();
    const timer = setTimeout(() => setCheer(false), 3200);
    return () => clearTimeout(timer);
  }, [cheer]);

  return (
    <View style={styles.progress}>
      <View style={styles.progressLabels}>
        {cheer ? (
          <Reanimated.Text key="cheer" entering={popIn} exiting={exit} style={[styles.progressText, { color: theme.accent }]} accessibilityLiveRegion="polite">
            {t("That's everything for today!")}
          </Reanimated.Text>
        ) : (
          <Reanimated.Text key="count" entering={enter} style={[styles.progressText, { color: theme.text }]}>
            {total === 0 ? t('Nothing due today') : allDone ? t('All done today') : t('{done} of {total} done today', { done, total })}
          </Reanimated.Text>
        )}
        {allDone && (
          <Reanimated.View key={cheer ? 'big' : 'small'} entering={cheer ? popIn : undefined}>
            <Icon name="flame" size={cheer ? 20 : 16} color={theme.accent} filled />
          </Reanimated.View>
        )}
      </View>
      <View style={[styles.progressTrack, { backgroundColor: theme.empty }]}>
        <Animated.View
          style={[
            styles.progressFill,
            {
              backgroundColor: theme.accent,
              width: value.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            },
          ]}
        />
      </View>
    </View>
  );
}

const points = (): { icon: IconName; text: string }[] => [
  { icon: 'check', text: t('Tick a habit off each day you do it, or count up to a daily goal.') },
  { icon: 'flame', text: t('Streaks grow day by day. Skip or pause a day without breaking them.') },
  { icon: 'lock', text: t('No account needed: everything stays on this device.') },
];

/** First run: what Streaks does, and ready-made habits to add with one tap. */
function Welcome({ theme, onPick }: { theme: Theme; onPick: (habit: NewHabit) => void }) {
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: withAlpha(COLORS[0], 0.12) }]}>
        <Icon name="flame" size={34} color={theme.accent} filled />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.text }]} accessibilityRole="header">
        {t('Welcome to Streaks')}
      </Text>
      <View style={styles.points}>
        {points().map((p) => (
          <View key={p.icon} style={styles.point}>
            <View style={[styles.pointIcon, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Icon name={p.icon} size={16} color={theme.accent} filled={p.icon === 'flame'} />
            </View>
            <Text style={[styles.pointText, { color: theme.text }]}>{p.text}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.ideasTitle, { color: theme.muted }]}>{t('Start with an idea, or create your own below').toUpperCase()}</Text>
      <TemplateChips theme={theme} onPick={onPick} />
    </View>
  );
}

type SlotProps = Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle> };

/**
 * A Pressable for use inside `<Link asChild>`. Link hands its own props
 * (href, onPress, style) to the child and can't merge a style function, so
 * the pressed and hover styles are applied here instead.
 */
function LinkPressable({ style, pressedStyle, children, ...rest }: SlotProps & { pressedStyle: (s: PressState) => StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <Pressable {...rest} style={(state: PressState) => [style, pressedStyle(state)]}>
      {children}
    </Pressable>
  );
}

function HeaderButton({ href, icon, label, theme }: { href: '/settings' | '/insights'; icon: IconName; label: string; theme: Theme }) {
  return (
    <Link href={href} asChild>
      <LinkPressable
        accessibilityRole="link"
        accessibilityLabel={label}
        hitSlop={4}
        pressedStyle={({ pressed, hovered }) => [
          styles.iconButton,
          { backgroundColor: theme.card, borderColor: hovered ? theme.muted : theme.border, opacity: pressed ? 0.7 : 1 },
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <Icon name={icon} size={19} color={theme.text} />
      </LinkPressable>
    </Link>
  );
}

function FooterLink({ href, icon, label, theme }: { href: '/reorder' | '/archived'; icon: IconName; label: string; theme: Theme }) {
  return (
    <Link href={href} asChild>
      <LinkPressable accessibilityRole="link" pressedStyle={({ pressed, hovered }) => [styles.footerLink, { opacity: pressed || hovered ? 0.7 : 1 }]}>
        <Icon name={icon} size={16} color={theme.muted} />
        <Text style={[styles.footerText, { color: theme.muted }]}>{label}</Text>
      </LinkPressable>
    </Link>
  );
}

/** Once you have habits but no reminders: a one-time offer to turn on the daily summary. */
function ReminderTip({ theme }: { theme: Theme }) {
  const { settings, setSettings } = useStore();
  const [blocked, setBlocked] = useState(false);
  const turnOn = async () => {
    tap();
    // iPhone Safari needs Streaks on the Home Screen first; Settings shows how.
    if (needsHomeScreen) {
      setSettings({ reminderTipDone: true });
      router.push('/settings');
      return;
    }
    if (!(await ensurePermission())) {
      setBlocked(true);
      return;
    }
    setSettings({ reminder: { ...settings.reminder, enabled: true }, reminderTipDone: true });
  };
  return (
    <View style={[styles.tipCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={[styles.tipIcon, { backgroundColor: withAlpha(theme.accent, 0.12) }]}>
        <Icon name="bell" size={18} color={theme.accent} />
      </View>
      <View style={styles.tipBody}>
        <Text style={[styles.tipTitle, { color: theme.text }]}>{t('Want a nudge?')}</Text>
        <Text style={[styles.tipText, { color: theme.muted }]}>
          {blocked
            ? t('Notifications are blocked for Streaks. Allow them in your device or browser settings.')
            : t('Get a reminder at {time} with whatever is left. It stays quiet on days you finish.', {
                time: formatTime(settings.reminder.hour, settings.reminder.minute),
              })}
        </Text>
        <View style={styles.tipButtons}>
          <Pressable onPress={turnOn} accessibilityRole="button" style={({ pressed }) => [styles.tipPrimary, { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 }]}>
            <Text style={styles.tipPrimaryText}>{t('Turn on')}</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              tap();
              setSettings({ reminderTipDone: true });
            }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tipSecondary, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.tipSecondaryText, { color: theme.muted }]}>{t('Not now')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function Home() {
  const theme = useTheme();
  const { wide, maxWidth } = useLayout();
  const today = useToday();
  const days = useMemo(() => lastDays(7, today), [today]);
  const { active, archived, settings, add, increment, decrement, toggle, toggleSkip, toggleSlip, endVacation } = useStore();
  const [adding, setAdding] = useState(false);
  const [revealed, setRevealed] = useState(false);
  useTabTitle();

  const states = active.map((h) => todayOf(h, today));
  const due = states.filter((s) => s.due).length;
  const doneToday = states.filter((s) => s.due && s.done).length;
  const dateLabel = fromKey(today).toLocaleDateString(locale(), { weekday: 'long', month: 'short', day: 'numeric' });

  const { shown, hidden } = arrangeHome(active, today, settings);
  const showReminderTip =
    remindersSupported && !settings.reminderTipDone && !settings.reminder.enabled && !active.some((h) => h.reminder);
  const list = revealed ? [...shown, ...hidden] : shown;
  const groups: Group[] = settings.groupByTime ? groupByTime(list) : [{ key: 'anytime', habits: list }];

  // Vacation: every habit that can be paused is paused today.
  const pausable = active.filter((h) => h.kind !== 'quit');
  const onVacation = pausable.length > 0 && pausable.every((h) => pausedOn(h, today));
  const vacationEnd = onVacation ? pausable.map((h) => h.pause!.to).sort().at(-1)! : '';

  const card = (habit: Habit) => (
    // Cards fade in and out as they're added or hidden, and slide when the order changes.
    <Reanimated.View key={habit.id} entering={enter} exiting={exit} layout={layout} style={wide ? styles.gridItem : undefined}>
      <HabitCard
        habit={habit}
        days={days}
        today={today}
        theme={theme}
        showWeek={settings.weekStrip}
        onCheck={() => (habit.kind === 'quit' ? toggleSlip(habit.id, today) : increment(habit.id, today))}
        onAddMore={(by) => increment(habit.id, today, by)}
        onDecrement={() => decrement(habit.id, today)}
        onToggleSkip={() => toggleSkip(habit.id, today)}
        onDayPress={(day) => toggle(habit.id, day)}
      />
    </Reanimated.View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.content, { maxWidth }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={[styles.date, { color: theme.muted }]} numberOfLines={1}>
              {greeting(new Date().getHours())} · {dateLabel}
            </Text>
            <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
              Streaks
            </Text>
          </View>
          {active.length > 0 && <HeaderButton href="/insights" icon="chart" label={t('Insights')} theme={theme} />}
          <HeaderButton href="/settings" icon="settings" label={t('Settings')} theme={theme} />
        </View>

        {onVacation && (
          <Reanimated.View
            entering={enter}
            exiting={exit}
            layout={layout}
            style={[styles.allClear, { backgroundColor: theme.card, borderColor: theme.border }]}
          >
            <Icon name="pause" size={20} color={theme.accent} strokeWidth={2.6} />
            <Text style={[styles.allClearText, { color: theme.text }]}>{t('On a break until {date}. Your streaks are safe.', { date: shortDate(vacationEnd) })}</Text>
            <Pressable
              onPress={() => {
                tap();
                endVacation(today);
              }}
              accessibilityRole="button"
              hitSlop={6}
            >
              <Text style={[styles.footerText, { color: theme.accent }]}>{t('End break')}</Text>
            </Pressable>
          </Reanimated.View>
        )}

        {active.length > 0 && !onVacation && showReminderTip && (
          <Reanimated.View entering={enter} exiting={exit} layout={layout}>
            <ReminderTip theme={theme} />
          </Reanimated.View>
        )}

        {active.length > 0 && !onVacation && (
          <Reanimated.View entering={enter} exiting={exit} layout={layout}>
            <Progress done={doneToday} total={due} celebrate={settings.celebrations} theme={theme} />
          </Reanimated.View>
        )}

        {active.length === 0 ? (
          <Reanimated.View entering={enter} exiting={exit}>
            <Welcome theme={theme} onPick={add} />
          </Reanimated.View>
        ) : (
          <>
            {list.length === 0 && !onVacation && (
              <Reanimated.View
                entering={enter}
                exiting={exit}
                layout={layout}
                style={[styles.allClear, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Icon name="flame" size={22} color={theme.accent} filled />
                <Text style={[styles.allClearText, { color: theme.text }]}>
                  {due > 0 && doneToday === due ? t('All done for today. Nice work!') : t('Nothing left to do today.')}
                </Text>
              </Reanimated.View>
            )}
            {groups.map((g) => (
              <Reanimated.View key={g.key} entering={enter} exiting={exit} layout={layout} style={styles.group}>
                {settings.groupByTime && (
                  <Text style={[styles.groupTitle, { color: theme.muted }]} accessibilityRole="header">
                    {groupTitle(g.key).toUpperCase()}
                  </Text>
                )}
                <Reanimated.View layout={layout} style={[styles.list, wide && styles.grid]}>
                  {g.habits.map(card)}
                </Reanimated.View>
              </Reanimated.View>
            ))}
            {hidden.length > 0 && (
              <Reanimated.View entering={enter} exiting={exit} layout={layout}>
              <Pressable
                onPress={() => {
                  tap();
                  setRevealed((v) => !v);
                }}
                accessibilityRole="button"
                hitSlop={6}
                style={styles.reveal}
              >
                <Icon name={revealed ? 'arrow-up' : 'arrow-down'} size={15} color={theme.muted} />
                <Text style={[styles.footerText, { color: theme.muted }]}>
                  {hiddenLabel(revealed, hidden.length, settings.finished === 'hide', settings.showNotDue)}
                </Text>
              </Pressable>
              </Reanimated.View>
            )}
          </>
        )}

        <Reanimated.View layout={layout}>
          <AddHabit
            theme={theme}
            nextColor={colorAfter(active.at(-1)?.color)}
            onAdd={add}
            open={adding}
            onOpenChange={setAdding}
          />
        </Reanimated.View>

        {(active.length > 1 || archived.length > 0) && (
          <Reanimated.View entering={enter} exiting={exit} layout={layout} style={styles.footer}>
            {active.length > 1 && <FooterLink href="/reorder" icon="grip" label={t('Reorder')} theme={theme} />}
            {archived.length > 0 && (
              <FooterLink href="/archived" icon="archive" label={t('Archived ({n})', { n: archived.length })} theme={theme} />
            )}
          </Reanimated.View>
        )}

        {active.length > 0 && (
          <Reanimated.Text entering={enter} exiting={exit} layout={layout} style={[styles.tip, { color: theme.muted }]}>
            {t('Tip: press and hold a circle to skip a day you can’t do')}
          </Reanimated.Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function groupTitle(key: Group['key']): string {
  if (key === 'morning') return t('Morning');
  if (key === 'afternoon') return t('Afternoon');
  if (key === 'evening') return t('Evening');
  return t('Any time');
}

/** "Show 2 finished", "Hide 3 not due today", or "… hidden" when both settings hide habits. */
function hiddenLabel(revealed: boolean, n: number, hidingFinished: boolean, showNotDue: boolean): string {
  if (hidingFinished && !showNotDue) return revealed ? tn(n, 'Hide {n} hidden', 'Hide {n} hidden') : tn(n, 'Show {n} hidden', 'Show {n} hidden');
  if (hidingFinished) return revealed ? tn(n, 'Hide {n} finished', 'Hide {n} finished') : tn(n, 'Show {n} finished', 'Show {n} finished');
  return revealed ? tn(n, 'Hide {n} not due today', 'Hide {n} not due today') : tn(n, 'Show {n} not due today', 'Show {n} not due today');
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, paddingBottom: 48, gap: 16, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  headerText: { flex: 1, gap: 2 },
  date: { fontSize: 14, fontWeight: '500' },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8 },
  iconButton: { width: 44, height: 44, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  progress: { gap: 8 },
  progressLabels: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  progressText: { fontSize: 15, fontWeight: '600' },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  list: { gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  gridItem: { flexBasis: '48%', flexGrow: 1 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 28, paddingHorizontal: 8 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 22, fontWeight: '700' },
  emptyText: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 380 },
  points: { gap: 12, alignSelf: 'stretch', maxWidth: 420, width: '100%', marginVertical: 8 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pointIcon: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontSize: 15, lineHeight: 21 },
  ideasTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 10, textAlign: 'center' },
  group: { gap: 10 },
  groupTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 4 },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  footerLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 8 },
  footerText: { fontSize: 14, fontWeight: '600' },
  tip: { fontSize: 12, textAlign: 'center' },
  reveal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 },
  tipCard: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 18, padding: 16 },
  tipIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tipBody: { flex: 1, gap: 4 },
  tipTitle: { fontSize: 16, fontWeight: '700' },
  tipText: { fontSize: 14, lineHeight: 19 },
  tipButtons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  tipPrimary: { borderRadius: 10, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  tipPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  tipSecondary: { paddingHorizontal: 12, minHeight: 40, justifyContent: 'center' },
  tipSecondaryText: { fontSize: 15, fontWeight: '600' },
  allClear: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, padding: 16 },
  allClearText: { fontSize: 15, fontWeight: '600', flex: 1 },
});
