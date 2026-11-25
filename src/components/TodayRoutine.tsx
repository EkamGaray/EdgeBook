// "Today's routine" at the top of the Playbook tab (PRODUCT.md decisions 18,
// 19, 24 and 26): the bias steps (Monthly, Weekly, Daily) ticked per watched
// pair, and the Context steps ticked once a day for all pairs.
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from './ui';
import { useTrades } from '../data/TradesContext';
import { useToday } from '../data/useToday';
import {
  PLAYBOOK_GROUPS,
  isChecked,
  isSharedGroup,
  itemsIn,
  type PlaybookGroup,
} from '../review/checklist';
import { isUntouchedExampleRoutine } from '../data/onboarding';
import { localToday } from '../stats/performance';
import { colors, fonts, radius, spacing, text } from '../theme';

const CHART_GROUPS = PLAYBOOK_GROUPS.filter(({ group }) => !isSharedGroup(group));
const SHARED_GROUPS = PLAYBOOK_GROUPS.filter(({ group }) => isSharedGroup(group));
const PERIOD_NAMES: Record<PlaybookGroup, string> = {
  monthly: 'this month',
  weekly: 'this week',
  daily: 'today',
  context: 'today',
};

// Step 1 per pair (tap a pair to switch), step 2 shared. Without watched
// pairs, step 1 asks for one on Home.
export function TodayRoutine() {
  const { watchedPairs, checklistItems, appData } = useTrades();
  const [chosen, setChosen] = useState<string | null>(null);
  const pair = watchedPairs.find((p) => p === chosen) ?? watchedPairs[0] ?? null;
  const hasChartSteps = CHART_GROUPS.some(({ group }) => itemsIn(checklistItems, group).length);
  const hasContextSteps = SHARED_GROUPS.some(({ group }) => itemsIn(checklistItems, group).length);
  if (!hasChartSteps && !hasContextSteps) {
    return (
      <Card glow style={styles.card}>
        <Text style={text.label}>TODAY’S ROUTINE</Text>
        <Text style={text.heading}>No routine yet</Text>
        <Text style={text.secondary}>
          Add the steps you go through before trading: your bias steps per pair (monthly, weekly,
          daily) and the context you check once a day, like news.
        </Text>
        <Button title="Add your routine steps" onPress={() => router.push('/settings')} />
      </Card>
    );
  }
  return (
    <Card glow style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>TODAY’S ROUTINE</Text>
        {isUntouchedExampleRoutine(appData) && <Text style={styles.badge}>EXAMPLE</Text>}
      </View>
      {hasChartSteps &&
        (pair === null ? (
          <Text style={text.secondary}>
            Add the pairs you watch on Home to tick the bias steps for each pair.
          </Text>
        ) : (
          <>
            {watchedPairs.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pairs}
              >
                {watchedPairs.map((p) => {
                  const on = p === pair;
                  return (
                    <Pressable
                      key={p}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      onPress={() => setChosen(p)}
                      style={[styles.pair, on && styles.pairOn]}
                    >
                      <Text style={[styles.pairText, on && styles.pairTextOn]}>{p}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            <PlaybookSteps
              groups={CHART_GROUPS}
              editLink={!hasContextSteps}
              pair={pair}
              title={`1 · DIRECTIONAL BIAS · ${pair}`}
              first
            />
          </>
        ))}
      <PlaybookSteps
        groups={SHARED_GROUPS}
        pair={null}
        title="2 · CONTEXT · ALL PAIRS"
        first={!hasChartSteps}
      />
    </Card>
  );
}

// Playbook groups with tick boxes. A group that is done for its period folds
// into one line; tap it to see the steps again.
function PlaybookSteps({
  groups,
  pair,
  title,
  first = false,
  editLink = true,
}: {
  groups: typeof PLAYBOOK_GROUPS;
  pair: string | null;
  title: string;
  first?: boolean; // the first thing on its card: no divider above
  editLink?: boolean; // only the last list on a card links to the editor
}) {
  const { checklistItems, checklistDays, toggleChecklist, blocked, busy } = useTrades();
  const today = useToday();
  const [opened, setOpened] = useState<PlaybookGroup[]>([]);
  const items = groups.flatMap(({ group }) => itemsIn(checklistItems, group));
  if (items.length === 0) return null;
  const done = items.filter((item) => isChecked(checklistDays, item, today, pair)).length;
  const disabled = blocked || busy;
  return (
    <View style={[styles.steps, !first && styles.divided]}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>{title}</Text>
        <Text style={text.caption}>
          {done} of {items.length}
        </Text>
      </View>
      {groups.map(({ group, label, resets }) => {
        const inGroup = itemsIn(checklistItems, group);
        if (inGroup.length === 0) return null;
        const ticked = inGroup.filter((item) => isChecked(checklistDays, item, today, pair));
        const folded = ticked.length === inGroup.length && !opened.includes(group);
        return (
          <View key={group} style={styles.group}>
            {groups.length > 1 && (
              <View style={styles.rowBetween}>
                <Text style={styles.groupLabel}>
                  {label.toUpperCase()} · RESETS {resets.toUpperCase()}
                </Text>
                <Text style={text.caption}>
                  {ticked.length}/{inGroup.length}
                </Text>
              </View>
            )}
            {folded ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${label} steps done; show them`}
                onPress={() => setOpened([...opened, group])}
                style={styles.checkRow}
              >
                <View style={[styles.box, styles.boxOn]}>
                  <Check size={14} strokeWidth={3} color={colors.onAccent} />
                </View>
                <Text style={[text.body, styles.grow, styles.checkedText]}>
                  {label} done {PERIOD_NAMES[group]}
                </Text>
              </Pressable>
            ) : (
              inGroup.map((item) => {
                const on = ticked.includes(item);
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on, disabled }}
                    aria-checked={on}
                    disabled={disabled}
                    // The date is read at the moment of the tap, so a screen left
                    // open overnight never changes an earlier period.
                    onPress={() => void toggleChecklist(localToday(), item, pair)}
                    style={styles.checkRow}
                  >
                    <View style={[styles.box, on && styles.boxOn]}>
                      {on && <Check size={14} strokeWidth={3} color={colors.onAccent} />}
                    </View>
                    <Text style={[text.body, styles.grow, on && styles.checkedText]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        );
      })}
      {editLink && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings')}
          hitSlop={8}
          style={styles.edit}
        >
          <Text style={text.caption}>Edit Playbook steps</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  badge: {
    fontFamily: fonts.extrabold,
    fontSize: 9,
    letterSpacing: 0.6,
    color: colors.caution,
    borderWidth: 1,
    borderColor: colors.caution,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  pairs: { gap: spacing.sm },
  pair: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  pairOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  pairText: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
  pairTextOn: { color: colors.onAccent },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  grow: { flex: 1, minWidth: 0 },
  steps: { gap: spacing.xs },
  divided: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkedText: { color: colors.textMuted },
  edit: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  group: { gap: spacing.xs, paddingTop: spacing.sm },
  groupLabel: { ...text.label, fontSize: 10 },
});
