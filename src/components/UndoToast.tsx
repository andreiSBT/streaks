import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tap } from '../haptics';
import { useStore } from '../store';
import { useTheme } from '../theme';

const VISIBLE_MS = 6000;

/** "Deleted X · Undo" bar shown after a habit is deleted; fades away on its own. */
export function UndoToast() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { lastDeleted, undoRemove, dismissUndo } = useStore();
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!lastDeleted) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const timer = setTimeout(dismissUndo, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [lastDeleted, dismissUndo, opacity]);

  if (!lastDeleted) return null;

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
        Deleted “{lastDeleted.habit.name}”
      </Text>
      <Pressable
        onPress={() => {
          tap();
          undoRemove();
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
