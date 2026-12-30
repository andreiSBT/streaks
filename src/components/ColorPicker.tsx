import { Pressable, StyleSheet, View } from 'react-native';

import { tap } from '../haptics';
import { t } from '../i18n';
import { COLORS } from '../store';
import type { Theme } from '../theme';
import { Icon } from './Icon';

const NAMES: Record<string, string> = {
  '#F97316': 'Orange',
  '#EF4444': 'Red',
  '#EC4899': 'Pink',
  '#8B5CF6': 'Purple',
  '#3B82F6': 'Blue',
  '#14B8A6': 'Teal',
  '#22C55E': 'Green',
  '#EAB308': 'Yellow',
};

type Props = { value: string; onChange: (color: string) => void; theme: Theme };

export function ColorPicker({ value, onChange }: Props) {
  return (
    <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel={t('Colour')}>
      {COLORS.map((c) => {
        const selected = c === value;
        return (
          <Pressable
            key={c}
            onPress={() => {
              tap();
              onChange(c);
            }}
            hitSlop={4}
            accessibilityRole="radio"
            accessibilityLabel={NAMES[c] ? t(NAMES[c]) : c}
            aria-checked={selected}
            style={({ pressed }) => [styles.swatch, { backgroundColor: c }, pressed && styles.pressed]}
          >
            {selected && <Icon name="check" size={16} color="#fff" strokeWidth={3} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  swatches: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  swatch: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.88 }] },
});
