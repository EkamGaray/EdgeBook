// Small visual summaries used across the app (DESIGN.md "Visual direction"):
// a progress ring, the trading-day calendar, week bars, rule dots, a result
// pill and a bar.
// They only draw; the numbers come from src/stats and src/review.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { AdherenceSummary } from '../review/adherence';
import type { CalendarDay } from '../stats/calendar';
import { colors, fonts, formatR, radius, resultColor, spacing, text } from '../theme';

const RING_SIZE = 64;
const RING_STROKE = 6;

// A ring filled to `fraction` (0–1); null draws only the track ("no data").
export function Ring({
  fraction,
  children,
  size = RING_SIZE,
}: {
  fraction: number | null;
  children?: ReactNode;
  size?: number;
}) {
  const r = (size - RING_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = fraction === null ? 0 : Math.min(Math.max(fraction, 0), 1) * circumference;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.chip}
          strokeWidth={RING_STROKE}
          fill="none"
        />
        {filled > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={colors.accent}
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${circumference}`}
            fill="none"
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F'];
const DAY_BORDER = 1.5;

// Monday–Friday grid of the last weeks: green or red by the day's net R,
// grey for a day with trades but no known result, empty for no trades.
// Planned no-trade days that stayed without a trade get a light outline:
// a kept decision, not an empty day.
export function TradingCalendar({
  weeks,
  today,
  noTradeDays = NO_DAYS,
}: {
  weeks: CalendarDay[][];
  today: string;
  noTradeDays?: Set<string>;
}) {
  return (
    <View style={styles.calendar}>
      <View style={styles.calendarRow}>
        {WEEKDAYS.map((day, i) => (
          <Text key={i} style={[text.label, styles.calendarCell, styles.weekday]}>
            {day}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0].date} style={styles.calendarRow}>
          {week.map((day) => (
            <View
              key={day.date}
              accessibilityLabel={`${day.date}: ${describeDay(day, noTradeDays.has(day.date))}`}
              style={[
                styles.calendarCell,
                styles.day,
                dayStyle(day),
                noTradeDays.has(day.date) && styles.keptNoTrade,
                day.date === today && styles.today,
              ]}
            >
              <Text style={[styles.dayNumber, { color: dayColor(day) }]}>
                {Number(day.date.slice(8))}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const NO_DAYS = new Set<string>();

function describeDay(day: CalendarDay, keptNoTrade: boolean): string {
  if (keptNoTrade) return 'no trade, as planned';
  return day.trades === 0 ? 'no trades' : `${day.trades} trades, ${formatR(day.netR)}`;
}

function dayStyle(day: CalendarDay) {
  if (day.future) return styles.future;
  if (day.netR === null || day.netR === 0) return null;
  return day.netR > 0 ? styles.green : styles.red;
}

function dayColor(day: CalendarDay): string {
  if (day.netR !== null && day.netR > 0) return colors.positive;
  if (day.netR !== null && day.netR < 0) return colors.negative;
  return day.trades > 0 ? colors.text : colors.textMuted;
}

const BAR_AREA = 72; // height of the tallest day's bar
const MIN_BAR = 6; // a day without a result still shows a small stub

// One bar per weekday (Monday–Friday): the day's net R, white above 0, red
// below 0, a grey stub for no result yet. Heights compare days within the week.
export function WeekBars({
  days,
  today,
  noTradeDays = NO_DAYS,
}: {
  days: CalendarDay[];
  today: string;
  noTradeDays?: Set<string>;
}) {
  const largest = Math.max(...days.map((d) => Math.abs(d.netR ?? 0)), 1);
  return (
    <View style={styles.bars}>
      {days.map((day, i) => {
        const r = day.netR;
        const height = r ? Math.max((Math.abs(r) / largest) * BAR_AREA, MIN_BAR) : MIN_BAR;
        return (
          <View
            key={day.date}
            style={styles.barDay}
            accessibilityLabel={`${day.date}: ${describeDay(day, noTradeDays.has(day.date))}`}
          >
            <Text style={[styles.barValue, { color: r ? dayColor(day) : colors.textMuted }]}>
              {r !== null ? formatR(r, 1).replace('R', '') : noTradeDays.has(day.date) ? 'NT' : ''}
            </Text>
            <View style={styles.barSlot}>
              <View
                style={[
                  styles.weekBar,
                  { height },
                  r !== null && r > 0 && styles.weekBarUp,
                  r !== null && r < 0 && styles.weekBarDown,
                ]}
              />
            </View>
            <Text style={[text.label, day.date === today && styles.todayLabel]}>{WEEKDAYS[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const MAX_DOTS = 12;

// One dot per answer for a rule: filled = followed, red = broke, outline =
// not applicable, dashed = not assessed yet.
export function AdherenceDots({ adherence }: { adherence: AdherenceSummary }) {
  const dots = [
    ...Array<'followed'>(adherence.followed).fill('followed'),
    ...Array<'broke'>(adherence.broke).fill('broke'),
    ...Array<'notApplicable'>(adherence.notApplicable).fill('notApplicable'),
    ...Array<'notAssessed'>(adherence.notAssessed).fill('notAssessed'),
  ];
  const shown = dots.slice(0, MAX_DOTS);
  return (
    <View style={styles.dots}>
      {shown.map((kind, i) => (
        <View key={i} style={[styles.dot, styles[kind]]} />
      ))}
      {dots.length > MAX_DOTS && <Text style={text.caption}>+{dots.length - MAX_DOTS}</Text>}
    </View>
  );
}

// A result as a colored pill, e.g. "+2.1R" on a faint green background.
export function ResultPill({ r }: { r: number | null }) {
  const tint =
    r === null || r === 0 ? colors.chip : r > 0 ? colors.positiveTint : colors.negativeTint;
  return (
    <Text style={[styles.resultPill, { color: resultColor(r), backgroundColor: tint }]}>
      {formatR(r)}
    </Text>
  );
}

// A thin horizontal bar filled to `fraction` (0–1), white unless a color is given.
export function Bar({ fraction, color = colors.accent }: { fraction: number; color?: string }) {
  return (
    <View style={styles.barTrack}>
      <View
        style={[
          styles.barFill,
          { width: `${Math.round(fraction * 100)}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  calendar: { gap: 6 },
  calendarRow: { flexDirection: 'row', gap: 6 },
  calendarCell: { flex: 1, textAlign: 'center' },
  weekday: { fontSize: 10 },
  // Every day has the same (usually invisible) border, so the outlined
  // "today" and future days are exactly as big as the others.
  day: {
    aspectRatio: 1.5,
    borderWidth: DAY_BORDER,
    borderColor: 'transparent',
    borderRadius: radius.sm,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNumber: { ...text.label, fontSize: 10, letterSpacing: 0 },
  green: { backgroundColor: colors.positiveTint },
  red: { backgroundColor: colors.negativeTint },
  future: { backgroundColor: 'transparent', borderColor: colors.border },
  today: { borderColor: colors.accent },
  keptNoTrade: { backgroundColor: 'transparent', borderColor: colors.textSecondary },
  dots: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  dot: { width: 14, height: 14, borderRadius: 7 },
  followed: {
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.6,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  broke: { backgroundColor: colors.negative },
  notApplicable: { borderWidth: 1.5, borderColor: colors.textMuted },
  notAssessed: { borderWidth: 1.5, borderColor: colors.faint, borderStyle: 'dashed' },
  bars: { flexDirection: 'row', gap: spacing.sm },
  barDay: { flex: 1, alignItems: 'center', gap: spacing.xs },
  barValue: { ...text.label, fontSize: 10, letterSpacing: 0, minHeight: 14 },
  barSlot: { height: BAR_AREA, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  weekBar: { width: '70%', maxWidth: 26, borderRadius: 7, backgroundColor: colors.chip },
  weekBarUp: {
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.5,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  weekBarDown: { backgroundColor: colors.negative },
  todayLabel: { color: colors.text },
  resultPill: {
    fontFamily: fonts.extrabold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: colors.chip, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
});
