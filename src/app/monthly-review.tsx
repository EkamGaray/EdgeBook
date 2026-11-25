// The monthly review (PRODUCT.md decision 22): an automatic 80/20 for one
// finished month, then one INCREASE and one REDUCE for the next month and an
// optional paragraph. Opened from Review with ?month=YYYY-MM.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ContributorList } from '../components/Contributors';
import { FormField } from '../components/FormField';
import { SavedDataNotice } from '../components/SavedDataNotice';
import { Button, Card, Screen, SectionLabel } from '../components/ui';
import { useTrades } from '../data/TradesContext';
import {
  buildMonthlyReview,
  completedMonths,
  contributorLabel,
  entriesInMonth,
  monthProblem,
  monthSummary,
  nextMonth,
  topNegative,
  topPositive,
  type MonthlyDraft,
} from '../review/monthly';
import { localToday } from '../stats/dates';
import { colors, fonts, formatMonth, formatR, radius, resultColor, spacing, text } from '../theme';

export default function MonthlyReviewScreen() {
  const { month: param } = useLocalSearchParams<{ month?: string }>();
  const { journal, dailyPlans, monthlyReviews, saveMonthlyReview, busy, blocked } = useTrades();
  const today = localToday();
  const month = param ?? completedMonths(today)[0];
  const trades = entriesInMonth(journal, month);
  const positive = topPositive(trades);
  const negative = topNegative(trades, dailyPlans);
  // The 80/20's top lines are the suggested decisions; the trader can change them.
  const [draft, setDraft] = useState<MonthlyDraft>(() => ({
    month,
    increase: positive[0] ? contributorLabel(positive[0]) : '',
    reduce: negative[0] ? contributorLabel(negative[0]) : '',
    paragraph: '',
  }));
  const [problem, setProblem] = useState<string | null>(null);
  const change = <K extends keyof MonthlyDraft>(key: K, value: MonthlyDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setProblem(null);
  };

  const unavailable = monthProblem(month, today, monthlyReviews);
  if (unavailable) {
    return (
      <Screen>
        <Text style={text.heading}>{unavailable}</Text>
        <Button title="Back to Review" onPress={() => router.replace('/review')} />
      </Screen>
    );
  }

  const { withResult, netR } = monthSummary(trades);

  async function save() {
    try {
      const review = buildMonthlyReview(draft, {
        entries: journal,
        plans: dailyPlans,
        reviews: monthlyReviews,
        id: `month-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        now: new Date().toISOString(),
        today: localToday(),
      });
      if (await saveMonthlyReview(review)) router.replace('/review');
      else setProblem('The review was not saved. Your answers are still here; try again.');
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
    }
  }

  return (
    <Screen>
      <Text style={text.display}>{formatMonth(month)}</Text>
      <SavedDataNotice />
      <Text style={text.secondary}>
        {trades.length} {trades.length === 1 ? 'trade' : 'trades'} ·{' '}
        <Text style={{ color: resultColor(netR) }}>{formatR(netR, 1)}</Text> net · {withResult} with
        a result
      </Text>

      <SectionLabel>Most positive R came from</SectionLabel>
      <Card glow style={styles.card}>
        <ContributorList items={positive} empty="No positive groups with recorded results." />
      </Card>

      <SectionLabel>Most avoidable negative R</SectionLabel>
      <Card style={styles.card}>
        <ContributorList items={negative} empty="No negative groups with recorded results." />
        <Text style={text.caption}>
          Groups overlap (a trade with two setups counts for both), so these are rankings, not
          totals. Results on tagged trades aren&apos;t what the mistake cost.
        </Text>
      </Card>

      <SectionLabel>{`Your decisions for ${formatMonth(nextMonth(month))}`}</SectionLabel>
      <Card style={styles.card}>
        <Decision
          title="INCREASE"
          tone="up"
          suggestions={positive.map(contributorLabel)}
          value={draft.increase}
          onChange={(v) => change('increase', v)}
          placeholder="e.g. 4H CRT with SMT in London"
        />
        <Decision
          title="REDUCE"
          tone="down"
          suggestions={negative.map(contributorLabel)}
          value={draft.reduce}
          onChange={(v) => change('reduce', v)}
          placeholder="e.g. FOMO entries"
        />
      </Card>

      <FormField
        label="Month in one paragraph (optional)"
        value={draft.paragraph}
        onChange={(v) => change('paragraph', v)}
        placeholder="What actually happened to you as a trader this month?"
        multiline
      />

      {problem ? (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
      <Button
        title={busy ? 'Saving…' : 'Save monthly review'}
        disabled={busy || blocked}
        onPress={() => void save()}
      />
    </Screen>
  );
}

// One decision: tap a suggestion from the 80/20, or type your own.
function Decision({
  title,
  tone,
  suggestions,
  value,
  onChange,
  placeholder,
}: {
  title: string;
  tone: 'up' | 'down';
  suggestions: string[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.decision}>
      <Text style={[styles.decisionTitle, tone === 'up' ? styles.up : styles.down]}>{title}</Text>
      {suggestions.length > 0 && (
        <View style={styles.chips}>
          {suggestions.map((s) => {
            const on = value === s;
            return (
              <Pressable
                key={s}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                aria-checked={on}
                accessibilityLabel={`${title}: ${s}`}
                onPress={() => onChange(on ? '' : s)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{s}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <FormField
        label={suggestions.length ? 'Or in your own words' : 'In your own words'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  decision: { gap: spacing.sm },
  decisionTitle: { fontFamily: fonts.extrabold, fontSize: 12, letterSpacing: 1 },
  up: { color: colors.positive },
  down: { color: colors.negative },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textSecondary },
  chipTextOn: { fontFamily: fonts.bold, color: colors.onAccent },
  problem: { ...text.body, color: colors.negative },
});
