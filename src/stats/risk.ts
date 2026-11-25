// Win/loss sizes and the painful side of a period (PRODUCT.md decision 23),
// from the trader's Notion Statistics page: average win, average loss, the
// deepest drop from a peak (max drawdown) and the longest run of losses.
// Only trades with a known result count; 0R is breakeven, neither win nor loss.
import type { Trade } from '../import/trades';

export type RiskStats = {
  averageWin: number | null;
  wins: number;
  averageLoss: number | null; // negative, e.g. −1
  losses: number;
  maxDrawdown: number; // 0 or negative R, from a peak of the running total
  drawdownFrom: string | null; // date of the peak
  drawdownTo: string | null; // date of the lowest point
  longestLosingRun: number;
};

function average(values: number[]): number | null {
  return values.length ? round(values.reduce((sum, v) => sum + v, 0) / values.length) : null;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function riskStats(trades: Trade[]): RiskStats {
  // Date order; trades on the same day keep their order (sort is stable).
  const known = trades
    .filter((t): t is Trade & { resultR: number } => t.resultR !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const winners = known.filter((t) => t.resultR > 0).map((t) => t.resultR);
  const losers = known.filter((t) => t.resultR < 0).map((t) => t.resultR);

  // The running total starts at 0R before the first trade.
  let total = 0;
  let peak = 0;
  let peakDate: string | null = null;
  let maxDrawdown = 0;
  let drawdownFrom: string | null = null;
  let drawdownTo: string | null = null;
  let run = 0;
  let longestLosingRun = 0;
  for (const trade of known) {
    total += trade.resultR;
    if (total > peak) {
      peak = total;
      peakDate = trade.date;
    }
    const drop = total - peak;
    if (drop < maxDrawdown) {
      maxDrawdown = drop;
      drawdownFrom = peakDate ?? known[0].date;
      drawdownTo = trade.date;
    }
    run = trade.resultR < 0 ? run + 1 : 0;
    longestLosingRun = Math.max(longestLosingRun, run);
  }

  return {
    averageWin: average(winners),
    wins: winners.length,
    averageLoss: average(losers),
    losses: losers.length,
    maxDrawdown: round(maxDrawdown),
    drawdownFrom,
    drawdownTo,
    longestLosingRun,
  };
}
