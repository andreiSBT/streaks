import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { withAlpha, type Theme } from '../theme';

export type Bar = {
  key: string;
  /** Axis label (blank to hide on crowded axes). */
  label: string;
  /** 0–1, or null when there's no data for this bar. */
  value: number | null;
  /** Full description for the tooltip and screen readers. */
  detail: string;
};

type Props = {
  bars: Bar[];
  theme: Theme;
  height?: number;
  /** Bar to emphasise (others are drawn lighter). */
  highlight?: string;
  /** Shown when nothing is hovered or selected. */
  caption: string;
};

const GRID = [1, 0.5, 0];
const AXIS_W = 34;

/**
 * Single-series percentage bar chart: one hue, thin rounded bars on a shared
 * 0–100% axis, values on hover or tap (and in each bar's accessibility label).
 */
export function BarChart({ bars, theme, height = 140, highlight, caption }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const current = bars.find((b) => b.key === active);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.caption, { color: current ? theme.text : theme.muted }]} numberOfLines={1} accessibilityLiveRegion="polite">
        {current ? current.detail : caption}
      </Text>
      <View style={styles.chart}>
        <View style={[styles.axis, { height }]}>
          {GRID.map((g) => (
            <Text key={g} style={[styles.axisLabel, { color: theme.muted, top: (1 - g) * height - 7 }]}>
              {g === 0 ? '0' : `${g * 100}%`}
            </Text>
          ))}
        </View>
        <View style={[styles.plot, { height }]}>
          {GRID.map((g) => (
            <View
              key={g}
              style={[
                styles.gridline,
                { top: (1 - g) * height, backgroundColor: g === 0 ? theme.muted : theme.border, opacity: g === 0 ? 0.5 : 1 },
              ]}
            />
          ))}
          <View style={styles.bars}>
            {bars.map((b) => {
              const dimmed = (highlight && b.key !== highlight) || (active && b.key !== active);
              return (
                <Pressable
                  key={b.key}
                  onPress={() => setActive((a) => (a === b.key ? null : b.key))}
                  onHoverIn={() => setActive(b.key)}
                  onHoverOut={() => setActive((a) => (a === b.key ? null : a))}
                  accessibilityLabel={b.detail}
                  style={styles.column}
                >
                  {b.value !== null && (
                    <View
                      style={[
                        styles.bar,
                        {
                          height: Math.max(3, b.value * height),
                          backgroundColor: dimmed ? withAlpha(theme.chart, 0.45) : theme.chart,
                        },
                      ]}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      <View style={[styles.labels, { marginLeft: AXIS_W }]}>
        {bars.map((b) => (
          // Each label is centred on its bar and may overhang into blank neighbours.
          <View key={b.key} style={styles.labelCell}>
            <Text style={[styles.xLabel, { color: b.key === active ? theme.text : theme.muted }]}>{b.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 14, gap: 10 },
  caption: { fontSize: 13, fontWeight: '600', minHeight: 18 },
  chart: { flexDirection: 'row' },
  axis: { width: AXIS_W },
  axisLabel: { position: 'absolute', right: 6, fontSize: 10, fontWeight: '500', fontVariant: ['tabular-nums'] },
  plot: { flex: 1 },
  gridline: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  bars: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  column: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', maxWidth: 28, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  labels: { flexDirection: 'row', gap: 2, height: 14 },
  labelCell: { flex: 1, alignItems: 'center', overflow: 'visible' },
  xLabel: { position: 'absolute', width: 64, textAlign: 'center', fontSize: 10, fontWeight: '500' },
});
