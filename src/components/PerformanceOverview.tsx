// The period at a glance (DESIGN.md "Visual direction E"): Total R with the
// cumulative-R chart (touch to inspect a trade), win rate and plan-followed
// rings, and the last four trading weeks. Shown at the top of Insights.
import { StyleSheet, Text, View } from 'react-native';

import { useTrades } from '../data/TradesContext';
import type { JournalEntry } from '../data/journal';
import { keptNoTradeDates } from '../review/daily';
import { countDays, tradingCalendar } from '../stats/calendar';
import { summarize } from '../stats/compare';
import { riskStats } from '../stats/risk';
import {
  TIMEFRAME_LABELS,
  TIMEFRAME_SHORT_LABELS,
  cumulativeR,
  localToday,
  processWinRate,
  sampleSize,
  type Timeframe,
} from '../stats/performance';
import {
  colors,
  fonts,
  formatDateRange,
  formatPercent,
  formatR,
  radius,
  resultColor,
  spacing,
  text,
} from '../theme';
import { CumulativeRChart } from './CumulativeRChart';
import { Card } from './ui';
import { Ring, TradingCalendar } from './visuals';

export function PerformanceOverview({
  trades,
  timeframe,
}: {
  trades: JournalEntry[];
  timeframe: Timeframe;
}) {
  return (
    <>
      <TotalR trades={trades} timeframe={timeframe} />
      <Rings trades={trades} />
      <RiskTiles trades={trades} />
      <CalendarCard />
    </>
  );
}

function TotalR({ trades, timeframe }: { trades: JournalEntry[]; timeframe: Timeframe }) {
  const stats = summarize(TIMEFRAME_LABELS[timeframe], trades);
  const totalR = stats.averageR === null ? null : stats.averageR * stats.withResult;
  const size = sampleSize(trades.length);
  return (
    <Card glow style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>TOTAL R · {TIMEFRAME_SHORT_LABELS[timeframe].toUpperCase()}</Text>
        <Text style={styles.pill}>
          {trades.length} {trades.length === 1 ? 'trade' : 'trades'}
        </Text>
      </View>
      <Text style={text.hero}>{formatR(totalR, 1)}</Text>
      {/* A new key resets the chart's selected trade when the period changes. */}
      <CumulativeRChart key={timeframe} points={cumulativeR(trades)} />
      <Text style={text.caption}>
        Expectancy {formatR(stats.averageR)} per trade (average R) · {stats.withResult} with a
        result
        {size !== 'usable' ? (
          <Text style={{ color: colors.caution }}>
            {' · '}
            {size === 'too few' ? 'too few to draw conclusions' : `${size} sample`}
          </Text>
        ) : null}
      </Text>
    </Card>
  );
}

function Rings({ trades }: { trades: JournalEntry[] }) {
  const stats = summarize('', trades);
  const process = processWinRate(trades);
  return (
    <View style={styles.row}>
      <RingTile
        label="Win rate"
        fraction={stats.winRate}
        hint={`${stats.wins} of ${stats.withResult}`}
      />
      <RingTile
        label="Plan followed"
        fraction={process.rate}
        hint={`${process.wins} of ${process.assessed}`}
      />
    </View>
  );
}

function RingTile({
  label,
  fraction,
  hint,
}: {
  label: string;
  fraction: number | null;
  hint: string;
}) {
  return (
    <Card style={styles.tile}>
      <Ring fraction={fraction}>
        <Text style={styles.ringValue}>{formatPercent(fraction)}</Text>
      </Ring>
      <View>
        <Text style={text.label}>{label.toUpperCase()}</Text>
        <Text style={text.caption}>{hint}</Text>
      </View>
    </Card>
  );
}

// Win and loss sizes and the painful side of the period (decision 23).
function RiskTiles({ trades }: { trades: JournalEntry[] }) {
  const risk = riskStats(trades);
  const drawdownDates =
    risk.drawdownFrom && risk.drawdownTo
      ? formatDateRange(risk.drawdownFrom, risk.drawdownTo)
      : 'no drop from a peak';
  return (
    <View style={styles.riskGrid}>
      <RiskTile
        label="Average win"
        value={formatR(risk.averageWin)}
        color={resultColor(risk.averageWin)}
        hint={`${risk.wins} ${risk.wins === 1 ? 'win' : 'wins'}`}
      />
      <RiskTile
        label="Average loss"
        value={formatR(risk.averageLoss)}
        color={resultColor(risk.averageLoss)}
        hint={`${risk.losses} ${risk.losses === 1 ? 'loss' : 'losses'}`}
      />
      <RiskTile
        label="Max drawdown"
        value={formatR(risk.maxDrawdown, 1)}
        color={risk.maxDrawdown < 0 ? colors.negative : colors.text}
        hint={drawdownDates}
      />
      <RiskTile
        label="Longest losing run"
        value={String(risk.longestLosingRun)}
        hint={risk.longestLosingRun === 1 ? 'trade' : 'trades in a row'}
      />
    </View>
  );
}

function RiskTile({
  label,
  value,
  hint,
  color = colors.text,
}: {
  label: string;
  value: string;
  hint: string;
  color?: string;
}) {
  return (
    <Card style={styles.riskTile}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <Text style={[text.number, { color }]}>{value}</Text>
      <Text style={text.caption}>{hint}</Text>
    </Card>
  );
}

// Always the last four weeks, whatever the timeframe: a quick look at rhythm.
function CalendarCard() {
  const { journal, dailyPlans } = useTrades();
  const today = localToday();
  const weeks = tradingCalendar(journal, today);
  const { green, red } = countDays(weeks);
  const noTradeDays = keptNoTradeDates(dailyPlans, journal);
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>LAST 4 WEEKS</Text>
        <Text style={text.caption}>
          {green} green · {red} red {red === 1 ? 'day' : 'days'}
        </Text>
      </View>
      <TradingCalendar weeks={weeks} today={today} noTradeDays={noTradeDays} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pill: {
    ...text.label,
    color: colors.text,
    letterSpacing: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.chip,
    overflow: 'hidden',
  },
  tile: { flex: 1, gap: spacing.md },
  riskGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  riskTile: { flexGrow: 1, flexBasis: '40%', gap: spacing.xs },
  ringValue: { fontFamily: fonts.extrabold, fontSize: 15, color: colors.text },
});
