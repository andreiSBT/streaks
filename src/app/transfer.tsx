import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenHeader } from '../components/HomeButton';
import { Icon } from '../components/Icon';
import { QrCode } from '../components/QrCode';
import { Scanner, scannerAvailable } from '../components/Scanner';
import { Button, Section, Segmented } from '../components/ui';
import { success, tap } from '../haptics';
import { t, tn } from '../i18n';
import { enter, exit, layout } from '../motion';
import { parseBackup, useStore, type Habit } from '../store';
import { useTheme } from '../theme';
import { receiveBackup, sendBackup, stillWaiting, type Sent } from '../transfer';

type Mode = 'send' | 'receive';
const modes = (): { value: Mode; label: string }[] => [
  { value: 'send', label: t('Send from here') },
  { value: 'receive', label: t('Receive here') },
];

function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function TransferScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { code: linkCode } = useLocalSearchParams<{ code?: string }>();
  const header = useScreenHeader(theme, t('Move to another device'));
  const [mode, setMode] = useState<Mode>(linkCode ? 'receive' : 'send');

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive">
      <Stack.Screen options={header} />
      <Text style={[styles.intro, { color: theme.muted }]}>
        {t('Copy your habits to a new phone, computer or browser, with no account. They travel encrypted, and the code works once, for 10 minutes.')}
      </Text>
      <Segmented
        options={modes()}
        value={mode}
        onChange={(m) => {
          tap();
          setMode(m);
        }}
        theme={theme}
      />
      {mode === 'send' ? <SendPanel /> : <ReceivePanel initialCode={linkCode ?? ''} />}
    </ScrollView>
  );
}

