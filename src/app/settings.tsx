import Constants from 'expo-constants';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lockAvailable, unlock } from '../appLock';
import { pickBackupFile, shareBackup } from '../backup';
import { useScreenHeader } from '../components/HomeButton';
import { Icon } from '../components/Icon';
import { Toggle } from '../components/Toggle';
import { Button, Row, Section, Segmented, Stepper } from '../components/ui';
import { addDays, shortDate } from '../dates';
import { pausedOn } from '../habitOps';
import { t, tn, type LanguageSetting } from '../i18n';
import { useToday } from '../useToday';
import { hapticsSupported, tap } from '../haptics';
import { desktop } from '../desktop';
import { enter, exit, layout } from '../motion';
import { formatTime } from '../reminderPlan';
import { ensurePermission, needsHomeScreen, reminderMode, remindersSupported, sendTestNotification, usePushStatus, type TestResult } from '../reminders';
import { parseBackup, useStore, type FinishedSetting, type Habit, type Settings, type ThemeSetting } from '../store';
import { useTheme, withAlpha } from '../theme';

// Built when rendered, so the labels follow the language setting.
const themes = (): { value: ThemeSetting; label: string }[] => [
  { value: 'system', label: t('System') },
  { value: 'light', label: t('Light') },
  { value: 'dark', label: t('Dark') },
];

// Each language is named in itself, whatever the current language.
const languages = (): { value: LanguageSetting; label: string }[] => [
  { value: 'system', label: t('System') },
  { value: 'en', label: 'English' },
  { value: 'ro', label: 'Română' },
];

const finishedOptions = (): { value: FinishedSetting; label: string }[] => [
  { value: 'stay', label: t('Keep') },
  { value: 'bottom', label: t('Bottom') },
  { value: 'hide', label: t('Hide') },
];

const weekStarts = (): { value: 'mon' | 'sun'; label: string }[] => [
  { value: 'mon', label: t('Monday') },
  { value: 'sun', label: t('Sunday') },
];

const denied = () =>
  reminderMode === 'native'
    ? t('Notifications are turned off for Streaks. Allow them in your device settings.')
    : t('Notifications are blocked for Streaks. Allow them in your browser or system settings, then try again.');

function reminderFooter(pushStatus: string): string {
  const what = t("Lists what's left each day, and stays quiet once you're done. Each habit can have its own reminder too, with a Done button.");
  switch (reminderMode) {
    case 'native':
      return what;
    case 'desktop':
      return `${what} ${t('Streaks keeps running in the background after you close its window, so reminders still arrive.')}`;
    case 'push':
      return pushStatus === 'error'
        ? `${what} ${t("Couldn't reach the reminder server, so for now reminders only arrive while Streaks is open.")}`
        : `${what} ${t('Arrives even when Streaks is closed.')}`;
    case 'while-open':
      return needsHomeScreen
        ? what
        : `${what} ${t('This browser only shows reminders while Streaks is open.')}`;
    default:
      return t("This browser can't show notifications. Reminders work in the iOS, Android and desktop apps, and in most browsers.");
  }
}

/** iPhone/iPad Safari: reminders need Streaks on the Home Screen first. */
function HomeScreenSteps({ theme }: { theme: ReturnType<typeof useTheme> }) {
  const steps = [
    t('Tap the Share button in Safari.'),
    t('Choose Add to Home Screen.'),
    t('Open Streaks from your Home Screen and turn reminders on here.'),
  ];
  return (
    <View style={[styles.steps, { borderBottomColor: theme.border, backgroundColor: withAlpha(theme.accent, 0.08) }]}>
      <Text style={[styles.stepsTitle, { color: theme.text }]}>{t('To get reminders on this iPhone or iPad')}</Text>
      {steps.map((step, i) => (
        <View key={step} style={styles.step}>
          <View style={[styles.stepNumber, { backgroundColor: theme.accent }]}>
            <Text style={styles.stepNumberText}>{i + 1}</Text>
          </View>
          <Text style={[styles.stepText, { color: theme.text }]}>{step}</Text>
        </View>
      ))}
    </View>
  );
}

