import { Link } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AddHabit, colorAfter } from '../components/AddHabit';
import { useTabTitle } from '../components/HomeButton';
import { HabitCard } from '../components/HabitCard';
import { Icon, type IconName } from '../components/Icon';
import type { PressState } from '../components/ui';
import { fromKey, lastDays } from '../dates';
import { tap } from '../haptics';
import { arrangeHome } from '../homeList';
import { enter, exit, layout } from '../motion';
import { todayOf } from '../schedule';
import { COLORS, useStore, type NewHabit } from '../store';
import { useLayout, useTheme, withAlpha, type Theme } from '../theme';
import { useToday } from '../useToday';

const STARTERS = ['Drink water', 'Read 10 pages', 'Walk 20 min', 'Meditate', 'Stretch', 'Journal'];

function greeting(hour: number) {
  if (hour < 5) return 'Still up?';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function Progress({ done, total, theme }: { done: number; total: number; theme: Theme }) {
  const [value] = useState(() => new Animated.Value(total ? done / total : 0));
  useEffect(() => {
    Animated.spring(value, { toValue: total ? done / total : 0, useNativeDriver: false, speed: 14, bounciness: 4 }).start();
  }, [done, total, value]);

  const allDone = total > 0 && done === total;
  return (
    <View style={styles.progress}>
      <View style={styles.progressLabels}>
        <Text style={[styles.progressText, { color: theme.text }]}>
          {total === 0 ? 'Nothing due today' : allDone ? 'All done today' : `${done} of ${total} done today`}
        </Text>
        {allDone && <Icon name="flame" size={16} color={theme.accent} filled />}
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

function EmptyState({ theme, onPick }: { theme: Theme; onPick: (habit: NewHabit) => void }) {
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: withAlpha(COLORS[0], 0.12) }]}>
        <Icon name="flame" size={34} color={theme.accent} filled />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>Start your first streak</Text>
      <Text style={[styles.emptyText, { color: theme.muted }]}>
        Pick a habit to track, or create your own. Tick it off each day you do it and watch the streak grow.
      </Text>
      <View style={styles.chips}>
        {STARTERS.map((name, i) => (
          <Pressable
            key={name}
            onPress={() => {
              tap();
              onPick({ name, color: COLORS[i % COLORS.length] });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Add ${name}`}
            style={({ pressed }) => [
              styles.chip,
              { borderColor: theme.border, backgroundColor: theme.card, opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <View style={[styles.chipDot, { backgroundColor: COLORS[i % COLORS.length] }]} />
            <Text style={[styles.chipText, { color: theme.text }]}>{name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function HeaderButton({ href, icon, label, theme }: { href: '/settings' | '/insights'; icon: IconName; label: string; theme: Theme }) {
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={label}
        hitSlop={8}
        style={({ pressed, hovered }: PressState) => [
          styles.iconButton,
          { backgroundColor: theme.card, borderColor: hovered ? theme.muted : theme.border, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Icon name={icon} size={19} color={theme.text} />
      </Pressable>
    </Link>
  );
}

function FooterLink({ href, icon, label, theme }: { href: '/reorder' | '/archived'; icon: IconName; label: string; theme: Theme }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" hitSlop={6} style={({ hovered }: PressState) => [styles.footerLink, { opacity: hovered ? 0.7 : 1 }]}>
        <Icon name={icon} size={16} color={theme.muted} />
        <Text style={[styles.footerText, { color: theme.muted }]}>{label}</Text>
      </Pressable>
    </Link>
  );
}

export default function Home() {
  const theme = useTheme();
  const { wide, maxWidth } = useLayout();
  const today = useToday();
  const days = useMemo(() => lastDays(7, today), [today]);
  const { active, archived, settings, add, increment, decrement, toggle, toggleSkip } = useStore();
  const [adding, setAdding] = useState(false);
  const [revealed, setRevealed] = useState(false);
  useTabTitle();

  const states = active.map((h) => todayOf(h, today));
  const due = states.filter((s) => s.due).length;
  const doneToday = states.filter((s) => s.due && s.done).length;
  const dateLabel = fromKey(today).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  const { shown, hidden } = arrangeHome(active, today, settings);
  const list = revealed ? [...shown, ...hidden] : shown;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.content, { maxWidth }]} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={[styles.date, { color: theme.muted }]} numberOfLines={1}>
              {greeting(new Date().getHours())} · {dateLabel}
            </Text>
            <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
              Streaks
            </Text>
          </View>
          {active.length > 0 && <HeaderButton href="/insights" icon="chart" label="Insights" theme={theme} />}
          <HeaderButton href="/settings" icon="settings" label="Settings" theme={theme} />
        </View>

        {active.length > 0 && (
          <Reanimated.View entering={enter} exiting={exit} layout={layout}>
            <Progress done={doneToday} total={due} theme={theme} />
          </Reanimated.View>
        )}

        {active.length === 0 ? (
          <Reanimated.View entering={enter} exiting={exit}>
            <EmptyState theme={theme} onPick={add} />
          </Reanimated.View>
        ) : (
          <>
            {list.length === 0 && (
              <Reanimated.View
                entering={enter}
                exiting={exit}
                layout={layout}
                style={[styles.allClear, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Icon name="flame" size={22} color={theme.accent} filled />
                <Text style={[styles.allClearText, { color: theme.text }]}>
                  {due > 0 && doneToday === due ? 'All done for today. Nice work!' : 'Nothing left to do today.'}
                </Text>
              </Reanimated.View>
            )}
            <Reanimated.View layout={layout} style={[styles.list, wide && styles.grid]}>
              {list.map((habit) => (
                // Cards fade in and out as they're added or hidden, and slide when the order changes.
                <Reanimated.View key={habit.id} entering={enter} exiting={exit} layout={layout} style={wide ? styles.gridItem : undefined}>
                <HabitCard
                  habit={habit}
                  days={days}
                  today={today}
                  theme={theme}
                  showWeek={settings.weekStrip}
                  onCheck={() => increment(habit.id, today)}
                  onDecrement={() => decrement(habit.id, today)}
                  onToggleSkip={() => toggleSkip(habit.id, today)}
                  onDayPress={(day) => toggle(habit.id, day)}
                />
                </Reanimated.View>
              ))}
            </Reanimated.View>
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
                  {revealed ? 'Hide' : 'Show'} {hidden.length} {hiddenLabel(settings.finished === 'hide', settings.showNotDue)}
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
            {active.length > 1 && <FooterLink href="/reorder" icon="grip" label="Reorder" theme={theme} />}
            {archived.length > 0 && (
              <FooterLink href="/archived" icon="archive" label={`Archived (${archived.length})`} theme={theme} />
            )}
          </Reanimated.View>
        )}

        {active.length > 0 && (
          <Reanimated.Text entering={enter} exiting={exit} layout={layout} style={[styles.tip, { color: theme.muted }]}>
            Tip: press and hold a circle to skip a day you can’t do
          </Reanimated.Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** "finished", "not due today", or "hidden" when both settings hide habits. */
function hiddenLabel(hidingFinished: boolean, showNotDue: boolean): string {
  if (hidingFinished && !showNotDue) return 'hidden';
  return hidingFinished ? 'finished' : 'not due today';
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, paddingBottom: 48, gap: 16, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  headerText: { flex: 1, gap: 2 },
  date: { fontSize: 14, fontWeight: '500' },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8 },
  iconButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9 },
  chipDot: { width: 10, height: 10, borderRadius: 5 },
  chipText: { fontSize: 14, fontWeight: '600' },
  footer: { flexDirection: 'row', justifyContent: 'center', gap: 24 },
  footerLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  footerText: { fontSize: 14, fontWeight: '600' },
  tip: { fontSize: 12, textAlign: 'center' },
  reveal: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 },
  allClear: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 18, padding: 16 },
  allClearText: { fontSize: 15, fontWeight: '600', flex: 1 },
});
