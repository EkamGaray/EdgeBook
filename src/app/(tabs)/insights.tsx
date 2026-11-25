// Insights (DESIGN.md screen C, visual direction E): the period at a glance,
// then comparisons between groups, recurring mistakes and process vs outcome.
// Numbers first, short captions; every calculation lives in src/stats.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AccountFilter, existingAccount } from '../../components/AccountFilter';
import { NoTradesYet } from '../../components/NoTradesYet';
import { PerformanceOverview } from '../../components/PerformanceOverview';
import { SavedDataNotice } from '../../components/SavedDataNotice';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Card, Screen } from '../../components/ui';
import { Bar, ResultPill } from '../../components/visuals';
import { useTrades } from '../../data/TradesContext';
import type { JournalEntry } from '../../data/journal';
import { inAccount } from '../../data/accounts';
import type { GroupStats } from '../../stats/compare';
import {
  comparisonFields,
  groupTrades,
  nothingRecorded,
  processOutcome,
  recurringMistakes,
  type FieldDefinition,
} from '../../stats/insights';
import {
  TIMEFRAME_LABELS,
  TIMEFRAME_SHORT_LABELS,
  filterByTimeframe,
  localToday,
  sampleSize,
  type Timeframe,
} from '../../stats/performance';
import {
  colors,
  fonts,
  formatPercent,
  formatR,
  radius,
  resultColor,
  spacing,
  text,
} from '../../theme';

const TIMEFRAMES = (Object.keys(TIMEFRAME_SHORT_LABELS) as Timeframe[]).map((value) => ({
  value,
  label: TIMEFRAME_SHORT_LABELS[value],
}));

export default function InsightsScreen() {
  const { journal, accounts } = useTrades();
  // Opens on the last 7 days (the user's choice, 2026-11-05); Home has no period numbers.
  const [timeframe, setTimeframe] = useState<Timeframe>('week');
  // All accounts together unless one is chosen (decision 33).
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const accountId = existingAccount(accounts, chosenAccount);
  const trades = filterByTimeframe(inAccount(journal, accountId), timeframe, localToday());

  if (journal.length === 0) {
    return (
      <Screen>
        <SavedDataNotice />
        <NoTradesYet />
      </Screen>
    );
  }
  return (
    <Screen>
      <SavedDataNotice />
      <AccountFilter accounts={accounts} value={accountId} onChange={setChosenAccount} />
      <SegmentedControl options={TIMEFRAMES} value={timeframe} onChange={setTimeframe} />
      {trades.length === 0 ? (
        <Card style={styles.card}>
          <Text style={text.secondary}>
            No trades in this period ({TIMEFRAME_LABELS[timeframe].toLowerCase()}).
          </Text>
        </Card>
      ) : (
        <>
          <PerformanceOverview trades={trades} timeframe={timeframe} />
          <Compare trades={trades} />
          <Mistakes trades={trades} />
          <ProcessGrid trades={trades} />
          <Text style={[text.caption, styles.footnote]}>
            Win = result above 0R; rates use known results only. These are patterns to look into,
            not proof of cause.
          </Text>
        </>
      )}
    </Screen>
  );
}

