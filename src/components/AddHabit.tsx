import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { tap } from '../haptics';
import { COLORS } from '../store';
import type { Theme } from '../theme';
import { ColorPicker } from './ColorPicker';
import { Icon } from './Icon';

type Props = {
  theme: Theme;
  /** Colour to preselect, so new habits cycle through the palette. */
  nextColor: string;
  onAdd: (name: string, color: string) => void;
  /** Controlled by the parent so a keyboard shortcut can open it. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** A "New habit" button that expands into a name + colour form. */
export function AddHabit({ theme, nextColor, onAdd, open, onOpenChange }: Props) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(nextColor);
  // Reset the colour each time the form opens (adjusting state during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setColor(nextColor);
  }
  const canAdd = name.trim().length > 0;

  const close = () => {
    onOpenChange(false);
    setName('');
  };

  const submit = () => {
    if (!canAdd) return;
    tap();
    onAdd(name, color);
    close();
  };

  if (!open) {
    return (
      <Pressable
        onPress={() => onOpenChange(true)}
        accessibilityRole="button"
        style={({ pressed }) => [styles.collapsed, { borderColor: theme.border, opacity: pressed ? 0.6 : 1 }]}
      >
        <Icon name="plus" size={18} color={theme.muted} />
        <Text style={[styles.collapsedText, { color: theme.muted }]}>New habit</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.row}>
        <TextInput
          autoFocus
          value={name}
          onChangeText={setName}
          onSubmitEditing={submit}
          placeholder="e.g. Read 10 pages"
          placeholderTextColor={theme.muted}
          returnKeyType="done"
          maxLength={60}
          accessibilityLabel="New habit name"
          style={[styles.input, { color: theme.text, borderColor: theme.border }]}
        />
        <Pressable
          onPress={close}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={[styles.close, { backgroundColor: theme.empty }]}
        >
          <Icon name="x" size={16} color={theme.muted} strokeWidth={2.4} />
        </Pressable>
      </View>
      <View style={styles.footer}>
        <ColorPicker value={color} onChange={setColor} theme={theme} />
        <Pressable
          onPress={submit}
          disabled={!canAdd}
          style={({ pressed }) => [styles.add, { backgroundColor: color, opacity: !canAdd ? 0.4 : pressed ? 0.8 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Add habit"
        >
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Picks the palette colour after the last habit's, so neighbours differ. */
export function colorAfter(lastColor: string | undefined): string {
  if (!lastColor) return COLORS[0];
  return COLORS[(COLORS.indexOf(lastColor) + 1) % COLORS.length];
}

const styles = StyleSheet.create({
  collapsed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 18,
    paddingVertical: 16,
  },
  collapsedText: { fontSize: 16, fontWeight: '600' },
  box: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  add: { borderRadius: 12, paddingHorizontal: 22, paddingVertical: 10 },
  addText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
