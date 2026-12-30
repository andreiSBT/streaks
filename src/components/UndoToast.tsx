import { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { labelOf } from '../habitOps';
import { t } from '../i18n';
import { riseIn, sinkOut } from '../motion';
import { tap } from '../haptics';
import { useStore } from '../store';
import { useTheme } from '../theme';

const VISIBLE_MS = 6000;

/** "Deleted X · Undo" (or "Archived X") bar shown after either action; fades away on its own. */
export function UndoToast() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { undoable, undo, dismissUndo } = useStore();
  useEffect(() => {
    if (!undoable) return;
    const timer = setTimeout(dismissUndo, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [undoable, dismissUndo]);

  if (!undoable) return null;

  return (
    // Keyed so a second delete or archive replaces the bar with a fresh one.
    <Animated.View
      key={`${undoable.kind}-${undoable.habit.id}`}
      entering={riseIn}
      exiting={sinkOut}
      accessibilityLiveRegion="polite"
      style={[styles.toast, { backgroundColor: theme.toast, bottom: insets.bottom + 20 }]}
    >
      <Text style={[styles.text, { color: theme.toastText }]} numberOfLines={1}>
        {t(undoable.kind === 'delete' ? 'Deleted “{name}”' : 'Archived “{name}”', { name: labelOf(undoable.habit) })}
      </Text>
      <Pressable
        onPress={() => {
          tap();
          undo();
        }}
        hitSlop={10}
        accessibilityRole="button"
      >
        <Text style={[styles.undo, { color: theme.accent }]}>{t('Undo')}</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: 420,
    width: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  text: { flex: 1, fontSize: 15, fontWeight: '500' },
  undo: { fontSize: 15, fontWeight: '700' },
});