const testMessages = (): Record<TestResult, { tone: 'ok' | 'error'; text: string }> => ({
  sent: { tone: 'ok', text: t("Sent. It should arrive in a few seconds. If it doesn't, check that notifications for Streaks are allowed and Do Not Disturb or Focus is off.") },
  local: { tone: 'ok', text: t('Shown, but this browser only gets reminders while Streaks is open.') },
  denied: { tone: 'error', text: '' },
  'home-screen': { tone: 'error', text: t('Add Streaks to your Home Screen first (steps above), then try again from there.') },
  unsupported: { tone: 'error', text: t("This browser can't show notifications. Reminders work in the iOS, Android and desktop apps, and in most browsers.") },
});

/** Sends a notification now, so it's easy to check reminders will reach this device. */
function TestNotification({ theme }: { theme: ReturnType<typeof useTheme> }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  return (
    <View style={styles.padded}>
      <Button
        label={busy ? t('Sending…') : t('Send a test notification')}
        icon="bell"
        theme={theme}
        disabled={busy}
        onPress={async () => {
          tap();
          setBusy(true);
          const outcome = await sendTestNotification().catch(() => 'unsupported' as const);
          const message = testMessages()[outcome];
          setResult(outcome === 'denied' ? { tone: 'error', text: denied() } : message);
          setBusy(false);
        }}
      />
      {result && (
        <Animated.Text entering={enter} exiting={exit} style={[styles.testResult, { color: result.tone === 'error' ? theme.danger : theme.muted }]} accessibilityLiveRegion="polite">
          {result.text}
        </Animated.Text>
      )}
    </View>
  );
}

