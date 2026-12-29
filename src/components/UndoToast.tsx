import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { labelOf } from '../habitOps';
import { nativeDriver } from '../animation';
import { tap } from '../haptics';
import { useStore } from '../store';
import { useTheme } from '../theme';

const VISIBLE_MS = 6000;

/** "Deleted X · Undo" (or "Archived X") bar shown after either action; fades away on its own. */
export function UndoToast() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { undoable, undo, dismissUndo } = useStore();
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!undoable) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: nativeDriver }).start();
    const timer = setTimeout(dismissUndo, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [undoable, dismissUndo, opacity]);

  if (!undoable) return null;

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        {
          backgroundColor: theme.toast,
          bottom: insets.bottom + 20,
          opacity,
          transform: [{ translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
    >
      <Text style={[styles.text, { color: theme.toastText }]} numberOfLines={1}>
        {undoable.kind === 'delete' ? 'Deleted' : 'Archived'} “{labelOf(undoable.habit)}”
      </Text>
      <Pressable
        onPress={() => {
          tap();
          undo();
        }}
        hitSlop={10}
        accessibilityRole="button"
      >
        <Text style={[styles.undo, { color: theme.accent }]}>Undo</Text>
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
