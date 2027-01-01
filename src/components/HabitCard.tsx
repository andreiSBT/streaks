import { Link, router } from "expo-router";
import { useEffect, useRef } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { fromKey, shortDate, weekdayLetter } from "../dates";
import { labelOf, pausedOn } from "../habitOps";
import { locale, t as tr, tn } from "../i18n";
import { enter, exit } from "../motion";
import { success, tap } from "../haptics";
import {
  countOn,
  dayState,
  formatStreak,
  streakOf,
  todayOf,
} from "../schedule";
import type { Habit } from "../store";
import { withAlpha, type Theme } from "../theme";
import { Icon } from "./Icon";
import { ProgressRing } from "./ProgressRing";

type Props = {
  habit: Habit;
  days: string[];
  today: string;
  theme: Theme;
  /** +1 toward today's goal (a plain tick when the goal is 1). */
  onCheck: () => void;
  /** Adds several at once (the quick +5 button on bigger goals). */
  onAddMore: (by: number) => void;
  onDecrement: () => void;
  onToggleSkip: () => void;
  /** Tap on a day dot: done ⇄ not done. */
  onDayPress: (day: string) => void;
  /** Show the last seven days under the habit. */
  showWeek?: boolean;
  style?: StyleProp<ViewStyle>;
};

const CHECK = 42;

/** A quick grow-and-settle on the tick circle: bigger for completing the day, smaller for each count. */
function usePop(done: boolean, count: number) {
  const scale = useSharedValue(1);
  const last = useRef({ done, count });
  useEffect(() => {
    const prev = last.current;
    last.current = { done, count };
    const completed = done && !prev.done;
    const counted = !done && count > prev.count;
    if (!completed && !counted) return;
    scale.set(
      withSequence(
        withTiming(completed ? 1.16 : 1.08, { duration: 110 }),
        withTiming(1, { duration: 180 }),
      ),
    );
  }, [done, count, scale]);
  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
}