/** Desktop only: whether Streaks starts at login, so reminders work after a restart. */
function OpenAtLogin({ theme }: { theme: ReturnType<typeof useTheme> }) {
  const [value, setValue] = useState<boolean | null>(null);
  useEffect(() => {
    desktop?.getOpenAtLogin().then(setValue).catch(() => {});
  }, []);
  if (value === null) return null;
  return (
    <Section title={t('Desktop app')} theme={theme} footer={t('Starts Streaks in the background when you log in, so reminders arrive after a restart too.')}>
      <Row label={t('Open at login')} theme={theme} last>
        <Toggle
          value={value}
          onChange={(next) => {
            setValue(next);
            desktop?.setOpenAtLogin(next).catch(() => setValue(!next));
          }}
          theme={theme}
          label={t('Open at login')}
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
    <Section
      title={t('Privacy')}
      theme={theme}
      footer={t('Asks for Face ID, your fingerprint or your passcode when you open Streaks, and hides your habits in the app switcher.')}
    >
      <Row label={t('App lock')} theme={theme} last>
        <Toggle
          value={settings.appLock}
          onChange={async (on) => {
            // Check it works before relying on it.
            if (on && !(await unlock())) return;
            tap();
            setSettings({ appLock: on });
          }}
          theme={theme}
          label={t('App lock')}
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
  const header = useScreenHeader(theme, t('Settings'));

  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState<Habit[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showMore, setShowMore] = useState(false);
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
      setStatus({ tone: 'error', text: denied() });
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

      <Section title={t('Reminders')} theme={theme} footer={reminderFooter(pushStatus)}>
        {needsHomeScreen && <HomeScreenSteps theme={theme} />}
        <Row label={t('Daily summary')} theme={theme}>
          <Toggle
            value={reminder.enabled}
            disabled={!remindersSupported}
            onChange={(enabled) => updateReminder({ ...reminder, enabled })}
            theme={theme}
            label={t('Daily summary')}
          />
        </Row>
        {reminder.enabled && (
          <Row label={t('Time')} theme={theme}>
            <Button label="−" theme={theme} onPress={() => shiftTime(-15)} style={styles.stepper} />
            <Text style={[styles.time, { color: theme.text }]}>{formatTime(reminder.hour, reminder.minute)}</Text>
            <Button label="+" theme={theme} onPress={() => shiftTime(15)} style={styles.stepper} />
          </Row>
        )}
        <TestNotification theme={theme} />
      </Section>

      <Section title={t('Appearance')} theme={theme}>
        <Row label={t('Theme')} theme={theme}>
          <Segmented
            options={themes()}
            value={settings.theme}
            onChange={(value) => {
              tap();
              setSettings({ theme: value });
            }}
            theme={theme}
          />
        </Row>
        <Row label={t('Language')} theme={theme} last>
          <Segmented
            options={languages()}
            value={settings.language}
            onChange={(language) => {
              tap();
              setSettings({ language });
            }}
            theme={theme}
          />
        </Row>
      </Section>

      <Section title={t('Home screen')} theme={theme}>
        <Row label={t('Finished habits')} theme={theme}>
          <Segmented
            options={finishedOptions()}
            value={settings.finished}
            onChange={(finished) => {
              tap();
              setSettings({ finished });
            }}
            theme={theme}
          />
        </Row>
        <Row label={t('Group by time of day')} theme={theme} last>
          <Toggle value={settings.groupByTime} onChange={flip('groupByTime')} theme={theme} label={t('Group by time of day')} />
        </Row>
      </Section>

      {pausable.length > 0 && (
        <Section
          title={t('Take a break')}
          theme={theme}
          footer={
            onVacation
              ? t('Ending the break early clears the rest of it, so today counts again.')
              : t('Pauses every habit at once, so streaks are kept and reminders stay quiet.')
          }
        >
          {onVacation ? (
            <Row label={t('On a break until {date}', { date: shortDate(vacationEnd) })} theme={theme} last>
              <Button
                label={t('End break')}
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
              <Row label={t('Length')} theme={theme}>
                <Stepper
                  value={vacationDays}
                  min={1}
                  max={60}
                  onChange={(n) => {
                    tap();
                    setVacationDays(n);
                  }}
                  theme={theme}
                  format={(n) => tn(n, '{n} day', '{n} days')}
                  label={t('break length')}
                />
              </Row>
              <Row label={t('Until {date}', { date: shortDate(addDays(today, vacationDays - 1)) })} theme={theme} last>
                <Button
                  label={t('Start break')}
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

      {desktop && <OpenAtLogin theme={theme} />}

      <AppLockSection theme={theme} />

      <Section
        title={t('Your data')}
        theme={theme}
        footer={t('Export saves a backup file. Import replaces your habits with the ones in a backup.')}
      >
        <View style={styles.padded}>
          <Button label={t('Move to another device')} icon="swap" theme={theme} onPress={() => router.push('/transfer')} />
          <View style={styles.buttonRow}>
            <Button
              label={t('Export')}
              icon="download"
              theme={theme}
              disabled={habits.length === 0}
              onPress={() => shareBackup(exportBackup()).catch(() => setStatus({ tone: 'error', text: t("Couldn't export.") }))}
              style={styles.flex}
            />
            <Button label={t('Import…')} icon="upload" theme={theme} onPress={startImport} style={styles.flex} />
          </View>

          {pending && (
            <Animated.View entering={enter} exiting={exit} style={styles.confirm}>
              <Text style={[styles.confirmText, { color: theme.text }]}>
                {tn(habits.length, 'Replace your {n} habit with the {count} in this backup?', 'Replace your {n} habits with the {count} in this backup?', {
                  count: pending.length,
                })}
              </Text>
              <View style={styles.buttonRow}>
                <Button label={t('Cancel')} theme={theme} onPress={() => setPending(null)} style={styles.flex} />
                <Button
                  label={t('Replace')}
                  theme={theme}
                  tone="primary"
                  style={styles.flex}
                  onPress={() => {
                    replaceAll(pending);
                    setStatus({ tone: 'ok', text: tn(pending.length, 'Restored {n} habit.', 'Restored {n} habits.') });
                    setPending(null);
                  }}
                />
              </View>
            </Animated.View>
          )}
        </View>
      </Section>

      {showMore ? (
        <Animated.View entering={enter} style={styles.more}>
          <Section
            title={t('More')}
            theme={theme}
            footer={t("Not due today means a rest day, or a weekly habit that has already hit this week's target.")}
          >
            <Row label={t('Week starts on')} theme={theme}>
              <Segmented
                options={weekStarts()}
                value={settings.weekStart === 1 ? 'mon' : 'sun'}
                onChange={(v) => {
                  tap();
                  setSettings({ weekStart: v === 'mon' ? 1 : 0 });
                }}
                theme={theme}
              />
            </Row>
            <Row label={t('Show the last 7 days')} theme={theme}>
              <Toggle value={settings.weekStrip} onChange={flip('weekStrip')} theme={theme} label={t('Show the last 7 days on each habit')} />
            </Row>
            <Row label={t('Show habits not due today')} theme={theme}>
              <Toggle value={settings.showNotDue} onChange={flip('showNotDue')} theme={theme} label={t('Show habits not due today')} />
            </Row>
            <Row label={t('Celebrations')} theme={theme} last={!hapticsSupported}>
              <Toggle value={settings.celebrations} onChange={flip('celebrations')} theme={theme} label={t('Celebrations')} />
            </Row>
            {hapticsSupported && (
              <Row label={t('Haptics')} theme={theme} last>
                <Toggle value={settings.haptics} onChange={flip('haptics')} theme={theme} label={t('Haptics')} />
              </Row>
            )}
          </Section>
          <Section title={t('Danger zone')} theme={theme}>
        <View style={styles.padded}>
          {confirmReset ? (
            <Animated.View entering={enter} exiting={exit} style={styles.confirm}>
              <Text style={[styles.confirmText, { color: theme.text }]}>
                {t("Delete every habit and its history, and reset settings? This can't be undone.")}
              </Text>
              <View style={styles.buttonRow}>
                <Button label={t('Cancel')} theme={theme} onPress={() => setConfirmReset(false)} style={styles.flex} />
                <Button
                  label={t('Erase everything')}
                  theme={theme}
                  tone="danger"
                  style={styles.flex}
                  onPress={() => {
                    resetAll();
                    setConfirmReset(false);
                    setStatus({ tone: 'ok', text: t('All data erased.') });
                  }}
                />
              </View>
            </Animated.View>
          ) : (
            <Animated.View entering={enter}>
              <Button label={t('Erase all data')} icon="trash" theme={theme} destructive onPress={() => setConfirmReset(true)} />
            </Animated.View>
          )}
        </View>
          </Section>
        </Animated.View>
      ) : (
        <Pressable onPress={() => setShowMore(true)} accessibilityRole="button" hitSlop={6} style={styles.moreLink}>
          <Text style={[styles.moreText, { color: theme.muted }]}>{t('More settings')}</Text>
          <Icon name="chevron-right" size={15} color={theme.muted} />
        </Pressable>
      )}

      <Text style={[styles.about, { color: theme.muted }]}>
        Streaks {Constants.expoConfig?.version ?? ''} · {t('Your data stays on this device.')}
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
  more: { gap: 24 },
  steps: { padding: 14, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  stepsTitle: { fontSize: 15, fontWeight: '700' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepNumber: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  stepText: { fontSize: 15, lineHeight: 20, flexShrink: 1 },
  testResult: { fontSize: 14, lineHeight: 19 },
  moreLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 4 },
  moreText: { fontSize: 15, fontWeight: '600' },
});
