// Review (DESIGN.md screen D): the current focus, the weeks waiting for a
// review, and the history of completed reviews with the rules they set.
import { router } from 'expo-router';
import {
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RuleCard, describeAdherence } from '../../components/RuleCard';
import { WeekNumbers } from '../../components/WeekNumbers';
import { SavedDataNotice } from '../../components/SavedDataNotice';
import { Card, Screen, SectionLabel } from '../../components/ui';
import { ResultPill } from '../../components/visuals';
import { useTrades } from '../../data/TradesContext';
import { summarizeAdherence } from '../../review/adherence';
import { CANDLE_LABELS, WEEKDAY_LABELS, predictionOf, type PairWeek } from '../../review/audit';
import {
  completedMonths,
  entriesInMonth,
  monthlyReviewFor,
  type MonthlyReview,
} from '../../review/monthly';
import { ContributorList } from '../../components/Contributors';
import { localToday, weekEndOf } from '../../stats/dates';
import {
  completedWeekStarts,
  currentRule,
  entriesInWeek,
  reviewForWeek,
  REVIEWABLE_WEEKS,
  ruleStatus,
  type ImprovementRule,
  type WeeklyReview,
} from '../../review/weekly';
import { colors, fonts, formatMonth, formatWeekRange, radius, spacing, text } from '../../theme';

export default function ReviewScreen() {
  const { journal, reviews, rules, adherence } = useTrades();
  const today = localToday();
  const focus = currentRule(rules, today);
  const weeks = completedWeekStarts(today, REVIEWABLE_WEEKS);
  const [lastWeek, ...earlierWeeks] = weeks;
  const lastWeekReviewed = reviewForWeek(reviews, lastWeek) !== null;
  const history = [...reviews].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const openEarlier = earlierWeeks.filter(
    (week) => !reviewForWeek(reviews, week) && entriesInWeek(journal, week).length > 0,
  );

  return (
    <Screen>
      <SavedDataNotice />

      {focus ? (
        <RuleCard
          rule={focus}
          status={ruleStatus(focus, today)}
          adherence={summarizeAdherence(focus, journal, adherence)}
        />
      ) : (
        <Card style={styles.card}>
          <Text style={text.label}>THIS WEEK&apos;S FOCUS</Text>
          <Text style={text.secondary}>
            No rule yet. Review a week to choose one thing to work on next.
          </Text>
        </Card>
      )}

      <SectionLabel>To review</SectionLabel>
      <Card style={styles.card}>
        <WeekRow
          week={lastWeek}
          title="Last week"
          trades={entriesInWeek(journal, lastWeek).length}
          reviewed={lastWeekReviewed}
        />
        {openEarlier.map((week) => (
          <WeekRow
            key={week}
            week={week}
            trades={entriesInWeek(journal, week).length}
            reviewed={false}
            divider
          />
        ))}
      </Card>

      <MonthlySection />

      <SectionLabel>History</SectionLabel>
      {history.length === 0 ? (
        <Text style={text.secondary}>Completed reviews will appear here.</Text>
      ) : (
        history.map((review) => (
          <HistoryItem
            key={review.id}
            review={review}
            rule={rules.find((r) => r.id === review.nextRuleId) ?? null}
            today={today}
          />
        ))
      )}
    </Screen>
  );
}

// The weekly candles (one per pair, decision 24) and the discipline audit as
// saved (decision 21); nothing for reviews made before they existed.
function SavedAudit({ review }: { review: WeeklyReview }) {
  const breaks = review.audit.filter((a) => a.answer !== null && a.answer !== a.goodAnswer);
  const answered = review.audit.filter((a) => a.answer !== null).length;
  return (
    <>
      {review.candles.map((c) => (
        <Text key={c.pair} style={text.caption}>
          {describeCandle(c)}
        </Text>
      ))}
      {answered > 0 && (
        <Text style={text.caption}>
          Discipline: {breaks.length} {breaks.length === 1 ? 'break' : 'breaks'} in {answered}{' '}
          answers{breaks.length ? ` (${breaks.map((b) => b.label).join(', ')})` : ''}
        </Text>
      )}
      {review.againstBias !== null && (
        <Text style={text.caption}>
          {review.againstBias} against daily bias · {review.keptNoTradeDays ?? 0} kept no-trade days
        </Text>
      )}
    </>
  );
}

