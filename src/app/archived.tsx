import { Link, Stack } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenHeader } from '../components/HomeButton';
import { Icon } from '../components/Icon';
import { Button } from '../components/ui';
import { labelOf } from '../habitOps';
import { tap } from '../haptics';
import { t, tn } from '../i18n';
import { enter, exit, layout } from '../motion';
import { formatStreak, streakOf } from '../schedule';
import { useStore } from '../store';
import { useTheme } from '../theme';
import { useToday } from '../useToday';

export default function ArchivedScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const { archived, setArchived, remove } = useStore();
  const header = useScreenHeader(theme, t('Archived'));

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
      <Stack.Screen options={header} />

      {archived.length === 0 ? (
        <Animated.View entering={enter} style={styles.empty}>
          <Icon name="archive" size={32} color={theme.muted} />
          <Text style={[styles.emptyText, { color: theme.muted }]}>
            {t('No archived habits. Archive a habit from its page to hide it from your daily list while keeping its history.')}
          </Text>
          <Link href="/" style={[styles.link, { color: theme.accent }]}>
            {t('Back to your habits')}
          </Link>
        </Animated.View>
      ) : (
        <>
          <Text style={[styles.intro, { color: theme.muted }]}>
            {t('Archived habits keep their history but are hidden from your daily list and insights.')}
          </Text>
          {archived.map((habit) => {
            const { best, unit } = streakOf(habit, today);
            return (
              <Animated.View
                key={habit.id}
                entering={enter}
                exiting={exit}
                layout={layout}
                style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
              >
                <Link href={{ pathname: '/habit/[id]', params: { id: habit.id } }} asChild>
                  <Pressable style={styles.info} accessibilityRole="link" accessibilityLabel={t('Open {name}', { name: habit.name })}>
                    <View style={[styles.dot, { backgroundColor: habit.color }]} />
                    <View style={styles.text}>
                      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
                        {labelOf(habit)}
                      </Text>
                      <Text style={[styles.meta, { color: theme.muted }]}>
                        {tn(habit.done.length, '{n} check-in', '{n} check-ins')}
                        {best > 0 ? ` · ${t('best {streak}', { streak: formatStreak(best, unit) })}` : ''}
                      </Text>
                    </View>
                    <Icon name="chevron-right" size={20} color={theme.muted} />
                  </Pressable>
                </Link>
                <View style={styles.buttons}>
                  <Button
                    label={t('Restore')}
                    icon="restore"
                    theme={theme}
                    onPress={() => {
                      tap();
                      setArchived(habit.id, false);
                    }}
                    style={styles.flex}
                  />
                  <Button label={t('Delete')} icon="trash" theme={theme} destructive onPress={() => remove(habit.id)} style={styles.flex} />
                </View>
              </Animated.View>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { fontSize: 14, lineHeight: 20 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  text: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 13 },
  buttons: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 48, paddingHorizontal: 16 },
  emptyText: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  link: { fontSize: 16, fontWeight: '600' },
});
