// The weekly review (DESIGN.md D2): one week, one focus, one rule for the next
// week. Opened from the Review tab with the week's Monday, e.g.
// /weekly-review?week=2026-10-26. All checks live in src/review/weekly.ts.
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FormField } from '../components/FormField';
import { RuleCard } from '../components/RuleCard';
import { SavedDataNotice } from '../components/SavedDataNotice';
import { Button, Card, Screen, SectionLabel } from '../components/ui';
import { AuditList, CandlePicker, DayPicker, WeekSummaryCard } from '../components/WeeklyAudit';
import { useTrades } from '../data/TradesContext';
import { emptyCandle, predictionOf, weekContext, type WeekCandle } from '../review/audit';
import { htfBiasFor } from '../review/daily';
import { addDays, localToday, weekEndOf } from '../stats/dates';
import { sampleSize } from '../stats/performance';
import { ADHERENCE_LABELS, adherenceOf, summarizeAdherence } from '../review/adherence';
import {
  CONTEXT_WEEKS,
  buildReview,
  entriesInWeek,
  lastCompletedWeekStart,
  recentMistakes,
  reviewWeekProblem,
  reviewForWeek,
  ruleForWeek,
  ruleStatus,
  summarizeWeek,
  type ReviewDraft,
} from '../review/weekly';
import { colors, formatR, formatWeekRange, radius, resultColor, spacing, text } from '../theme';