// "EURUSD candle: Bullish expansion · high Thu · predicted ✓".
function describeCandle(c: PairWeek): string {
  const prediction = predictionOf(c.weekBias, c.candle);
  return [
    `${c.pair} candle: ${c.candle ? CANDLE_LABELS[c.candle] : 'not marked'}`,
    c.highDay && `high ${WEEKDAY_LABELS[c.highDay]}`,
    c.lowDay && `low ${WEEKDAY_LABELS[c.lowDay]}`,
    prediction === 'predicted' ? 'predicted ✓' : prediction === 'missed' ? 'not expected' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// The monthly review (decision 22): last month and earlier unreviewed months
// with trades, then the completed monthly reviews.
function MonthlySection() {
  const { journal, monthlyReviews } = useTrades();
  const today = localToday();
  const [lastMonth, ...earlier] = completedMonths(today);
  const open = earlier.filter(
    (month) =>
      !monthlyReviewFor(monthlyReviews, month) && entriesInMonth(journal, month).length > 0,
  );
  const history = [...monthlyReviews].sort((a, b) => b.month.localeCompare(a.month));
  return (
    <>
      <SectionLabel>Monthly review</SectionLabel>
      <Card style={styles.card}>
        {[lastMonth, ...open].map((month, index) => {
          const reviewed = monthlyReviewFor(monthlyReviews, month) !== null;
          return (
            <Pressable
              key={month}
              accessibilityRole="button"
              accessibilityLabel={`${reviewed ? 'Reviewed' : 'Review'} ${formatMonth(month)}`}
              disabled={reviewed}
              onPress={() => router.push({ pathname: '/monthly-review', params: { month } })}
              style={[styles.weekRow, index > 0 && styles.divider]}
            >
              <View style={[styles.weekIcon, !reviewed && styles.weekIconOpen]}>
                {reviewed ? (
                  <Check size={18} strokeWidth={2.4} color={colors.textMuted} />
                ) : (
                  <CalendarRange size={18} strokeWidth={1.9} color={colors.onAccent} />
                )}
              </View>
              <View style={styles.grow}>
                <Text style={text.heading}>{formatMonth(month)}</Text>
                <Text style={text.caption}>
                  {countLabel(entriesInMonth(journal, month).length)}
                  {reviewed ? ' · reviewed' : ''}
                </Text>
              </View>
              {!reviewed && <ChevronRight size={18} color={colors.textMuted} />}
            </Pressable>
          );
        })}
      </Card>
      {history.map((review) => (
        <MonthlyHistoryItem key={review.id} review={review} />
      ))}
    </>
  );
}

function MonthlyHistoryItem({ review }: { review: MonthlyReview }) {
  const [open, setOpen] = useState(false);
  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Monthly review of ${formatMonth(review.month)}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.historyHeader}
      >
        <Text style={[text.heading, styles.grow]}>{formatMonth(review.month)}</Text>
        <ResultPill r={review.netR} />
        {open ? (
          <ChevronUp size={18} color={colors.textMuted} />
        ) : (
          <ChevronDown size={18} color={colors.textMuted} />
        )}
      </Pressable>
      {review.increase ? (
        <Text style={text.secondary}>
          <Text style={styles.increase}>INCREASE </Text>
          {review.increase}
        </Text>
      ) : null}
      {review.reduce ? (
        <Text style={text.secondary}>
          <Text style={styles.reduce}>REDUCE </Text>
          {review.reduce}
        </Text>
      ) : null}
      {open && (
        <>
          <Text style={text.label}>MOST POSITIVE R (AS SAVED)</Text>
          <ContributorList items={review.positive} empty="None." />
          <Text style={text.label}>MOST AVOIDABLE NEGATIVE R</Text>
          <ContributorList items={review.negative} empty="None." />
          {review.paragraph ? <Text style={text.body}>{review.paragraph}</Text> : null}
        </>
      )}
    </Card>
  );
}

