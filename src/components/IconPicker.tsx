import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tap } from '../haptics';
import { t } from '../i18n';
import { withAlpha, type Theme } from '../theme';
import { Icon } from './Icon';

export const ICONS = ['💧', '📚', '🏃', '🧘', '💪', '🥗', '😴', '🦷', '💊', '✍️', '🎸', '🧹', '🚶', '🚴', '🍎', '☕', '🚭', '📵', '🧠', '🙏', '🌱', '💰', '🐶', '🎨'];

type Props = { value?: string; onChange: (icon: string | undefined) => void; color: string; theme: Theme };

/** An optional emoji for a habit: a wrapping grid, with "none" first. */
export function IconPicker({ value, onChange, color, theme }: Props) {
  const pick = (icon: string | undefined) => {
    tap();
    onChange(icon);
  };
  const ring = (on: boolean) => (on ? { borderColor: color, backgroundColor: withAlpha(color, 0.12) } : { borderColor: 'transparent' });

  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('Icon')}>
      <Pressable
        onPress={() => pick(undefined)}
        accessibilityRole="radio"
        accessibilityLabel={t('No icon')}
        aria-checked={!value}
        style={({ pressed }) => [styles.cell, ring(!value), { opacity: pressed ? 0.6 : 1 }]}
      >
        <Icon name="x" size={16} color={theme.muted} strokeWidth={2.4} />
      </Pressable>
      {ICONS.map((icon) => (
        <Pressable
          key={icon}
          onPress={() => pick(icon)}
          accessibilityRole="radio"
          accessibilityLabel={icon}
          aria-checked={value === icon}
          style={({ pressed }) => [styles.cell, ring(value === icon), { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text style={styles.emoji}>{icon}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: 40, height: 40, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 20 },
});
