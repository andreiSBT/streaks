import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';

import { tap } from '../haptics';
import type { Theme } from '../theme';

const W = 50;
const H = 30;
const KNOB = 24;
const INSET = (H - KNOB) / 2;

type Props = {
  value: boolean;
  onChange: (value: boolean) => void;
  theme: Theme;
  label: string;
  disabled?: boolean;
};

/**
 * An on/off switch drawn the same way on every platform. React Native's
 * built-in Switch renders inconsistently on the web, so this replaces it.
 */
export function Toggle({ value, onChange, theme, label, disabled }: Props) {
  const [anim] = useState(() => new Animated.Value(value ? 1 : 0));

  useEffect(() => {
    Animated.spring(anim, { toValue: value ? 1 : 0, useNativeDriver: false, speed: 20, bounciness: 6 }).start();
  }, [value, anim]);

  return (
    <Pressable
      onPress={() => {
        tap();
        onChange(!value);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={label}
      aria-checked={value}
      aria-disabled={disabled}
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <Animated.View
        style={[
          styles.track,
          { backgroundColor: anim.interpolate({ inputRange: [0, 1], outputRange: [theme.empty, theme.accent] }) },
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            { transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, W - KNOB - INSET * 2] }) }] },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2, padding: INSET, justifyContent: 'center' },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
});
