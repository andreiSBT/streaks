import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fileBackups, pickBackupFile, shareBackup } from '../backup';
import { homeFallback } from '../components/HomeButton';
import { ShortcutList } from '../components/ShortcutsHelp';
import { Toggle } from '../components/Toggle';
import { Button, Row, Section, Segmented } from '../components/ui';
import { tap } from '../haptics';
import { ensurePermission, remindersNeedAppOpen, remindersSupported, syncReminder } from '../reminders';
import { parseBackup, useStore, type Habit, type ThemeSetting } from '../store';
import { useTheme } from '../theme';

const THEMES: { value: ThemeSetting; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

function formatTime(hour: number, minute: number) {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

type Status = { tone: 'ok' | 'error'; text: string } | null;

export default function SettingsScreen() {
  const theme = useTheme();
  const { habits, settings, setSettings, exportBackup, replaceAll, resetAll } = useStore();
  const { reminder } = settings;

  const [status, setStatus] = useState<Status>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [pending, setPending] = useState<Habit[] | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const insets = useSafeAreaInsets();

  // Success messages clear themselves; errors stay until the next action.
  useEffect(() => {
    if (status?.tone !== 'ok') return;
    const timer = setTimeout(() => setStatus(null), 4000);
    return () => clearTimeout(timer);
  }, [status]);

  const updateReminder = async (next: typeof reminder) => {
    if (next.enabled && !(await ensurePermission())) {
      setStatus({ tone: 'error', text: remindersNeedAppOpen
          ? 'Notifications are blocked for Streaks. Allow them in your browser or system settings, then try again.'
          : 'Notifications are turned off for Streaks. Allow them in your device settings.' });
      return;
    }
    setSettings({ reminder: next });
    try {
      await syncReminder(next.enabled, next.hour, next.minute);
      setStatus(null);
    } catch {
      setStatus({ tone: 'error', text: "Couldn't schedule the reminder." });
    }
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
    if (!fileBackups) return setPasteOpen((v) => !v);
    const text = await pickBackupFile();
    if (text) stageImport(text);
  };

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={homeFallback(theme)} />
      {status && (
        <Text style={[styles.status, { color: status.tone === 'error' ? theme.danger : theme.text, borderColor: theme.border, backgroundColor: theme.card }]}>
          {status.text}
        </Text>
      )}

      <Section title="Appearance" theme={theme}>
        <Row label="Theme" theme={theme} last>
          <Segmented options={THEMES} value={settings.theme} onChange={(t) => {
              tap();
              setSettings({ theme: t });
            }} theme={theme} />
        </Row>
      </Section>

      <Section
        title="Daily reminder"
        theme={theme}
        footer={
          !remindersSupported
            ? "This browser can't show notifications. Reminders work in the iOS, Android and desktop apps."
            : remindersNeedAppOpen
              ? "A notification at this time each day, while Streaks is open. It's skipped if you've already ticked everything off."
              : 'A notification at this time each day to tick off your habits.'
        }
      >
        <Row label="Remind me" theme={theme} last={!reminder.enabled}>
          <Toggle
            value={reminder.enabled}
            disabled={!remindersSupported}
            onChange={(enabled) => updateReminder({ ...reminder, enabled })}
            theme={theme}
            label="Daily reminder"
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

      <Section
        title="Backup"
        theme={theme}
        footer={
          fileBackups
            ? 'Export saves a .json file. Import replaces your current habits with the ones in a backup file.'
            : 'Export shares your data as text: save it to Notes or Files. Import by pasting that text back.'
        }
      >
        <View style={styles.padded}>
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

          {pasteOpen && !pending && (
            <>
              <TextInput
                value={pasted}
                onChangeText={setPasted}
                multiline
                placeholder="Paste your backup here"
                placeholderTextColor={theme.muted}
                style={[styles.paste, { color: theme.text, borderColor: theme.border }]}
              />
              <Button label="Check backup" theme={theme} disabled={!pasted.trim()} onPress={() => stageImport(pasted)} />
            </>
          )}

          {pending && (
            <View style={styles.confirm}>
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
                    setPasted('');
                    setPasteOpen(false);
                  }}
                />
              </View>
            </View>
          )}
        </View>
      </Section>

      {Platform.OS === 'web' && (
        <Section title="Keyboard shortcuts" theme={theme} footer="On the home screen. Numbers follow the order of your habits.">
          <View style={styles.padded}>
            <ShortcutList theme={theme} />
          </View>
        </Section>
      )}

      <Section title="Danger zone" theme={theme}>
        <View style={styles.padded}>
          {confirmReset ? (
            <View style={styles.confirm}>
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
                    syncReminder(false, 0, 0).catch(() => {});
                    setConfirmReset(false);
                    setStatus({ tone: 'ok', text: 'All data erased.' });
                  }}
                />
              </View>
            </View>
          ) : (
            <Button label="Erase all data" icon="trash" theme={theme} destructive onPress={() => setConfirmReset(true)} />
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
  paste: { borderWidth: 1, borderRadius: 10, padding: 10, minHeight: 110, fontSize: 13, textAlignVertical: 'top' },
  confirm: { gap: 10 },
  confirmText: { fontSize: 15, lineHeight: 21 },
  about: { textAlign: 'center', fontSize: 13 },
});