// One finished week: open it for a review, or a check mark once reviewed.
function WeekRow({
  week,
  title,
  trades,
  reviewed,
  divider = false,
}: {
  week: string;
  title?: string;
  trades: number;
  reviewed: boolean;
  divider?: boolean;
}) {
  const range = formatWeekRange(week, weekEndOf(week));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${reviewed ? 'Reviewed' : 'Review'} ${range}`}
      disabled={reviewed}
      onPress={() => router.push({ pathname: '/weekly-review', params: { week } })}
      style={[styles.weekRow, divider && styles.divider]}
    >
      <View style={[styles.weekIcon, !reviewed && styles.weekIconOpen]}>
        {reviewed ? (
          <Check size={18} strokeWidth={2.4} color={colors.textMuted} />
        ) : (
          <ClipboardCheck size={18} strokeWidth={1.9} color={colors.onAccent} />
        )}
      </View>
      <View style={styles.grow}>
        <Text style={text.heading}>{title ?? range}</Text>
        <Text style={text.caption}>
          {title ? `${range} · ` : ''}
          {countLabel(trades)}
          {reviewed ? ' · reviewed' : ''}
        </Text>
      </View>
      {!reviewed && <ChevronRight size={18} color={colors.textMuted} />}
    </Pressable>
  );
}

// A past review: a short line when closed; opened, everything that was saved
// (the week's snapshot, the full rule with its dates, and the notes).
function HistoryItem({
  review,
  rule,
  today,
}: {
  review: WeeklyReview;
  rule: ImprovementRule | null;
  today: string;
}) {
  const { journal, adherence } = useTrades();
  const [open, setOpen] = useState(false);
  const { summary } = review;
  const range = formatWeekRange(review.weekStart, review.weekEnd);
  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Review of ${range}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.historyHeader}
      >
        <Text style={[text.heading, styles.grow]}>{range}</Text>
        <ResultPill r={summary.netR} />
        {open ? (
          <ChevronUp size={18} color={colors.textMuted} />
        ) : (
          <ChevronDown size={18} color={colors.textMuted} />
        )}
      </Pressable>
      <Text style={text.secondary}>Focus: {review.focus}</Text>
      {open && (
        <>
          <Text style={text.label}>THE WEEK (AS SAVED)</Text>
          <WeekNumbers summary={summary} />
          <SavedAudit review={review} />
          {review.previousRuleAdherence ? (
            <Text style={text.caption}>
              Previous rule: {describeAdherence(review.previousRuleAdherence)}
            </Text>
          ) : null}
          {review.previousRuleLearning ? (
            <Text style={text.caption}>Previous rule learning: {review.previousRuleLearning}</Text>
          ) : null}
          <Text style={text.label}>RULE SET</Text>
          {rule ? (
            <RuleCard
              rule={rule}
              status={ruleStatus(rule, today)}
              adherence={summarizeAdherence(rule, journal, adherence)}
            />
          ) : (
            <Text style={text.caption}>Rule not found.</Text>
          )}
          {review.lesson ? (
            <>
              <Text style={text.label}>LESSON</Text>
              <Text style={text.body}>{review.lesson}</Text>
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

function countLabel(trades: number): string {
  return `${trades} ${trades === 1 ? 'trade' : 'trades'}`;
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  grow: { flex: 1, minWidth: 0 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  weekIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekIconOpen: { backgroundColor: colors.accent },
  increase: { fontFamily: fonts.extrabold, fontSize: 12, color: colors.positive },
  reduce: { fontFamily: fonts.extrabold, fontSize: 12, color: colors.negative },
  historyHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
});