export function HabitCard({
  habit,
  days,
  today,
  theme,
  onCheck,
  onAddMore,
  onDecrement,
  onToggleSkip,
  onDayPress,
  showWeek = true,
  style,
}: Props) {
  const t = todayOf(habit, today);
  const { current, best, unit } = streakOf(habit, today);
  const personalBest = current >= 3 && current === best;
  const quit = habit.kind === "quit";
  const counting = t.goal > 1 && !quit;
  const paused = pausedOn(habit, today);
  const dim = (t.rest || t.skipped) && !t.done;
  const pop = usePop(t.done, t.count);
  const amount = habit.unit
    ? `${t.count}/${t.goal} ${habit.unit}`
    : `${t.count}/${t.goal}`;
  // A second, bigger step for goals where single taps would take a while.
  const quick = t.goal >= 50 ? 10 : 5;
  const showQuick = counting && t.goal >= 10 && !t.done && !t.skipped;
  const showTimer = !!habit.timer && !quit && !t.done && !t.skipped;

  const check = () => {
    if (quit) {
      tap();
      onCheck();
      return;
    }
    if (t.done || t.count + 1 < t.goal) tap();
    else success();
    onCheck();
  };

  let status: string;
  if (quit)
    status = t.slipped
      ? tr("Slipped today · tap to undo")
      : tr("{streak} clean", { streak: formatStreak(current, unit) });
  else if (paused && t.skipped)
    status = tr("Paused until {date}", { date: shortDate(habit.pause!.to) });
  else if (t.skipped) status = tr("Skipped today");
  else if (t.week)
    status = tr("{done} of {target} this week", {
      done: t.week.done,
      target: t.week.target,
    });
  else if (t.rest && !t.done) status = tr("Rest day");
  else if (current > 0) status = formatStreak(current, unit);
  else
    status =
      habit.done.length > 0
        ? tr("Start a new streak today")
        : tr("Not started yet");
  const showFlame =
    !quit && !t.skipped && !(t.rest && !t.done) && current > 0 && !t.week;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.card, borderColor: theme.border },
        style,
      ]}
    >
      <View style={styles.header}>
        <Animated.View style={[styles.checkWrap, pop]}>
          {quit ? (
            <Pressable
              onPress={check}
              hitSlop={6}
              accessibilityRole="checkbox"
              aria-checked={!!t.slipped}
              accessibilityLabel={
                t.slipped
                  ? tr("Undo today's slip for {name}", { name: habit.name })
                  : tr("Log a slip today for {name}", { name: habit.name })
              }
              accessibilityHint={tn(current, "{n} day clean", "{n} days clean")}
              style={({ pressed }) => [
                styles.check,
                {
                  borderColor: t.slipped ? theme.danger : habit.color,
                  borderWidth: 2,
                  backgroundColor: t.slipped
                    ? withAlpha(theme.danger, 0.12)
                    : withAlpha(habit.color, 0.1),
                },
                pressed && styles.pressed,
              ]}
            >
              {t.slipped ? (
                <Icon
                  name="x"
                  size={18}
                  color={theme.danger}
                  strokeWidth={2.8}
                />
              ) : (
                <Text maxFontSizeMultiplier={1.3}
                  style={[styles.count, { color: theme.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {current}
                </Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={check}
              onLongPress={() => {
                tap();
                onToggleSkip();
              }}
              delayLongPress={450}
              hitSlop={6}
              accessibilityRole={counting ? "button" : "checkbox"}
              aria-checked={counting ? undefined : t.done}
              accessibilityLabel={
                counting
                  ? tr("{name}: {amount} today. Add one.", {
                      name: habit.name,
                      amount,
                    })
                  : tr("Mark {name} done today", { name: habit.name })
              }
              accessibilityHint={tr("Long press to skip today")}
              style={({ pressed }) => [
                styles.check,
                {
                  borderColor: counting
                    ? "transparent"
                    : t.skipped
                      ? theme.muted
                      : habit.color,
                  borderWidth: counting ? 0 : 2,
                  backgroundColor: t.done
                    ? habit.color
                    : withAlpha(habit.color, dim ? 0.04 : 0.08),
                  opacity: dim ? 0.55 : 1,
                },
                pressed && styles.pressed,
              ]}
            >
              {counting && !t.done && (
                <ProgressRing
                  size={CHECK}
                  stroke={3.5}
                  progress={t.count / t.goal}
                  color={habit.color}
                  track={withAlpha(habit.color, 0.22)}
                />
              )}
              {t.done ? (
                <Icon name="check" size={20} color="#fff" strokeWidth={3} />
              ) : t.skipped ? (
                <Icon
                  name="minus"
                  size={18}
                  color={theme.muted}
                  strokeWidth={2.6}
                />
              ) : counting ? (
                <Text maxFontSizeMultiplier={1.3}
                  style={[
                    styles.count,
                    { color: theme.text },
                    t.count >= 100 && styles.countSmall,
                  ]}
                  numberOfLines={1}
                >
                  {t.count}
                </Text>
              ) : null}
            </Pressable>
          )}
          {counting && t.count > 0 && !t.done && (
            <Pressable
              onPress={() => {
                tap();
                onDecrement();
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={tr("Remove one from {name}", {
                name: habit.name,
              })}
              style={[
                styles.minus,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <Icon
                name="minus"
                size={11}
                color={theme.muted}
                strokeWidth={3}
              />
            </Pressable>
          )}
        </Animated.View>

        <Link
          href={{ pathname: "/habit/[id]", params: { id: habit.id } }}
          asChild
        >
          <Pressable
            style={styles.titleBlock}
            accessibilityRole="link"
            accessibilityLabel={tr("Open {name}", { name: habit.name })}
          >
            <View style={styles.titleText}>
              <Text
                style={[styles.name, { color: theme.text }]}
                numberOfLines={1}
              >
                {labelOf(habit)}
              </Text>
              <View style={styles.metaRow}>
                {/* The flame stays beside its text, which wraps like a sentence; the no-break space keeps each "·" off the start of a line. */}
                <View style={styles.metaLine}>
                  {showFlame && (
                    <Icon name="flame" size={14} color={habit.color} filled />
                  )}
                  <Text
                    style={[
                      styles.meta,
                      styles.metaText,
                      { color: showFlame ? theme.text : theme.muted },
                    ]}
                  >
                    {status}
                    {counting && !t.skipped && (
                      <Text style={{ color: theme.muted }}>
                        {"\u00A0· "}
                        {tr("{amount} today", { amount })}
                      </Text>
                    )}
                    {quit && best > current && (
                      <Text style={{ color: theme.muted }}>
                        {"\u00A0· "}
                        {tr("best {n}", { n: best })}
                      </Text>
                    )}
                    {!(personalBest && !t.skipped) &&
                      best > 0 &&
                      !counting &&
                      !t.week &&
                      !quit && (
                        <Text style={{ color: theme.muted }}>
                          {"\u00A0· "}
                          {tr("best {n}", { n: best })}
                        </Text>
                      )}
                  </Text>
                </View>
                {personalBest && !t.skipped && (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: withAlpha(habit.color, 0.14) },
                    ]}
                  >
                    <Icon
                      name="award"
                      size={12}
                      color={habit.color}
                      strokeWidth={2.4}
                    />
                    <Text maxFontSizeMultiplier={1.3} style={[styles.badgeText, { color: habit.color }]}>
                      {tr("Personal best")}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            {/* The quick buttons sit at the card's edge instead. */}
            {!showQuick && !showTimer && (
              <Icon name="chevron-right" size={20} color={theme.muted} />
            )}
          </Pressable>
        </Link>
        {showQuick && (
          <Pressable
            onPress={() => {
              if (t.count + quick >= t.goal) success();
              else tap();
              onAddMore(quick);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={tr("Add {n} to {name}", {
              n: quick,
              name: habit.name,
            })}
            style={({ pressed }) => [
              styles.quick,
              {
                borderColor: withAlpha(habit.color, 0.5),
                backgroundColor: withAlpha(habit.color, 0.08),
              },
              pressed && styles.pressed,
            ]}
          >
            <Text maxFontSizeMultiplier={1.3} style={[styles.quickText, { color: theme.text }]}>
              +{quick}
            </Text>
          </Pressable>
        )}
        {showTimer && (
          <Pressable
            onPress={() =>
              router.push({ pathname: "/timer/[id]", params: { id: habit.id } })
            }
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={tr("Start a {n}-minute timer for {name}", {
              n: habit.timer!,
              name: habit.name,
            })}
            style={({ pressed }) => [
              styles.quick,
              styles.play,
              {
                borderColor: withAlpha(habit.color, 0.5),
                backgroundColor: withAlpha(habit.color, 0.08),
              },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="play" size={13} color={habit.color} filled />
            <Text maxFontSizeMultiplier={1.3} style={[styles.quickText, { color: theme.text }]}>
              {habit.timer}m
            </Text>
          </Pressable>
        )}
      </View>

      {showWeek && (
        <Animated.View entering={enter} exiting={exit} style={styles.week}>
          {days.map((day) => {
            const state = dayState(habit, day);
            const isToday = day === today;
            const date = fromKey(day);
            const fraction =
              state === "partial"
                ? countOn(habit, day) / Math.max(1, habit.goal ?? 1)
                : 0;
            const bg =
              state === "slipped"
                ? withAlpha(theme.danger, 0.16)
                : state === "done"
                  ? habit.color
                  : state === "partial"
                    ? withAlpha(habit.color, 0.2 + fraction * 0.5)
                    : state === "rest"
                      ? "transparent"
                      : theme.empty;
            return (
              <Pressable
                key={day}
                onPress={() => {
                  tap();
                  onDayPress(day);
                }}
                accessibilityRole="checkbox"
                accessibilityLabel={`${tr("{name} on {date}", { name: habit.name, date: date.toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric" }) })}${state === "skipped" ? tr(", skipped") : state === "rest" ? tr(", rest day") : state === "slipped" ? tr(", slipped") : ""}`}
                aria-checked={quit ? state === "slipped" : state === "done"}
                style={({ pressed }) => [
                  styles.dayCol,
                  pressed && styles.pressed,
                ]}
              >
                <Text
                  style={[
                    styles.dayLetter,
                    { color: isToday ? theme.text : theme.muted },
                  ]}
                >
                  {weekdayLetter(day)}
                </Text>
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: bg },
                    state === "rest" && {
                      borderWidth: 1,
                      borderColor: theme.border,
                      borderStyle: "dashed",
                    },
                    isToday &&
                      state !== "done" && {
                        borderWidth: 2,
                        borderColor: habit.color,
                        borderStyle: "solid",
                      },
                  ]}
                >
                  {state === "skipped" ? (
                    <Icon
                      name="minus"
                      size={14}
                      color={theme.muted}
                      strokeWidth={2.6}
                    />
                  ) : state === "slipped" ? (
                    <Icon
                      name="x"
                      size={14}
                      color={theme.danger}
                      strokeWidth={2.8}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.dayNumber,
                        {
                          color:
                            state === "done"
                              ? "#fff"
                              : isToday
                                ? theme.text
                                : theme.muted,
                          opacity: state === "rest" ? 0.6 : 1,
                        },
                      ]}
                    >
                      {date.getDate()}
                    </Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 16 },
  header: { flexDirection: "row", alignItems: "center", gap: 14 },
  checkWrap: { width: CHECK, height: CHECK },
  check: {
    width: CHECK,
    height: CHECK,
    borderRadius: CHECK / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  count: { fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  countSmall: { fontSize: 12 },
  quick: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 44,
    alignItems: "center",
  },
  play: { flexDirection: "row", alignItems: "center", gap: 4 },
  quickText: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  minus: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { transform: [{ scale: 0.92 }], opacity: 0.85 },
  titleBlock: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  titleText: { flex: 1, gap: 4 },
  name: { fontSize: 17, fontWeight: "600" },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexWrap: "wrap",
  },
  meta: { fontSize: 13, fontWeight: "500" },
  metaLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
    maxWidth: "100%",
  },
  metaText: { flexShrink: 1 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    marginLeft: 2,
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
  week: { flexDirection: "row", justifyContent: "space-between" },
  dayCol: { alignItems: "center", gap: 6, flex: 1 },
  dayLetter: { fontSize: 11, fontWeight: "600" },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  dayNumber: { fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
