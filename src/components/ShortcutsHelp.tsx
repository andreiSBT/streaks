import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Theme } from '../theme';
import { SHORTCUTS } from '../useShortcuts';

export function ShortcutList({ theme }: { theme: Theme }) {
  return (
    <View style={styles.list}>
      {SHORTCUTS.map((s) => (
        <View key={s.keys} style={styles.row}>
          <Text style={[styles.kbd, { color: theme.text, borderColor: theme.border, backgroundColor: theme.bg }]}>{s.keys}</Text>
          <Text style={[styles.action, { color: theme.text }]}>{s.action}</Text>
        </View>
      ))}
    </View>
  );
}

/** Overlay listing keyboard shortcuts; opened with "?". */
export function ShortcutsHelp({ theme, onClose }: { theme: Theme; onClose: () => void }) {
  return (
    <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} accessibilityLabel="Close shortcuts">
      <Pressable style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => {}}>
        <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          Keyboard shortcuts
        </Text>
        <ShortcutList theme={theme} />
        <Text style={[styles.hint, { color: theme.muted }]}>Press Esc or click outside to close.</Text>
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 420, borderRadius: 20, borderWidth: 1, padding: 22, gap: 16 },
  title: { fontSize: 20, fontWeight: '700' },
  list: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  kbd: {
    minWidth: 54,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  action: { fontSize: 15, flexShrink: 1 },
  hint: { fontSize: 13 },
});
