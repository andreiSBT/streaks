import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useScreenHeader } from '../../components/HomeButton';
import { Icon } from '../../components/Icon';
import { ProgressRing } from '../../components/ProgressRing';
import { Button } from '../../components/ui';
import { labelOf, timerCredit } from '../../habitOps';
import { success, tap } from '../../haptics';
import { t, tn } from '../../i18n';
import { enter, popIn } from '../../motion';
import { cancelTimerAlert, scheduleTimerAlert } from '../../notifications';
import { todayOf } from '../../schedule';
import { useStore } from '../../store';
import { useTheme, withAlpha } from '../../theme';
import { useToday } from '../../useToday';

const RING = 240;

type Phase =
  | { kind: 'ready' }
  | { kind: 'running'; endsAt: number }
  | { kind: 'paused'; left: number }
  | { kind: 'done'; credited: string };

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export default function TimerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const today = useToday();
  const { habits, increment } = useStore();
  const habit = habits.find((h) => h.id === id);
  const header = useScreenHeader(theme, habit ? labelOf(habit) : t('Timer'));
  const minutes = habit?.timer ?? 10;
  const length = minutes * 60_000;

  const [phase, setPhase] = useState<Phase>({ kind: 'ready' });
  const [now, setNow] = useState(() => Date.now());
  const alert = useRef<string | null>(null);

  /** Credits the habit once, when the countdown reaches zero. */
  const finish = useEffectEvent(() => {
    if (!habit) return;
    const by = timerCredit(habit, habit.timer ?? 10);
    const already = todayOf(habit, today).done;
    if (!already) increment(habit.id, today, by);
    alert.current = null; // It has fired by now.
    success();
    if (
      Platform.OS === 'web' &&
      typeof document !== 'undefined' &&
      document.hidden &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      new Notification(t("{name}: time's up", { name: labelOf(habit) }), { body: t('Nice work. It’s been added to today.'), icon: '/icon-192.png' });
    }
    setPhase({
      kind: 'done',
      credited: already
        ? t('Already done today.')
        : by > 1
          ? tn(by, 'Added {n} {unit} to today.', 'Added {n} {unit} to today.', { unit: habit.unit ?? '' })
          : t('Ticked off for today.'),
    });
  });

  // Tick while running, and catch up straight away when the app comes back to the front.
  const endsAt = phase.kind === 'running' ? phase.endsAt : null;
  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      if (time >= endsAt) finish();
    };
    const timer = setInterval(tick, 250);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [endsAt]);

  // Leaving the screen stops the timer, so its alert goes too.
  useEffect(
    () => () => {
      if (alert.current) cancelTimerAlert(alert.current).catch(() => {});
    },
    [],
  );

  const left =
    phase.kind === 'running' ? Math.max(0, phase.endsAt - now) : phase.kind === 'paused' ? phase.left : phase.kind === 'done' ? 0 : length;

  if (!habit) {
    return (
      <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
        <Stack.Screen options={header} />
        <Text style={[styles.sub, { color: theme.muted }]}>{t("This habit doesn't exist any more.")}</Text>
      </View>
    );
  }

  const clearAlert = () => {
    if (alert.current) cancelTimerAlert(alert.current).catch(() => {});
    alert.current = null;
  };

  const start = (ms: number) => {
    tap();
    const endsAt = Date.now() + ms;
    setNow(Date.now());
    setPhase({ kind: 'running', endsAt });
    clearAlert();
    scheduleTimerAlert(new Date(endsAt), t("{name}: time's up", { name: labelOf(habit) }), t('Open Streaks to log it.'), `/timer/${habit.id}`)
      .then((alertId) => {
        alert.current = alertId;
      })
      .catch(() => {});
  };

  const pause = () => {
    tap();
    clearAlert();
    setPhase({ kind: 'paused', left });
  };

  const reset = () => {
    tap();
    clearAlert();
    setPhase({ kind: 'ready' });
  };

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }]}>
      <Stack.Screen options={header} />
      <View style={styles.ringWrap} accessible accessibilityRole="timer" accessibilityLabel={t('{time} left', { time: clock(left) })}>
        <ProgressRing size={RING} stroke={12} progress={1 - left / length} color={habit.color} track={withAlpha(habit.color, 0.16)} />
        {phase.kind === 'done' ? (
          <Animated.View entering={popIn} style={[styles.doneBadge, { backgroundColor: habit.color }]}>
            <Icon name="check" size={56} color="#fff" strokeWidth={3} />
          </Animated.View>
        ) : (
          <Text style={[styles.time, { color: theme.text }]}>{clock(left)}</Text>
        )}
      </View>

      <Animated.Text key={phase.kind} entering={enter} style={[styles.sub, { color: theme.muted }]}>
        {phase.kind === 'done'
          ? phase.credited
          : phase.kind === 'paused'
            ? t('Paused')
            : phase.kind === 'running'
              ? t('Stay with it. Leaving this screen stops the timer.')
              : tn(minutes, '{n} minute', '{n} minutes')}
      </Animated.Text>

      <View style={styles.buttons}>
        {phase.kind === 'ready' && (
          <Button label={t('Start')} icon="play" tone="primary" theme={theme} onPress={() => start(length)} style={styles.big} />
        )}
        {phase.kind === 'running' && <Button label={t('Pause')} icon="pause" theme={theme} onPress={pause} style={styles.big} />}
        {phase.kind === 'paused' && (
          <>
            <Button label={t('Resume')} icon="play" tone="primary" theme={theme} onPress={() => start(phase.left)} style={styles.big} />
            <Button label={t('Reset')} icon="reset" theme={theme} onPress={reset} style={styles.big} />
          </>
        )}
        {phase.kind === 'done' && (
          <>
            <Button
              label={t('Done')}
              icon="check"
              tone="primary"
              theme={theme}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              style={styles.big}
            />
            <Button label={t('Again')} icon="reset" theme={theme} onPress={reset} style={styles.big} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28, padding: 24 },
  ringWrap: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  time: { fontSize: 56, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  doneBadge: { width: 110, height: 110, borderRadius: 55, alignItems: 'center', justifyContent: 'center' },
  sub: { fontSize: 15, textAlign: 'center', maxWidth: 320, lineHeight: 21 },
  buttons: { flexDirection: 'row', gap: 12 },
  big: { minWidth: 130, paddingVertical: 13 },
});
