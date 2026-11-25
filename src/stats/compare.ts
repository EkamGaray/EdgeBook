import type { Trade } from '../import/trades';

// Numbers for one group of trades, e.g. "trades with SMT".
export type GroupStats = {
  label: string;
  trades: number; // all trades in the group
  withResult: number; // trades with a known R result; the rates use these
  wins: number;
  winRate: number | null; // 0..1, null when no trade has a known result
  averageR: number | null;
};

// PRODUCT.md, decision 5: a win is a result above 0R; 0R is not a win.
export function isWin(resultR: number): boolean {
  return resultR > 0;
}

export function summarize(label: string, trades: Trade[]): GroupStats {
  const results = trades
    .map((trade) => trade.resultR)
    .filter((result): result is number => result !== null);
  const wins = results.filter(isWin).length;
  const totalR = results.reduce((sum, result) => sum + result, 0);

  return {
    label,
    trades: trades.length,
    withResult: results.length,
    wins,
    winRate: results.length > 0 ? wins / results.length : null,
    averageR: results.length > 0 ? totalR / results.length : null,
  };
}
