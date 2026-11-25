import type { Trade } from '../import/trades';
import { addDays, localToday, subtractMonths } from './dates';

// Home screen numbers (DESIGN.md, A3 and A4).

// Rolling periods that end today, like the ranges in a stocks app. The weekly
// review uses calendar weeks instead (DESIGN.md D2); these are for Home.
export type Timeframe = 'week' | 'month' | '6months' | 'all';

// Full names, for sentences such as "12 trades · Last month".
export const TIMEFRAME_LABELS: Record<Timeframe, string> = {
  week: 'Last week',
  month: 'Last month',
  '6months': 'Last 6 months',
  all: 'All time',
};

// Short names that fit side by side in the selector on a phone.
export const TIMEFRAME_SHORT_LABELS: Record<Timeframe, string> = {
  week: 'Week',
  month: 'Month',
  '6months': '6 months',
  all: 'All time',
};

// `today` is a "YYYY-MM-DD" string so tests don't depend on the real date.
export function filterByTimeframe<T extends Trade>(
  trades: T[],
  timeframe: Timeframe,
  today: string,
): T[] {
  if (timeframe === 'all') {
    return trades;
  }
  const from = timeframeStart(timeframe, today);
  return trades.filter((trade) => trade.date >= from && trade.date <= today);
}

// First day included: "Last week" is today and the 6 days before it; "Last
// month" starts the day after the same date one month ago (so 2026-11-01
// covers 2026-10-02 to 2026-11-01).
export function timeframeStart(timeframe: Exclude<Timeframe, 'all'>, today: string): string {
  switch (timeframe) {
    case 'week':
      return addDays(today, -6);
    case 'month':
      return addDays(subtractMonths(today, 1), 1);
    case '6months':
      return addDays(subtractMonths(today, 6), 1);
  }
}

// Process win rate counts only trades with an explicit Yes or No; unknown is
// left out instead of counting as a failure (DESIGN.md, section 5).
export function processWinRate(trades: Trade[]): {
  wins: number;
  assessed: number;
  rate: number | null;
} {
  const assessed = trades.filter((trade) => trade.processWin !== null);
  const wins = assessed.filter((trade) => trade.processWin === true).length;
  return {
    wins,
    assessed: assessed.length,
    rate: assessed.length > 0 ? wins / assessed.length : null,
  };
}

export type CumulativePoint = { date: string; resultR: number; cumulativeR: number };

// Running total of R in date order. Trades without a known result are
// skipped, since they add nothing to the total. Trades on the same day keep
// their order from the export (sort is stable).
export function cumulativeR(trades: Trade[]): CumulativePoint[] {
  const known = trades
    .filter((trade): trade is Trade & { resultR: number } => trade.resultR !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  let total = 0;
  return known.map((trade) => {
    total += trade.resultR;
    return { date: trade.date, resultR: trade.resultR, cumulativeR: roundR(total) };
  });
}

export type SampleSize = 'too few' | 'very small' | 'limited' | 'usable';

// PRODUCT.md decision 8.
export function sampleSize(trades: number): SampleSize {
  if (trades < 5) return 'too few';
  if (trades < 10) return 'very small';
  if (trades < 20) return 'limited';
  return 'usable';
}

// Avoids floating-point noise like 0.30000000000000004 in running totals.
function roundR(value: number): number {
  return Math.round(value * 100) / 100;
}

// Kept here so existing imports of localToday keep working.
export { localToday };

export type MistakePatterns = {
  recorded: number; // trades whose mistakes were recorded (including "None")
  counts: { type: string; count: number }[]; // most frequent first
};

// Counts each mistake type once per trade (DESIGN.md A4b). Trades without
// recorded mistakes are left out entirely: they are not "mistake-free".
// Types overlap, so the counts must not be added up.
export function mistakePatterns(trades: Trade[]): MistakePatterns {
  const recordedTrades = trades.filter((trade) => trade.mistakeTypes !== null);
  const counts = new Map<string, number>();
  for (const trade of recordedTrades) {
    for (const type of new Set(trade.mistakeTypes)) {
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
  }
  return {
    recorded: recordedTrades.length,
    counts: [...counts]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)),
  };
}