function SendPanel() {
  const theme = useTheme();
  const { habits, exportBackup } = useStore();
  const [sent, setSent] = useState<Sent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [received, setReceived] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Count down, and ask every few seconds whether the other device has it yet.
  useEffect(() => {
    if (!sent || received) return;
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => {
      stillWaiting(sent.id)
        .then((waiting) => {
          if (!waiting && Date.now() < sent.expiresAt) {
            success();
            setReceived(true);
          }
        })
        .catch(() => {});
    }, 3000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [sent, received]);

  const create = async () => {
    tap();
    setBusy(true);
    setError('');
    setReceived(false);
    try {
      setSent(await sendBackup(exportBackup()));
      setNow(Date.now());
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const expired = !!sent && now >= sent.expiresAt && !received;

  return (
    <Section
      title={t('Send')}
      theme={theme}
      footer={t("On the other device, open Streaks, go to Settings, Move to another device, Receive here. Or point a phone's camera at the QR code.")}
    >
      <View style={styles.padded}>
        {!sent || expired ? (
          <Animated.View key="start" entering={enter} exiting={exit} style={styles.gap}>
            <Text style={[styles.body, { color: theme.text }]}>
              {expired
                ? t('That code has expired. Make a new one when you’re ready.')
                : tn(habits.length, 'Sends your {n} habit and its history.', 'Sends all {n} habits and their history.')}
            </Text>
            <Button
              label={busy ? t('Encrypting…') : t('Create transfer code')}
              icon="qr"
              tone="primary"
              theme={theme}
              disabled={busy || habits.length === 0}
              onPress={create}
            />
          </Animated.View>
        ) : received ? (
          <Animated.View key="done" entering={enter} style={styles.center}>
            <View style={[styles.badge, { backgroundColor: theme.accent }]}>
              <Icon name="check" size={30} color="#fff" strokeWidth={3} />
            </View>
            <Text style={[styles.title, { color: theme.text }]}>{t('Received on your other device')}</Text>
            <Text style={[styles.body, { color: theme.muted }]}>{t('Your habits are still here too.')}</Text>
          </Animated.View>
        ) : (
          <Animated.View key="code" entering={enter} layout={layout} style={styles.center}>
            <QrCode value={sent.link} size={200} label={t('Transfer QR code')} />
            <Text selectable style={[styles.code, { color: theme.text }]} accessibilityLabel={t('Transfer code {code}', { code: sent.code.split('').join(' ') })}>
              {sent.code}
            </Text>
            <Text style={[styles.body, { color: theme.muted }]}>{t('Waiting for your other device · expires in {time}', { time: countdown(sent.expiresAt - now) })}</Text>
          </Animated.View>
        )}
        {error ? <Text style={[styles.body, { color: theme.danger }]}>{error}</Text> : null}
      </View>
    </Section>
  );
}

function ReceivePanel({ initialCode }: { initialCode: string }) {
  const theme = useTheme();
  const { habits, replaceAll } = useStore();
  const [code, setCode] = useState(initialCode);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Habit[] | null>(null);
  const [done, setDone] = useState(0);

  const fetchBackup = async (value: string) => {
    tap();
    setBusy(true);
    setError('');
    try {
      setPending(parseBackup(await receiveBackup(value)));
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  if (done) {
    return (
      <Animated.View entering={enter} style={[styles.center, styles.padded]}>
        <View style={[styles.badge, { backgroundColor: theme.accent }]}>
          <Icon name="check" size={30} color="#fff" strokeWidth={3} />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>{tn(done, 'Moved {n} habit', 'Moved {n} habits')}</Text>
        <Button label={t('Go to your habits')} tone="primary" theme={theme} onPress={() => router.replace('/')} />
      </Animated.View>
    );
  }

  return (
    <Section title={t('Receive')} theme={theme} footer={t('Make a transfer code on the device that has your habits, then scan it or type it here.')}>
      <View style={styles.padded}>
        {pending ? (
          <Animated.View entering={enter} exiting={exit} style={styles.gap}>
            <Text style={[styles.body, { color: theme.text }]}>
              {habits.length
                ? tn(habits.length, 'Replace the {n} habit on this device with the {count} you sent?', 'Replace the {n} habits on this device with the {count} you sent?', {
                    count: pending.length,
                  })
                : tn(pending.length, 'Add the {n} habit you sent?', 'Add the {n} habits you sent?')}
            </Text>
            <View style={styles.row}>
              <Button label={t('Cancel')} theme={theme} onPress={() => setPending(null)} style={styles.flex} />
              <Button
                label={habits.length ? t('Replace') : t('Add them')}
                tone="primary"
                theme={theme}
                style={styles.flex}
                onPress={() => {
                  success();
                  replaceAll(pending);
                  setDone(pending.length);
                }}
              />
            </View>
          </Animated.View>
        ) : scanning ? (
          <Scanner
            theme={theme}
            onCancel={() => setScanning(false)}
            onScan={(data) => {
              setScanning(false);
              setCode(data);
              fetchBackup(data);
            }}
          />
        ) : (
          <Animated.View entering={enter} exiting={exit} style={styles.gap}>
            {scannerAvailable && <Button label={t('Scan QR code')} icon="qr" theme={theme} onPress={() => setScanning(true)} />}
            <TextInput
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              placeholderTextColor={theme.muted}
              accessibilityLabel={t('Transfer code')}
              onSubmitEditing={() => code.trim() && fetchBackup(code)}
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
            />
            <Button
              label={busy ? t('Getting your habits…') : t('Get my habits')}
              icon="download"
              tone="primary"
              theme={theme}
              disabled={busy || !code.trim()}
              onPress={() => fetchBackup(code)}
            />
          </Animated.View>
        )}
        {error ? <Text style={[styles.body, { color: theme.danger }]}>{error}</Text> : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { fontSize: 15, lineHeight: 21 },
  padded: { padding: 14, gap: 12 },
  gap: { gap: 12 },
  center: { alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  body: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  title: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  code: { fontSize: 24, fontWeight: '800', letterSpacing: 2, fontVariant: ['tabular-nums'], fontFamily: 'monospace' },
  badge: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 18, letterSpacing: 1.5, textAlign: 'center' },
});
