import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { nativeDriver } from '../animation';
import { labelOf } from '../habitOps';
import { t, tn } from '../i18n';
import { enter, exit, popIn } from '../motion';
import { success } from '../haptics';
import { milestoneToCelebrate, milestonesFor, streakOf, unitOf } from '../schedule';
import { COLORS, useStore, type Habit } from '../store';
import { withAlpha, useTheme } from '../theme';
import { useToday } from '../useToday';
import { Icon } from './Icon';

const PIECES = 28;

/** A repeatable value in [0, 1) for piece i, property k. */
function rand(i: number, k: number): number {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function Confetti() {
  const { width, height } = useWindowDimensions();
  // Deterministic pseudo-random spread: pure during render and stable across re-renders.
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => ({
        x: rand(i, 1) * width,
        drift: (rand(i, 2) - 0.5) * 120,
        size: 6 + rand(i, 3) * 6,
        color: COLORS[i % COLORS.length],
        delay: rand(i, 4) * 250,
        duration: 1400 + rand(i, 5) * 900,
        spin: (rand(i, 6) > 0.5 ? 1 : -1) * (180 + rand(i, 7) * 360),
      })),
    [width],
  );
  const [progress] = useState(() => pieces.map(() => new Animated.Value(0)));

  useEffect(() => {
    Animated.parallel(
      progress.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          duration: pieces[i].duration,
          delay: pieces[i].delay,
          easing: Easing.out(Easing.quad),
          useNativeDriver: nativeDriver,
        }),
      ),
    ).start();
  }, [progress, pieces]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: p.x,
            top: -20,
            width: p.size,
            height: p.size * 0.6,
            borderRadius: 2,
            backgroundColor: p.color,
            opacity: progress[i].interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: progress[i].interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.85] }) },
              { translateX: progress[i].interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: progress[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

/** Watches streaks and celebrates each milestone (7, 30, 100, 365 days; 4, 12, 26, 52 weeks) once. */
export function Celebration() {
  const theme = useTheme();
  const today = useToday();
  const { active, settings, markCelebrated } = useStore();
  const [shown, setShown] = useState<{ habit: Habit; milestone: number } | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion, () => {});
  }, []);

  useEffect(() => {
    if (shown) return;
    for (const h of active) {
      // Habits from before milestones existed: record what they've already
      // reached without a burst of celebrations on first launch.
      if (h.celebrated === undefined) {
        const { best } = streakOf(h, today);
        markCelebrated(h.id, milestonesFor(unitOf(h)).filter((m) => m <= best));
        continue;
      }
      const milestone = milestoneToCelebrate(h, today);
      // Celebrations turned off: record the milestone quietly, so turning them
      // back on doesn't replay old ones.
      if (milestone && !settings.celebrations) {
        markCelebrated(h.id, milestonesFor(unitOf(h)).filter((m) => m <= milestone));
        continue;
      }
      if (milestone) {
        // Deferred so the state update happens outside the effect body.
        const timer = setTimeout(() => {
          setShown({ habit: h, milestone });
          success();
        }, 350);
        return () => clearTimeout(timer);
      }
    }
  }, [active, today, shown, markCelebrated, settings.celebrations]);

  if (!shown) return null;
  const { habit, milestone } = shown;
  const unit = unitOf(habit);
  const [before, after] = (
    unit === 'week'
      ? tn(milestone, "You've kept {name} going for {n} week in a row. Keep it up!", "You've kept {name} going for {n} weeks in a row. Keep it up!")
      : tn(milestone, "You've kept {name} going for {n} day in a row. Keep it up!", "You've kept {name} going for {n} days in a row. Keep it up!")
  ).split('{name}');
  const dismiss = () => {
    const { current } = streakOf(habit, today);
    markCelebrated(habit.id, milestonesFor(unit).filter((m) => m <= Math.max(current, milestone)));
    setShown(null);
  };

  return (
    <Reanimated.View entering={enter} exiting={exit} style={[StyleSheet.absoluteFill, styles.backdrop]} accessibilityViewIsModal>
      {!reduceMotion && <Confetti />}
      <Reanimated.View entering={popIn} style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={[styles.medal, { backgroundColor: withAlpha(habit.color, 0.15) }]}>
          <Icon name="flame" size={44} color={habit.color} filled />
        </View>
        <Text style={[styles.kicker, { color: habit.color }]}>{t('Milestone unlocked')}</Text>
        <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          {unit === 'week' ? tn(milestone, '{n}-week streak!', '{n}-week streak!') : tn(milestone, '{n}-day streak!', '{n}-day streak!')}
        </Text>
        <Text style={[styles.body, { color: theme.muted }]}>
          {before}
          <Text style={{ color: theme.text, fontWeight: '700' }}>{labelOf(habit)}</Text>
          {after}
        </Text>
        <Pressable
          onPress={dismiss}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, { backgroundColor: habit.color, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.buttonText}>{t('Keep going')}</Text>
        </Pressable>
      </Reanimated.View>
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, borderRadius: 24, padding: 28, alignItems: 'center', gap: 10 },
  medal: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  kicker: { fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: { marginTop: 10, alignSelf: 'stretch', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
