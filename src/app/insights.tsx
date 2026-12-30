import { Link, Stack } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarChart, type Bar } from '../components/BarChart';
import { useScreenHeader } from '../components/HomeButton';
import { Icon } from '../components/Icon';
import { RecapSection } from '../components/Recap';
import { Section } from '../components/ui';
import { fromKey, weekdayFullNames } from '../dates';
import { labelOf } from '../habitOps';
import { locale, t, tn } from '../i18n';
import { summarize, weekdayRates, weeklyTrend } from '../insights';
import { completionRate, formatStreak, streakOf } from '../schedule';
import { useStore } from '../store';
import { useLayout, useTheme, type Theme } from '../theme';
import { useToday } from '../useToday';

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`);

function Tile({ value, label, theme }: { value: string; label: string; theme: Theme }) {
  return (
    <View style={[styles.tile, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text style={[styles.tileValue, { color: theme.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.tileLabel, { color: theme.muted }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

export default function InsightsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const today = useToday();
  const { active, settings } = useStore();
  const header = useScreenHeader(theme, t('Insights'));

  // weekStart is a dependency because the week-based numbers read that setting;
  // language, because weekday names and rate labels are in the current language.
  const { weekStart, language } = settings;
  const summary = useMemo(() => summarize(active, today), [active, today, weekStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const trend = useMemo(() => weeklyTrend(active, today, 12), [active, today, weekStart]); // eslint-disable-line react-hooks/exhaustive-deps
  const weekdays = useMemo(() => weekdayRates(active, today, 12), [active, today, weekStart, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(
    () =>
      active
        .map((h) => ({ habit: h, streak: streakOf(h, today), rate: completionRate(h, today) }))
        .sort((a, b) => b.rate.rate - a.rate.rate),
    [active, today, weekStart, language], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (active.length === 0) {
    return (
      <View style={[styles.emptyWrap, { backgroundColor: theme.bg }]}>
        <Stack.Screen options={header} />
        <Icon name="chart" size={32} color={theme.muted} />
        <Text style={[styles.emptyText, { color: theme.muted }]}>{t('Add a habit and check in for a few days to see your insights.')}</Text>
        <Link href="/" style={[styles.link, { color: theme.accent }]}>
          {t('Back to your habits')}
        </Link>
      </View>
    );
  }

  const trendBars: Bar[] = trend.map((w, i) => {
    const date = fromKey(w.week);
    const short = date.toLocaleDateString(locale(), { month: 'short', day: 'numeric' });
    return {
      key: w.week,
      // Label every third week so the axis stays readable.
      label: (trend.length - 1 - i) % 3 === 0 ? short : '',
      value: w.rate,
      detail:
        w.rate === null
          ? t('Week of {date}: no habits due', { date: short })
          : t('Week of {date}: {pct} ({hit} of {due} done)', { date: short, pct: pct(w.rate), hit: w.hit, due: w.due }) +
            (i === trend.length - 1 ? t(' · so far') : ''),
    };
  });

  const withData = weekdays.filter((d) => d.rate !== null && d.due >= 3);
  const bestDay = withData.length ? withData.reduce((a, b) => ((b.rate ?? 0) > (a.rate ?? 0) ? b : a)) : null;
  const fullDays = weekdayFullNames();
  const weekdayBars: Bar[] = weekdays.map((d) => ({
    key: d.label,
    label: d.label,
    value: d.rate,
    detail:
      d.rate === null
        ? t('{day}: no data yet', { day: fullDays[d.weekday] })
        : t('{day}: {pct} ({hit} of {due})', { day: fullDays[d.weekday], pct: pct(d.rate), hit: d.hit, due: d.due }),
  }));

  const thisWeek = trend[trend.length - 1];
  const lastWeek = trend[trend.length - 2];

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32, maxWidth: wide ? 820 : 560 }]}>
      <Stack.Screen options={header} />

      <View style={styles.tiles}>
        <Tile value={pct(summary.averageRate)} label={t('Average completion')} theme={theme} />
        <Tile value={String(summary.totalCheckins)} label={t('Total check-ins')} theme={theme} />
        <Tile
          value={summary.topStreak ? formatStreak(summary.topStreak.current, summary.topStreak.unit) : '—'}
          label={summary.topStreak ? t('Longest streak · {name}', { name: summary.topStreak.name }) : t('Longest current streak')}
          theme={theme}
        />
        <Tile value={String(summary.activeHabits)} label={tn(summary.activeHabits, 'Active habit', 'Active habits')} theme={theme} />
      </View>

      <View style={[styles.charts, wide && styles.chartsWide]}>
        <View style={styles.chartCol}>
          <Section
            title={t('Weekly completion')}
            theme={theme}
            footer={t('Share of due check-ins completed each week ({span}). Hover or tap a bar for details.', {
              span: weekStart === 1 ? t('Monday–Sunday') : t('Sunday–Saturday'),
            })}
          >
            <BarChart
              bars={trendBars}
              theme={theme}
              caption={
                thisWeek.rate !== null && lastWeek?.rate !== null && lastWeek
                  ? t('This week so far: {pct} · last week: {last}', { pct: pct(thisWeek.rate), last: pct(lastWeek.rate) })
                  : t('This week so far: {pct}', { pct: pct(thisWeek.rate) })
              }
            />
          </Section>
        </View>
        <View style={styles.chartCol}>
          <Section
            title={t('By day of week')}
            theme={theme}
            footer={t('Last 12 weeks, for habits with day-based schedules (weekly-target habits have no fixed days).')}
          >
            <BarChart
              bars={weekdayBars}
              theme={theme}
              highlight={bestDay?.label}
              caption={
                bestDay
                  ? t('Most consistent on {days} ({pct})', { days: t('Sundays Mondays Tuesdays Wednesdays Thursdays Fridays Saturdays').split(' ')[bestDay.weekday], pct: pct(bestDay.rate) })
                  : t('Not enough data yet')
              }
            />
          </Section>
        </View>
      </View>

      <RecapSection habits={active} today={today} theme={theme} />

      <Section title={t('By habit')} theme={theme}>
        <View style={[styles.tableHead, { borderBottomColor: theme.border }]}>
          <Text style={[styles.th, styles.thName, { color: theme.muted }]}>{t('Habit')}</Text>
          <Text style={[styles.th, styles.thNum, { color: theme.muted }]}>{t('Streak')}</Text>
          <Text style={[styles.th, styles.thRate, { color: theme.muted }]}>{t('Completion')}</Text>
        </View>
        {rows.map(({ habit, streak, rate }, i) => (
          <Link key={habit.id} href={{ pathname: '/habit/[id]', params: { id: habit.id } }} asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('{name}: streak {streak}, {pct} {period}', { name: habit.name, streak: formatStreak(streak.current, streak.unit), pct: pct(rate.rate), period: rate.label.toLowerCase() })}
              style={StyleSheet.flatten([
                styles.tr,
                i < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
              ])}
            >
              <View style={[styles.thName, styles.nameCell]}>
                <View style={[styles.dot, { backgroundColor: habit.color }]} />
                <Text style={[styles.td, { color: theme.text }]} numberOfLines={1}>
                  {labelOf(habit)}
                </Text>
              </View>
              <Text style={[styles.td, styles.thNum, { color: theme.text }]}>{formatStreak(streak.current, streak.unit)}</Text>
              <View style={[styles.thRate, styles.rateCell]}>
                <View style={[styles.meter, { backgroundColor: theme.empty }]}>
                  <View style={[styles.meterFill, { width: `${Math.round(rate.rate * 100)}%`, backgroundColor: theme.chart }]} />
                </View>
                <Text style={[styles.td, styles.rateText, { color: theme.text }]}>{pct(rate.rate)}</Text>
              </View>
            </Pressable>
          </Link>
        ))}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 24, width: '100%', alignSelf: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', minWidth: 150, borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  tileValue: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  tileLabel: { fontSize: 13, fontWeight: '500' },
  charts: { gap: 24 },
  chartsWide: { flexDirection: 'row' },
  chartCol: { flex: 1 },
  tableHead: { flexDirection: 'row', paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  th: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  thName: { flex: 1 },
  thNum: { width: 76, textAlign: 'right' },
  thRate: { width: 128, paddingLeft: 14 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  nameCell: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  td: { fontSize: 14, fontWeight: '500', fontVariant: ['tabular-nums'] },
  rateCell: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meter: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  meterFill: { height: '100%', borderRadius: 3 },
  rateText: { width: 40, textAlign: 'right' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  emptyText: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  link: { fontSize: 16, fontWeight: '600' },
});
