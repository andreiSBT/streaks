import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { unlock } from '../appLock';
import { t } from '../i18n';
import { exit } from '../motion';
import { useStore } from '../store';
import { useTheme } from '../theme';
import { Icon } from './Icon';
import { Button } from './ui';

/** How long Streaks can sit in the background before it locks again. */
const GRACE_MS = 30_000;

/**
 * Covers the app until the person unlocks it, when App lock is on (phones only).
 * Also hides habits in the app switcher while Streaks is in the background.
 */
export function LockScreen() {
  const { settings } = useStore();
  const theme = useTheme();
  const enabled = settings.appLock && Platform.OS !== 'web';
  const [locked, setLocked] = useState(enabled);
  const [hidden, setHidden] = useState(false);
  const leftAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const tryUnlock = async () => {
    if (prompting.current) return;
    prompting.current = true;
    const ok = await unlock();
    prompting.current = false;
    if (ok) setLocked(false);
  };

  // Ask straight away when the app opens locked.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      prompting.current = true;
      const ok = await unlock();
      prompting.current = false;
      if (ok && !cancelled) setLocked(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      // The unlock prompt itself makes the app inactive for a moment; ignore that.
      if (prompting.current) return;
      if (state === 'active') {
        setHidden(false);
        if (leftAt.current !== null && Date.now() - leftAt.current > GRACE_MS) setLocked(true);
        leftAt.current = null;
      } else {
        setHidden(true);
        leftAt.current ??= Date.now();
      }
    });
    return () => sub.remove();
  }, [enabled]);

  // Turning the setting off unlocks; turning it on doesn't lock until the next time away.
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled);
    if (!enabled) setLocked(false);
  }

  if (!enabled || (!locked && !hidden)) return null;

  return (
    <Animated.View exiting={exit} style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: theme.bg }]}>
      <View style={[styles.icon, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Icon name="lock" size={30} color={theme.accent} />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>{t('Streaks is locked')}</Text>
      {locked && !hidden && <Button label={t('Unlock')} icon="lock" tone="primary" theme={theme} onPress={tryUnlock} style={styles.button} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: 16, zIndex: 100 },
  icon: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  button: { minWidth: 160, marginTop: 8 },
});
