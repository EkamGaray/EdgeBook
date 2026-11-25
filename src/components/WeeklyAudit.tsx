// The parts of the richer weekly review (PRODUCT.md decision 21): the
// automatic week summary, the weekly candle (shape, and the days its high and
// low formed) and the discipline audit. They only draw; the logic is in
// src/review/audit.ts.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import type { AdherenceSummary } from '../review/adherence';
import {
  CANDLE_LABELS,
  WEEKDAY_LABELS,
  prefillAnswer,
  type AuditQuestion,
  type CandleShape,
  type Prediction,
  type Weekday,
} from '../review/audit';
import { HTF_LABELS, type HtfDirection } from '../review/daily';
import type { WeekSummary } from '../review/weekly';
import type { JournalEntry } from '../data/journal';
import { colors, fonts, formatR, radius, resultColor, spacing, text } from '../theme';
import { Card } from './ui';

// The week at a glance, worked out by the app (mockup D).
export function WeekSummaryCard({
  summary,
  ruleAdherence,
  againstBias,
  keptNoTradeDays,
}: {
  summary: WeekSummary;
  ruleAdherence: AdherenceSummary | null;
  againstBias: number;
  keptNoTradeDays: number;
}) {
  const ruleAssessed = ruleAdherence ? ruleAdherence.followed + ruleAdherence.broke : 0;
  const topMistakes = summary.mistakeCounts.slice(0, 2);
  return (
    <Card glow style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>THE WEEK</Text>
        <Text style={text.caption}>worked out from your journal</Text>
      </View>
      <View style={styles.tiles}>
        <Tile value={formatR(summary.netR, 1)} label="Net" color={resultColor(summary.netR)} />
        <Tile value={`${summary.processWins}/${summary.processAssessed}`} label="Plan followed" />
        <Tile
          value={ruleAdherence ? `${ruleAdherence.followed}/${ruleAssessed}` : '–'}
          label="Rule followed"
        />
      </View>
      <Flag label="Trades" value={String(summary.trades)} />
      <Flag
        label="Trades against your daily bias"
        value={String(againstBias)}
        bad={againstBias > 0}
      />
      <Flag label="Kept no-trade days" value={String(keptNoTradeDays)} good={keptNoTradeDays > 0} />
      {topMistakes.length > 0 ? (
        topMistakes.map((m) => (
          <Flag key={m.type} label={`Mistake: ${m.type}`} value={String(m.count)} bad />
        ))
      ) : (
        <Flag label="Mistakes tagged" value={summary.mistakesRecorded ? 'None' : 'Not recorded'} />
      )}
    </Card>
  );
}

function Tile({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.tile}>
      <Text style={[styles.tileValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.tileLabel}>{label.toUpperCase()}</Text>
    </View>
  );
}

function Flag({
  label,
  value,
  bad = false,
  good = false,
}: {
  label: string;
  value: string;
  bad?: boolean;
  good?: boolean;
}) {
  return (
    <View style={styles.flag}>
      <Text style={[text.body, styles.grow]}>{label}</Text>
      <Text style={[styles.flagValue, bad && styles.bad, good && styles.good]}>{value}</Text>
    </View>
  );
}

const CANDLES = Object.keys(CANDLE_LABELS) as CandleShape[];

