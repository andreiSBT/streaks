import Constants from 'expo-constants';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lockAvailable, unlock } from '../appLock';
import { pickBackupFile, shareBackup } from '../backup';
import { useScreenHeader } from '../components/HomeButton';
import { Toggle } from '../components/Toggle';
import { Button, Row, Section, Segmented, Stepper } from '../components/ui';
import { addDays, shortDate } from '../dates';
import { pausedOn } from '../habitOps';
import { useToday } from '../useToday';
import { hapticsSupported, tap } from '../haptics';
import { desktop } from '../desktop';
import { enter, exit, layout } from '../motion';
import { formatTime } from '../reminderPlan';
import { ensurePermission, needsHomeScreen, reminderMode, remindersSupported, usePushStatus } from '../reminders';
import { parseBackup, useStore, type FinishedSetting, type Habit, type Settings, type ThemeSetting } from '../store';
import { useTheme } from '../theme';

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const FINISHED: { value: FinishedSetting; label: string }[] = [
  { value: 'stay', label: 'Keep' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'hide', label: 'Hide' },
];

const WEEK_STARTS: { value: 'mon' | 'sun'; label: string }[] = [
  { value: 'mon', label: 'Monday' },
  { value: 'sun', label: 'Sunday' },
];

const DENIED =
  reminderMode === 'native'
    ? 'Notifications are turned off for Streaks. Allow them in your device settings.'
    : 'Notifications are blocked for Streaks. Allow them in your browser or system settings, then try again.';

function reminderFooter(pushStatus: string): string {
  const what = "Lists what's left each day, and stays quiet on days you've finished everything. For a reminder about one habit, open it and set one there.";
  switch (reminderMode) {
    case 'native':
      return what;
    case 'desktop':
      return `${what} Streaks keeps running in the background after you close its window, so reminders still arrive.`;
    case 'push':
      return pushStatus === 'error'
        ? `${what} Couldn't reach the reminder server, so for now reminders only arrive while Streaks is open.`
        : `${what} Arrives even when Streaks is closed.`;
    case 'while-open':
      return needsHomeScreen
        ? `${what} On iPhone and iPad, add Streaks to your Home Screen (Share, then Add to Home Screen) to get reminders while it's closed. Until then they only arrive while it's open.`
        : `${what} This browser only shows reminders while Streaks is open.`;
    default:
      return "This browser can't show notifications. Reminders work in the iOS, Android and desktop apps, and in most browsers.";
  }
}

/** Desktop only: whether Streaks starts at login, so reminders work after a restart. */
function OpenAtLogin({ theme }: { theme: ReturnType<typeof useTheme> }) {
  const [value, setValue] = useState<boolean | null>(null);
  useEffect(() => {
    desktop?.getOpenAtLogin().then(setValue).catch(() => {});
  }, []);
  if (value === null) return null;
  return (
    <Section title="Desktop app" theme={theme} footer="Starts Streaks in the background when you log in, so reminders arrive after a restart too.">
      <Row label="Open at login" theme={theme} last>
        <Toggle
          value={value}
          onChange={(next) => {
            setValue(next);
            desktop?.setOpenAtLogin(next).catch(() => setValue(!next));
          }}
          theme={theme}
          label="Open at login"
        />
      </Row>
    </Section>
  );
}

/** Phones with Face ID, a fingerprint or a passcode: ask for it to open Streaks. */
function AppLockSection({ theme }: { theme: ReturnType<typeof useTheme> }) {
  const { settings, setSettings } = useStore();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    lockAvailable().then(setAvailable).catch(() => {});
  }, []);
  if (!available && !settings.appLock) return null;
  return (
    <Section title="Privacy" theme={theme} footer="Asks for Face ID, your fingerprint or your passcode when you open Streaks, and hides your habits in the app switcher.">
      <Row label="App lock" theme={theme} last>
        <Toggle
          value={settings.appLock}
          onChange={async (on) => {
            // Check it works before relying on it.
            if (on && !(await unlock())) return;
            tap();
            setSettings({ appLock: on });
          }}
          theme={theme}
          label="App lock"
        />
      </Row>
    </Section>
  );
}

type Status = { tone: 'ok' | 'error'; text: string } | null;