export default function WeeklyReviewScreen() {
  const { week } = useLocalSearchParams<{ week?: string }>();
  const {
    journal,
    reviews,
    rules,
    adherence,
    saveReview,
    busy,
    blocked,
    auditQuestions,
    dailyPlans,
    htfBiases,
    watchedPairs,
  } = useTrades();
  const today = localToday();
  // Without a week in the link, review the most recent finished week.
  const weekStart = week ?? lastCompletedWeekStart(today);
  const weekProblem = reviewWeekProblem(weekStart, today);

  const [draft, setDraft] = useState<ReviewDraft>({
    weekStart,
    previousRuleLearning: '',
    focus: '',
    trigger: '',
    action: '',
    successMeasure: '',
    lesson: '',
    candles: watchedPairs.map(emptyCandle),
    auditAnswers: {},
  });
  const [problem, setProblem] = useState<string | null>(null);
  const change = <K extends keyof ReviewDraft>(key: K, value: ReviewDraft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setProblem(null); // an old message would point at something already fixed
  };
  const changeCandle = (pair: string, fields: Partial<WeekCandle>) =>
    change(
      'candles',
      draft.candles.map((c) => (c.pair === pair ? { ...c, ...fields } : c)),
    );

  const unavailable =
    weekProblem ??
    (reviewForWeek(reviews, weekStart) ? 'This week has already been reviewed.' : null);
  if (unavailable) {
    return (
      <Screen>
        <Text style={text.heading}>{unavailable}</Text>
        <Button title="Back to Review" onPress={() => router.replace('/review')} />
      </Screen>
    );
  }

  // Only computed for a valid week: the date helpers expect a real date.
  const weekEnd = weekEndOf(weekStart);
  const entries = entriesInWeek(journal, weekStart);
  const summary = summarizeWeek(entries);
  const previousRule = ruleForWeek(rules, weekStart);
  const context = recentMistakes(journal, weekStart);
  const ladder = weekContext(entries, weekStart, dailyPlans);
  const previousAdherence = previousRule
    ? summarizeAdherence(previousRule, journal, adherence)
    : null;
  // Step numbers follow the sections that are shown.
  let step = 0;
  const nextStep = () => ++step;

  async function save() {
    try {
      const now = new Date().toISOString();
      const suffix = uniqueSuffix();
      const { review, rule } = buildReview(draft, {
        entries: journal,
        rules,
        reviews,
        adherence,
        reviewId: `review-${suffix}`,
        ruleId: `rule-${suffix}`,
        now,
        today,
        auditQuestions,
        dailyPlans,
        htfBiases,
      });
      if (await saveReview(review, rule)) router.replace('/review');
      else setProblem('The review was not saved. Your answers are still here; try again.');
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
    }
  }

  const nextWeekStart = addDays(weekStart, 7);
  const mistakeOptions = context.counts.map((m) => m.type);

  return (
    <Screen>
      <Text style={text.display}>Weekly review</Text>
      <Text style={text.secondary}>{formatWeekRange(weekStart, weekEnd)}</Text>
      <SavedDataNotice />

      <SectionLabel>{`${nextStep()} · Your week`}</SectionLabel>
      <WeekSummaryCard
        summary={summary}
        ruleAdherence={previousAdherence}
        againstBias={ladder.againstBias}
        keptNoTradeDays={ladder.keptNoTradeDays}
      />
      <Text style={text.caption}>
        A profitable week doesn&apos;t prove good decisions, and a losing week doesn&apos;t prove
        bad ones. Look at the process first.
      </Text>
      {entries.length > 0 && (
        <Card style={styles.list}>
          {[...entries]
            .sort((a, b) => a.date.localeCompare(b.date))
            .map((entry, index) => (
              <View key={`${entry.id}-${index}`} style={styles.tradeRow}>
                <Text style={[text.body, styles.grow]}>
                  {entry.pair ?? 'Unknown pair'} · {entry.date}
                </Text>
                <Text style={text.caption}>
                  {entry.processWin === null ? 'process ?' : entry.processWin ? 'plan ✓' : 'plan ✗'}
                </Text>
                <Text style={[text.body, { color: resultColor(entry.resultR) }]}>
                  {formatR(entry.resultR)}
                </Text>
              </View>
            ))}
        </Card>
      )}

      <SectionLabel>{`${nextStep()} · Weekly candle`}</SectionLabel>
      {draft.candles.length === 0 && (
        <Card style={styles.list}>
          <Text style={text.secondary}>
            Add the pairs you watch on Home to mark each pair&apos;s weekly candle.
          </Text>
        </Card>
      )}
      {draft.candles.map((c) => {
        const weekBias = htfBiasFor(htfBiases, 'week', weekStart, c.pair);
        return (
          <Card key={c.pair} style={styles.list}>
            <Text style={text.heading}>{c.pair}</Text>
            <CandlePicker
              value={c.candle}
              onChange={(candle) => changeCandle(c.pair, { candle })}
              weekBias={weekBias}
              prediction={predictionOf(weekBias, c.candle)}
            />
            <DayPicker
              label="High on"
              value={c.highDay}
              onChange={(highDay) => changeCandle(c.pair, { highDay })}
            />
            <DayPicker
              label="Low on"
              value={c.lowDay}
              onChange={(lowDay) => changeCandle(c.pair, { lowDay })}
            />
          </Card>
        );
      })}

      <SectionLabel>{`${nextStep()} · Discipline audit`}</SectionLabel>
      <Card style={styles.list}>
        {auditQuestions.length === 0 ? (
          <Text style={text.secondary}>No questions. Add your own in Settings.</Text>
        ) : (
          <AuditList
            questions={auditQuestions}
            chosen={draft.auditAnswers}
            week={entries}
            onChange={(id, answer) =>
              change('auditAnswers', { ...draft.auditAnswers, [id]: answer })
            }
          />
        )}
        <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} hitSlop={8}>
          <Text style={text.caption}>Edit questions in Settings ›</Text>
        </Pressable>
      </Card>

      {previousRule && (
        <>
          <SectionLabel>{`${nextStep()} · Last week's rule`}</SectionLabel>
          <RuleCard
            rule={previousRule}
            status={ruleStatus(previousRule, today)}
            adherence={previousAdherence ?? undefined}
          />
          {entries.length > 0 && (
            <Card style={styles.list}>
              <Text style={text.caption}>
                Each trade against this rule. Tap one to change its answer; your review answers stay
                here.
              </Text>
              {[...entries]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((entry, index) => {
                  const status = adherenceOf(adherence, previousRule.id, entry.id);
                  return (
                    <Pressable
                      key={`${entry.id}-${index}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Rule answer for ${entry.pair ?? 'unknown pair'} on ${entry.date}`}
                      onPress={() =>
                        router.push({ pathname: '/trade-entry', params: { id: entry.id } })
                      }
                      style={styles.tradeRow}
                    >
                      <Text style={[text.body, styles.grow]}>
                        {entry.pair ?? 'Unknown pair'} · {entry.date}
                      </Text>
                      <Text style={status === 'broke' ? styles.broke : text.secondary}>
                        {status === null ? 'Not assessed' : ADHERENCE_LABELS[status]}
                      </Text>
                      <ChevronRight size={16} color={colors.textMuted} />
                    </Pressable>
                  );
                })}
            </Card>
          )}
          <FormField
            label="Did you follow it? What did you learn?"
            value={draft.previousRuleLearning}
            onChange={(v) => change('previousRuleLearning', v)}
            placeholder="Judge your actions, not the P&L."
            multiline
          />
        </>
      )}

      <SectionLabel>{`${nextStep()} · One focus`}</SectionLabel>
      <Text style={text.secondary}>
        Which mistake or weakness matters most right now? Pick one.
      </Text>
      {context.recorded > 0 ? (
        <Text style={text.caption}>
          Mistakes recorded on {context.recorded} trades over the last {CONTEXT_WEEKS} weeks
          {sampleSize(context.recorded) !== 'usable' ? (
            <Text style={{ color: colors.caution }}> · small sample, look for a pattern</Text>
          ) : null}
          .
        </Text>
      ) : (
        <Text style={text.caption}>
          No mistakes recorded in the last {CONTEXT_WEEKS} weeks. Write your own focus below.
        </Text>
      )}
      <View style={styles.chips}>
        {context.counts.map(({ type, count }) => (
          <Chip
            key={type}
            label={`${type} · ${count}`}
            selected={draft.focus === type}
            onPress={() => change('focus', type)}
          />
        ))}
      </View>
      <FormField
        label={mistakeOptions.length ? 'Or your own focus' : 'Your focus'}
        value={mistakeOptions.includes(draft.focus) ? '' : draft.focus}
        onChange={(v) => change('focus', v)}
        placeholder="e.g. Waiting for 15M confirmation"
      />

      <SectionLabel>{`${nextStep()} · One rule for next week`}</SectionLabel>
      <Text style={text.caption}>
        Applies {formatWeekRange(nextWeekStart, weekEndOf(nextWeekStart))}. Describe something you
        can see yourself do, not a wish like &quot;be more patient&quot;.
      </Text>
      <FormField
        label="When…"
        value={draft.trigger}
        onChange={(v) => change('trigger', v)}
        placeholder="the weekly DOL is unclear"
        multiline="short"
      />
      <FormField
        label="I will…"
        value={draft.action}
        onChange={(v) => change('action', v)}
        placeholder="not enter until the daily structure confirms a direction"
        multiline="short"
      />
      <FormField
        label="How will you know you followed it?"
        value={draft.successMeasure}
        onChange={(v) => change('successMeasure', v)}
        placeholder="every trade has a clear HTF bias noted before entry"
        multiline="short"
      />

      <SectionLabel>{`${nextStep()} · Main lesson (optional)`}</SectionLabel>
      <FormField
        label="What will you take from this week?"
        value={draft.lesson}
        onChange={(v) => change('lesson', v)}
        placeholder="One or two sentences"
        multiline
      />

      {problem && (
        <Text accessibilityRole="alert" style={{ ...text.body, color: colors.negative }}>
          {problem}
        </Text>
      )}
      <Button
        title={busy ? 'Saving…' : 'Save review and rule'}
        disabled={busy || blocked}
        onPress={() => void save()}
      />
    </Screen>
  );
}

// A suffix that keeps review and rule ids unique on this device.
function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[text.body, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  broke: { ...text.secondary, color: colors.negative },
  list: { paddingVertical: spacing.xs },
  tradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  grow: { flex: 1 },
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
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipTextSelected: { color: colors.onAccent },
});
