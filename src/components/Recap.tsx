import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { tap } from '../haptics';
import { enter } from '../motion';
import { recap, recapText, shiftPeriod, type Period } from '../recap';
import { imageActionLabel, shareText, shareViewImage } from '../shareImage';
import type { Habit } from '../types';
import { withAlpha, type Theme } from '../theme';
import { Icon } from './Icon';
import { Button, Section, Segmented } from './ui';

const KINDS: { value: Period['kind']; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

/** A month or year in numbers, as a card that can be shared or saved as an image. */
export function RecapSection({ habits, today, theme }: { habits: Habit[]; today: string; theme: Theme }) {
  const [period, setPeriod] = useState<Period>({ kind: 'month', anchor: today });
  const [status, setStatus] = useState('');
  const card = useRef<ComponentRef<typeof View>>(null);
  const r = useMemo(() => recap(habits, period, today), [habits, period, today]);
  const atLatest = r.to >= today;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const earlier = recap(habits, shiftPeriod(period, -1), today).hasData;

  const flash = (text: string) => {
    setStatus(text);
    setTimeout(() => setStatus(''), 3000);
  };

  const tiles: { value: string; label: string }[] = [
    { value: String(r.checkins), label: `check-in${r.checkins === 1 ? '' : 's'}` },
    { value: r.rate === null ? '—' : pct(r.rate), label: 'completion' },
    { value: String(r.perfectDays), label: `perfect day${r.perfectDays === 1 ? '' : 's'}` },
    r.cleanDays > 0 ? { value: String(r.cleanDays), label: 'clean days' } : { value: String(r.notes), label: `note${r.notes === 1 ? '' : 's'}` },
  ];

  return (
    <Section title="Recap" theme={theme} footer="Perfect days are days you did everything that was due. Share it, or save it as an image.">
      <View style={styles.padded}>
        <View style={styles.nav}>
          <Segmented
            options={KINDS}
            value={period.kind}
            onChange={(kind) => {
              tap();
              setPeriod({ kind, anchor: today });
            }}
            theme={theme}
          />
          <View style={styles.arrows}>
            <Pressable
              onPress={() => setPeriod((p) => shiftPeriod(p, -1))}
              disabled={!earlier}
              accessibilityRole="button"
              accessibilityLabel={`Previous ${period.kind}`}
              style={[styles.arrow, { borderColor: theme.border, opacity: earlier ? 1 : 0.35 }]}
            >
              <Icon name="chevron-left" size={16} color={theme.text} />
            </Pressable>
            <Pressable
              onPress={() => setPeriod((p) => shiftPeriod(p, 1))}
              disabled={atLatest}
              accessibilityRole="button"
              accessibilityLabel={`Next ${period.kind}`}
              style={[styles.arrow, { borderColor: theme.border, opacity: atLatest ? 0.35 : 1 }]}
            >
              <Icon name="chevron-right" size={16} color={theme.text} />
            </Pressable>
          </View>
        </View>

        {/* collapsable={false} keeps the view real on Android so it can be captured. */}
        <Animated.View key={r.title} entering={enter}>
          <View ref={card} collapsable={false} style={[styles.card, { backgroundColor: theme.dark ? '#1F1A17' : '#FFF7ED', borderColor: withAlpha(theme.accent, 0.35) }]}>
            <View style={styles.cardHead}>
              <Icon name="flame" size={20} color={theme.accent} filled />
              <Text style={[styles.brand, { color: theme.accent }]}>STREAKS</Text>
            </View>
            <Text style={[styles.cardTitle, { color: theme.text }]}>{r.title}</Text>
            {r.hasData ? (
              <>
                <View style={styles.grid}>
                  {tiles.map((t) => (
                    <View key={t.label} style={styles.tile}>
                      <Text style={[styles.value, { color: theme.text }]}>{t.value}</Text>
                      <Text style={[styles.label, { color: theme.muted }]}>{t.label}</Text>
                    </View>
                  ))}
                </View>
                {r.top && (
                  <View style={[styles.top, { borderTopColor: withAlpha(theme.accent, 0.25) }]}>
                    <View style={[styles.dot, { backgroundColor: r.top.color }]} />
                    <Text style={[styles.topText, { color: theme.text }]} numberOfLines={1}>
                      Most consistent: {r.top.name} · {pct(r.top.rate)}
                    </Text>
                  </View>
                )}
              </>
            ) : (
              <Text style={[styles.label, { color: theme.muted }]}>No habits yet in this {period.kind}.</Text>
            )}
          </View>
        </Animated.View>

        <View style={styles.actions}>
          <Button
            label="Share"
            icon="share"
            theme={theme}
            disabled={!r.hasData}
            style={styles.flex}
            onPress={() =>
              shareText(recapText(r))
                .then((how) => how === 'copied' && flash('Copied to the clipboard.'))
                .catch(() => flash("Couldn't share."))
            }
          />
          <Button
            label={imageActionLabel}
            icon="download"
            theme={theme}
            disabled={!r.hasData}
            style={styles.flex}
            onPress={() =>
              card.current &&
              shareViewImage(card.current, `streaks-${r.title.replace(/\s+/g, '-').toLowerCase()}`)
                .then((how) => how === 'unavailable' && flash("Sharing isn't available on this device."))
                .catch(() => flash("Couldn't create the image."))
            }
          />
        </View>
        {status ? <Animated.Text entering={enter} style={[styles.status, { color: theme.muted }]}>{status}</Animated.Text> : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  padded: { padding: 14, gap: 14 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  arrows: { flexDirection: 'row', gap: 8 },
  arrow: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brand: { fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  cardTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  tile: { width: '50%', gap: 2 },
  value: { fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  label: { fontSize: 13, fontWeight: '600' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, paddingTop: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  topText: { fontSize: 14, fontWeight: '600', flex: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  status: { fontSize: 13, textAlign: 'center' },
});