export default function SettingsScreen() {
  const theme = useTheme();
  const { habits, active, settings, setSettings, exportBackup, replaceAll, resetAll, startVacation, endVacation } = useStore();
  const today = useToday();
  const [vacationDays, setVacationDays] = useState(7);
  const pausable = active.filter((h) => h.kind !== 'quit');
  const onVacation = pausable.length > 0 && pausable.every((h) => pausedOn(h, today));
  const vacationEnd = onVacation ? pausable.map((h) => h.pause!.to).sort().at(-1)! : '';
  const { reminder } = settings;
  const pushStatus = usePushStatus();
  const header = useScreenHeader(theme, 'Settings');

  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState<Habit[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const insets = useSafeAreaInsets();

  // Success messages clear themselves; errors stay until the next action.
  useEffect(() => {
    if (status?.tone !== 'ok') return;
    const timer = setTimeout(() => setStatus(null), 4000);
    return () => clearTimeout(timer);
  }, [status]);

  /** A plain on/off setting, with a tap of feedback. */
  const flip = (key: 'showNotDue' | 'weekStrip' | 'celebrations' | 'haptics' | 'groupByTime') => (value: boolean) => {
    setSettings({ [key]: value } as Partial<Settings>);
    tap();
  };

  const updateReminder = async (next: typeof reminder) => {
    if (next.enabled && !(await ensurePermission())) {
      setStatus({ tone: 'error', text: DENIED });
      return;
    }
    // Scheduling follows the saved settings (see useReminders in _layout).
    setSettings({ reminder: next });
    setStatus(null);
  };

  const shiftTime = (minutes: number) => {
    const total = (((reminder.hour * 60 + reminder.minute + minutes) % 1440) + 1440) % 1440;
    updateReminder({ ...reminder, hour: Math.floor(total / 60), minute: total % 60 });
  };

  const stageImport = (text: string) => {
    try {
      setPending(parseBackup(text));
      setStatus(null);
    } catch (e) {
      setStatus({ tone: 'error', text: (e as Error).message });
    }
  };

  const startImport = async () => {
    const text = await pickBackupFile().catch(() => null);
    if (text) stageImport(text);
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={header} />
      {status && (
        <Animated.Text
          entering={enter}
          exiting={exit}
          layout={layout}
          style={[styles.status, { color: status.tone === 'error' ? theme.danger : theme.text, borderColor: theme.border, backgroundColor: theme.card }]}>
          {status.text}
        </Animated.Text>
      )}

      <Section title="Appearance" theme={theme}>
        <Row label="Theme" theme={theme}>
          <Segmented
            options={THEMES}
            value={settings.theme}
            onChange={(t) => {
              tap();
              setSettings({ theme: t });
            }}
            theme={theme}
          />
        </Row>
        <Row label="Show the last 7 days" theme={theme} last>
          <Toggle value={settings.weekStrip} onChange={flip('weekStrip')} theme={theme} label="Show the last 7 days on each habit" />
        </Row>
      </Section>

      <Section
        title="Home screen"
        theme={theme}
        footer="Not due today means a rest day, or a weekly habit that has already hit this week's target. Hidden habits are a tap away at the bottom of the list."
      >
        <Row label="Finished habits" theme={theme}>
          <Segmented
            options={FINISHED}
            value={settings.finished}
            onChange={(finished) => {
              tap();
              setSettings({ finished });
            }}
            theme={theme}
          />
        </Row>
        <Row label="Show habits not due today" theme={theme}>
          <Toggle value={settings.showNotDue} onChange={flip('showNotDue')} theme={theme} label="Show habits not due today" />
        </Row>
        <Row label="Group by time of day" theme={theme} last>
          <Toggle value={settings.groupByTime} onChange={flip('groupByTime')} theme={theme} label="Group by time of day" />
        </Row>
      </Section>

      {pausable.length > 0 && (
        <Section
          title="Vacation mode"
          theme={theme}
          footer={
            onVacation
              ? 'Ending the break early clears the rest of it, so today counts again.'
              : 'Pauses every habit at once. Paused days are skipped, so streaks are kept and reminders stay quiet. Habits to quit keep counting.'
          }
        >
          {onVacation ? (
            <Row label={`On a break until ${shortDate(vacationEnd)}`} theme={theme} last>
              <Button
                label="End break"
                icon="play"
                theme={theme}
                onPress={() => {
                  tap();
                  endVacation(today);
                }}
              />
            </Row>
          ) : (
            <>
              <Row label="Length" theme={theme}>
                <Stepper
                  value={vacationDays}
                  min={1}
                  max={60}
                  onChange={(n) => {
                    tap();
                    setVacationDays(n);
                  }}
                  theme={theme}
                  format={(n) => `${n} day${n === 1 ? '' : 's'}`}
                  label="break length"
                />
              </Row>
              <Row label={`Until ${shortDate(addDays(today, vacationDays - 1))}`} theme={theme} last>
                <Button
                  label="Start break"
                  icon="pause"
                  theme={theme}
                  onPress={() => {
                    tap();
                    startVacation(today, vacationDays);
                  }}
                />
              </Row>
            </>
          )}
        </Section>
      )}

      <Section title="Calendar" theme={theme} footer="Used for weekly habits, calendars and charts.">
        <Row label="Week starts on" theme={theme} last>
          <Segmented
            options={WEEK_STARTS}
            value={settings.weekStart === 1 ? 'mon' : 'sun'}
            onChange={(v) => {
              tap();
              setSettings({ weekStart: v === 'mon' ? 1 : 0 });
            }}
            theme={theme}
          />
        </Row>
      </Section>

      <Section title="Feedback" theme={theme}>
        <Row label="Milestone celebrations" theme={theme} last={!hapticsSupported}>
          <Toggle value={settings.celebrations} onChange={flip('celebrations')} theme={theme} label="Milestone celebrations" />
        </Row>
        {hapticsSupported && (
          <Row label="Haptics" theme={theme} last>
            <Toggle value={settings.haptics} onChange={flip('haptics')} theme={theme} label="Haptics" />
          </Row>
        )}
      </Section>

      <Section title="Reminders" theme={theme} footer={reminderFooter(pushStatus)}>
        <Row label="Daily summary" theme={theme} last={!reminder.enabled}>
          <Toggle
            value={reminder.enabled}
            disabled={!remindersSupported}
            onChange={(enabled) => updateReminder({ ...reminder, enabled })}
            theme={theme}
            label="Daily summary"
          />
        </Row>
        {reminder.enabled && (
          <Row label="Time" theme={theme} last>
            <Button label="−" theme={theme} onPress={() => shiftTime(-15)} style={styles.stepper} />
            <Text style={[styles.time, { color: theme.text }]}>{formatTime(reminder.hour, reminder.minute)}</Text>
            <Button label="+" theme={theme} onPress={() => shiftTime(15)} style={styles.stepper} />
          </Row>
        )}
      </Section>

      {desktop && <OpenAtLogin theme={theme} />}

      <AppLockSection theme={theme} />

      <Section
        title="Backup"
        theme={theme}
        footer="Export saves a .json file you can keep anywhere. Import replaces your current habits with the ones in a backup file. To copy everything straight to a new phone or computer, use Move to another device."
      >
        <View style={styles.padded}>
          <Button label="Move to another device" icon="swap" theme={theme} onPress={() => router.push('/transfer')} />
          <View style={styles.buttonRow}>
            <Button
              label="Export"
              icon="download"
              theme={theme}
              disabled={habits.length === 0}
              onPress={() => shareBackup(exportBackup()).catch(() => setStatus({ tone: 'error', text: "Couldn't export." }))}
              style={styles.flex}
            />
            <Button label="Import…" icon="upload" theme={theme} onPress={startImport} style={styles.flex} />
          </View>

          {pending && (
            <Animated.View entering={enter} exiting={exit} style={styles.confirm}>
              <Text style={[styles.confirmText, { color: theme.text }]}>
                Replace your {habits.length} habit{habits.length === 1 ? '' : 's'} with the {pending.length} in this
                backup?
              </Text>
              <View style={styles.buttonRow}>
                <Button label="Cancel" theme={theme} onPress={() => setPending(null)} style={styles.flex} />
                <Button
                  label="Replace"
                  theme={theme}
                  tone="primary"
                  style={styles.flex}
                  onPress={() => {
                    replaceAll(pending);
                    setStatus({ tone: 'ok', text: `Restored ${pending.length} habit${pending.length === 1 ? '' : 's'}.` });
                    setPending(null);
                  }}
                />
              </View>
            </Animated.View>
          )}
        </View>
      </Section>

      <Section title="Danger zone" theme={theme}>
        <View style={styles.padded}>
          {confirmReset ? (
            <Animated.View entering={enter} exiting={exit} style={styles.confirm}>
              <Text style={[styles.confirmText, { color: theme.text }]}>
                {"Delete every habit and its history, and reset settings? This can't be undone."}
              </Text>
              <View style={styles.buttonRow}>
                <Button label="Cancel" theme={theme} onPress={() => setConfirmReset(false)} style={styles.flex} />
                <Button
                  label="Erase everything"
                  theme={theme}
                  tone="danger"
                  style={styles.flex}
                  onPress={() => {
                    resetAll();
                    setConfirmReset(false);
                    setStatus({ tone: 'ok', text: 'All data erased.' });
                  }}
                />
              </View>
            </Animated.View>
          ) : (
            <Animated.View entering={enter}>
              <Button label="Erase all data" icon="trash" theme={theme} destructive onPress={() => setConfirmReset(true)} />
            </Animated.View>
          )}
        </View>
      </Section>

      <Text style={[styles.about, { color: theme.muted }]}>
        Streaks {Constants.expoConfig?.version ?? ''} · Your data stays on this device.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 24, width: '100%', maxWidth: 560, alignSelf: 'center' },
  status: { borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 14, overflow: 'hidden' },
  padded: { padding: 14, gap: 12 },
  buttonRow: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  stepper: { paddingHorizontal: 12, paddingVertical: 4 },
  time: { fontSize: 16, fontWeight: '600', minWidth: 76, textAlign: 'center', fontVariant: ['tabular-nums'] },
  confirm: { gap: 10 },
  confirmText: { fontSize: 15, lineHeight: 21 },
  about: { textAlign: 'center', fontSize: 13 },
});
