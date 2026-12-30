import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { t } from '../i18n';
import { enter, exit, layout } from '../motion';
import { withAlpha, type Theme } from '../theme';
import { Icon, type IconName } from './Icon';

/** Pressable state, plus `hovered`, which react-native-web adds on the web. */
export type PressState = PressableStateCallbackType & { hovered?: boolean };

export function Section({ title, theme, children, footer }: { title: string; theme: Theme; children: ReactNode; footer?: string }) {
  return (
    // Sections glide to their new place, and grow or shrink smoothly, when rows come and go.
    <Animated.View style={styles.section} layout={layout} entering={enter} exiting={exit}>
      <Text style={[styles.sectionTitle, { color: theme.muted }]}>{title.toUpperCase()}</Text>
      <Animated.View layout={layout} style={[styles.sectionBody, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {children}
      </Animated.View>
      {footer ? <Text style={[styles.footer, { color: theme.muted }]}>{footer}</Text> : null}
    </Animated.View>
  );
}

export function Row({ label, theme, children, last }: { label: string; theme: Theme; children?: ReactNode; last?: boolean }) {
  return (
    <Animated.View
      entering={enter}
      exiting={exit}
      layout={layout}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }]}
    >
      <Text style={[styles.rowLabel, { color: theme.text }]}>{label}</Text>
      <View style={styles.rowRight}>{children}</View>
    </Animated.View>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  theme: Theme;
  tone?: 'default' | 'primary' | 'danger';
  disabled?: boolean;
  icon?: IconName;
  /** Outline button in the danger colour, for destructive actions that still need a confirm step. */
  destructive?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, theme, tone = 'default', disabled, icon, destructive, style }: ButtonProps) {
  const filled = tone !== 'default';
  const fg = filled ? '#fff' : destructive ? theme.danger : theme.text;
  const bg = tone === 'primary' ? theme.accent : tone === 'danger' ? theme.danger : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed, hovered }: PressState) => [
        styles.button,
        {
          backgroundColor: !filled && hovered && !disabled ? withAlpha(theme.text, 0.05) : bg,
          borderColor: filled ? bg : theme.border,
          opacity: disabled ? 0.4 : pressed ? 0.7 : filled && hovered ? 0.9 : 1,
        },
        pressed && !disabled && styles.pressed,
        style,
      ]}
    >
      {icon && <Icon name={icon} size={17} color={fg} />}
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** A row of choices with a highlight that slides to the selected one. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  theme,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  theme: Theme;
}) {
  const [frames, setFrames] = useState<Partial<Record<T, { x: number; width: number }>>>({});
  const frame = frames[value];
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    if (!frame) return;
    // Jump into place the first time, then slide.
    if (!placed.current) {
      x.set(frame.x);
      width.set(frame.width);
      placed.current = true;
      return;
    }
    const timing = { duration: 220, easing: Easing.out(Easing.cubic) };
    x.set(withTiming(frame.x, timing));
    width.set(withTiming(frame.width, timing));
  }, [frame, x, width]);

  const thumb = useAnimatedStyle(() => ({ width: width.get(), transform: [{ translateX: x.get() }] }));

  return (
    <View style={[styles.segmented, { backgroundColor: theme.empty }]}>
      {frame && <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: theme.card }, thumb]} />}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            onLayout={(e) => {
              const { x: ox, width: ow } = e.nativeEvent.layout;
              setFrames((f) => (f[o.value]?.x === ox && f[o.value]?.width === ow ? f : { ...f, [o.value]: { x: ox, width: ow } }));
            }}
            accessibilityRole="radio"
            aria-checked={active}
            // Until measured, the selected segment draws its own background.
            style={[styles.segment, active && !frame && { backgroundColor: theme.card }]}
          >
            <Text style={[styles.segmentText, { color: active ? theme.text : theme.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** − value + control for small whole numbers. */
export function Stepper({
  value,
  onChange,
  min,
  max,
  theme,
  format = String,
  label,
  step = (v, dir) => v + dir,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  theme: Theme;
  format?: (v: number) => string;
  label: string;
  /** The next value up (dir 1) or down (dir −1); default ±1. */
  step?: (v: number, dir: 1 | -1) => number;
}) {
  return (
    <View style={styles.stepper} accessibilityLabel={label}>
      <Pressable
        onPress={() => onChange(Math.max(min, step(value, -1)))}
        disabled={value <= min}
        accessibilityRole="button"
        accessibilityLabel={t('Decrease {label}', { label })}
        hitSlop={6}
        style={({ pressed }) => [styles.stepButton, { borderColor: theme.border, opacity: value <= min ? 0.35 : pressed ? 0.6 : 1 }]}
      >
        <Icon name="minus" size={16} color={theme.text} />
      </Pressable>
      <Text style={[styles.stepValue, { color: theme.text }]}>{format(value)}</Text>
      <Pressable
        onPress={() => onChange(Math.min(max, step(value, 1)))}
        disabled={value >= max}
        accessibilityRole="button"
        accessibilityLabel={t('Increase {label}', { label })}
        hitSlop={6}
        style={({ pressed }) => [styles.stepButton, { borderColor: theme.border, opacity: value >= max ? 0.35 : pressed ? 0.6 : 1 }]}
      >
        <Icon name="plus" size={16} color={theme.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  sectionTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, paddingHorizontal: 4 },
  sectionBody: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  footer: { fontSize: 13, lineHeight: 18, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 12, gap: 12, minHeight: 52 },
  rowLabel: { fontSize: 16, flexShrink: 1 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  pressed: { transform: [{ scale: 0.98 }] },
  buttonText: { fontSize: 15, fontWeight: '600' },
  segmented: { flexDirection: 'row', borderRadius: 10, padding: 3 },
  segment: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  thumb: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: 14, fontWeight: '600' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepButton: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 72, textAlign: 'center', fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