// Pick a field (SMT, Pair, …) and compare its groups as rows.
function Compare({ trades }: { trades: JournalEntry[] }) {
  const { setup } = useTrades();
  const fields = comparisonFields(setup.extraFields);
  const [chosen, setField] = useState<FieldDefinition>(fields[0]);
  // A field that is no longer offered falls back to the first one.
  const field = fields.includes(chosen) ? chosen : fields[0];
  return (
    <Card style={styles.card}>
      <Text style={text.label}>COMPARE</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {fields.map((option) => {
          const selected = option === field;
          return (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setField(option)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <FieldGroups trades={trades} field={field} />
      {field.note ? <Text style={text.caption}>{field.note}</Text> : null}
    </Card>
  );
}

// One row per group, or, when no trade has this field yet, how to fill it in.
function FieldGroups({ trades, field }: { trades: JournalEntry[]; field: FieldDefinition }) {
  const groups = groupTrades(trades, field);
  if (nothingRecorded(groups)) {
    return (
      <View style={styles.missing}>
        <Text style={text.heading}>No {inSentence(field.label)} recorded yet</Text>
        <Text style={text.secondary}>
          None of these {trades.length} trades has it, so there is nothing to compare.
        </Text>
        {field.missingHint ? <Text style={text.caption}>{field.missingHint}</Text> : null}
      </View>
    );
  }
  return (
    <View>
      <View style={styles.rowBetween}>
        <Text style={[text.label, styles.grow]}>GROUP · WIN RATE</Text>
        <Text style={text.label}>AVERAGE R</Text>
      </View>
      {groups.map((group, index) => (
        <GroupRow key={group.label} group={group} divider={index > 0} />
      ))}
    </View>
  );
}

// "Key level" -> "key level", but abbreviations stay: "HTF decision", "SMT".
function inSentence(label: string): string {
  const [first, ...rest] = label.split(' ');
  return first === first.toUpperCase() ? label : [first.toLowerCase(), ...rest].join(' ');
}

function GroupRow({ group, divider }: { group: GroupStats; divider: boolean }) {
  const warning = sampleWarning(group.withResult);
  return (
    <View style={[styles.groupRow, divider && styles.divider]}>
      <View style={styles.rowBetween}>
        <Text style={[text.heading, styles.grow]} numberOfLines={1}>
          {group.label}
        </Text>
        <Text style={[styles.value, { color: resultColor(group.averageR) }]}>
          {formatR(group.averageR)}
        </Text>
      </View>
      <View style={styles.rowBetween}>
        <View style={styles.grow}>
          <Bar fraction={group.winRate ?? 0} />
        </View>
        <Text style={styles.percent}>{formatPercent(group.winRate)}</Text>
      </View>
      <Text style={text.caption}>
        {group.trades} {group.trades === 1 ? 'trade' : 'trades'} · {group.withResult} with a result
        {warning ? <Text style={styles.caution}> · {warning}</Text> : null}
      </Text>
    </View>
  );
}

// null when the sample is large enough to compare (20+ trades with a result).
function sampleWarning(count: number): string | null {
  const size = sampleSize(count);
  if (size === 'usable') return null;
  return size === 'too few' ? 'too few to compare' : `${size} sample`;
}

// Mistake types by frequency (DESIGN.md C3). Types overlap, so nothing is summed.
function Mistakes({ trades }: { trades: JournalEntry[] }) {
  const mistakes = recurringMistakes(trades);
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>RECURRING MISTAKES</Text>
        <Text style={text.caption}>
          {mistakes.recorded} recorded · {mistakes.notRecorded} not
        </Text>
      </View>
      {mistakes.groups.length === 0 ? (
        <Text style={text.secondary}>
          {mistakes.recorded === 0
            ? 'No mistakes recorded in this period.'
            : 'Every recorded trade was marked "None".'}
        </Text>
      ) : (
        mistakes.groups.map((m, index) => (
          <View key={m.type} style={[styles.groupRow, index > 0 && styles.divider]}>
            <View style={styles.rowBetween}>
              <Text style={[text.heading, styles.grow]} numberOfLines={1}>
                {m.type}
              </Text>
              <ResultPill r={m.netR} />
            </View>
            <Bar fraction={m.share} />
            <Text style={text.caption}>
              {m.count} of {mistakes.recorded} recorded trades · net R from {m.withResult} with a
              result
              {sampleWarning(m.count) ? (
                <Text style={styles.caution}> · {sampleWarning(m.count)}</Text>
              ) : null}
            </Text>
          </View>
        ))
      )}
      <Text style={text.caption}>
        Types overlap, so don&apos;t add them up. The net R of tagged trades isn&apos;t what the
        mistake cost.
      </Text>
    </Card>
  );
}

const PROCESS_ROWS = [
  { good: true, label: 'Good process' },
  { good: false, label: 'Poor process' },
] as const;

// Process vs outcome as a 2×2 grid (DESIGN.md C5): a good decision can lose
// and a poor one can win. Trades without both judgments are listed below it.
function ProcessGrid({ trades }: { trades: JournalEntry[] }) {
  const { boxes, notAssessed, breakeven, unknownResult } = processOutcome(trades);
  const count = (good: boolean, win: boolean) =>
    boxes.find((b) => b.label === `${good ? 'Good' : 'Poor'} process + ${win ? 'win' : 'loss'}`)
      ?.count ?? 0;
  return (
    <Card style={styles.card}>
      <Text style={text.label}>PROCESS VS OUTCOME</Text>
      <View style={styles.gridHeader}>
        <View style={styles.gridLabelColumn} />
        <Text style={[text.label, styles.gridColumnTitle]}>WIN</Text>
        <Text style={[text.label, styles.gridColumnTitle]}>LOSS</Text>
      </View>
      {PROCESS_ROWS.map((row) => (
        <View key={row.label} style={styles.gridRow}>
          <Text style={[text.caption, styles.gridLabelColumn]}>{row.label}</Text>
          {[true, false].map((win) => (
            <View
              key={String(win)}
              style={styles.gridCell}
              accessibilityLabel={`${row.label}, ${win ? 'win' : 'loss'}: ${count(row.good, win)}`}
            >
              <Text style={text.number}>{count(row.good, win)}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={text.caption}>
        Not in the grid: {notAssessed} process not assessed · {breakeven} breakeven ·{' '}
        {unknownResult} unknown result (these can overlap).
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  grow: { flex: 1, minWidth: 0 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  chips: { gap: spacing.sm },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textSecondary },
  chipTextSelected: { fontFamily: fonts.bold, color: colors.onAccent },
  missing: { gap: spacing.sm },
  groupRow: { gap: spacing.sm, paddingVertical: spacing.md },
  value: { fontFamily: fonts.extrabold, fontSize: 17, fontVariant: ['tabular-nums'] },
  percent: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.text,
    minWidth: 40,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  caution: { color: colors.caution },
  gridHeader: { flexDirection: 'row', gap: spacing.sm },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  gridLabelColumn: { width: 76 },
  gridColumnTitle: { flex: 1, textAlign: 'center' },
  gridCell: {
    flex: 1,
    aspectRatio: 1.4,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footnote: { textAlign: 'center' },
});