// Six candle shapes as small pictures; tap again to clear.
export function CandlePicker({
  value,
  onChange,
  weekBias,
  prediction,
}: {
  value: CandleShape | null;
  onChange: (value: CandleShape | null) => void;
  weekBias: HtfDirection | null;
  prediction: Prediction;
}) {
  return (
    <View style={styles.group}>
      <View style={styles.candles}>
        {CANDLES.map((shape) => {
          const on = value === shape;
          return (
            <Pressable
              key={shape}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={CANDLE_LABELS[shape]}
              onPress={() => onChange(on ? null : shape)}
              style={[styles.candle, on && styles.candleOn]}
            >
              <CandleIcon shape={shape} color={on ? colors.onAccent : colors.textSecondary} />
              <Text style={[styles.candleText, on && styles.candleTextOn]}>
                {CANDLE_LABELS[shape]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.verdict}>
        Your week bias: {weekBias ? HTF_LABELS[weekBias] : 'not set'}
        {prediction === 'predicted' && <Text style={styles.good}> · predicted ✓</Text>}
        {prediction === 'missed' && <Text style={styles.bad}> · not what you expected</Text>}
      </Text>
    </View>
  );
}

// A body and wick per shape: expansions have a long body, rejections a long
// wick, range a thin body.
function CandleIcon({ shape, color }: { shape: CandleShape; color: string }) {
  const body: Record<CandleShape, { y: number; h: number }> = {
    bullishExpansion: { y: 6, h: 20 },
    bearishExpansion: { y: 6, h: 20 },
    bullishRejection: { y: 5, h: 7 },
    bearishRejection: { y: 18, h: 7 },
    range: { y: 13, h: 4 },
    twoSided: { y: 11, h: 8 },
  };
  const b = body[shape];
  return (
    <Svg width={22} height={30}>
      <Line x1={11} y1={2} x2={11} y2={28} stroke={color} strokeWidth={1.5} />
      {/* Bullish shapes have a filled body, bearish ones a hollow body. */}
      <Rect
        x={6}
        y={b.y}
        width={10}
        height={b.h}
        rx={1.5}
        fill={HOLLOW.includes(shape) ? 'none' : color}
        stroke={color}
        strokeWidth={1.5}
      />
    </Svg>
  );
}

const HOLLOW: CandleShape[] = ['bearishExpansion', 'bearishRejection'];

const WEEKDAYS = Object.keys(WEEKDAY_LABELS) as Weekday[];

// "High formed on" / "Low formed on": one weekday, tap again to clear.
export function DayPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Weekday | null;
  onChange: (value: Weekday | null) => void;
}) {
  return (
    <View style={styles.dayRow}>
      <Text style={[text.caption, styles.dayLabel]}>{label}</Text>
      {WEEKDAYS.map((day) => {
        const on = value === day;
        return (
          <Pressable
            key={day}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            aria-checked={on}
            accessibilityLabel={`${label} ${WEEKDAY_LABELS[day]}`}
            onPress={() => onChange(on ? null : day)}
            style={[styles.day, on && styles.dayOn]}
          >
            <Text style={[styles.dayText, on && styles.candleTextOn]}>{WEEKDAY_LABELS[day]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// The trader's Yes/No questions. A journal pre-fill shows as chosen and
// marked until the trader taps; tapping the chosen answer clears it.
export function AuditList({
  questions,
  chosen,
  week,
  onChange,
}: {
  questions: AuditQuestion[];
  chosen: Record<string, boolean | null>;
  week: JournalEntry[];
  onChange: (questionId: string, answer: boolean | null) => void;
}) {
  return (
    <View>
      {questions.map((q, index) => {
        const prefill = prefillAnswer(q.prefill, week);
        const answer = q.id in chosen ? chosen[q.id] : prefill;
        const fromJournal = !(q.id in chosen) && prefill !== null;
        return (
          <View key={q.id} style={[styles.question, index > 0 && styles.divider]}>
            <View style={styles.grow}>
              <Text style={text.body}>{q.label}</Text>
              {fromJournal && <Text style={styles.fromJournal}>from journal · tap to change</Text>}
            </View>
            {[true, false].map((option) => {
              const on = answer === option;
              const breaks = on && option !== q.goodAnswer;
              return (
                <Pressable
                  key={String(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={`${q.label} ${option ? 'Yes' : 'No'}`}
                  onPress={() => onChange(q.id, on ? null : option)}
                  style={[styles.answer, on && styles.answerOn, breaks && styles.answerBreak]}
                >
                  <Text style={[styles.answerText, on && styles.candleTextOn]}>
                    {option ? 'Yes' : 'No'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  group: { gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tiles: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
  tile: {
    flex: 1,
    gap: 2,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
  },
  tileValue: { ...text.number, fontSize: 20 },
  tileLabel: { ...text.label, fontSize: 9 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  flagValue: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.text },
  bad: { color: colors.negative },
  good: { color: colors.positive },
  candles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  candle: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  candleOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  candleText: {
    ...text.caption,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  candleTextOn: { color: colors.onAccent, fontFamily: fonts.bold },
  verdict: { ...text.body, fontFamily: fonts.bold },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dayLabel: { width: 72 },
  day: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  dayText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary },
  question: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 56 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  fromJournal: { ...text.caption, fontSize: 11 },
  answer: {
    minWidth: 52,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  answerOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  answerBreak: { backgroundColor: colors.negative, borderColor: colors.negative },
  answerText: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
});
