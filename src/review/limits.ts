// Today's limits on Home (PRODUCT.md decision 26): trades and R today, all
// pairs together, against the trader's own daily limits from the Playbook.
import type { Trade } from '../import/trades';

export type DailyLimits = {
  maxTrades: number | null; // null = no limit
  dailyStopR: number | null; // a loss in R, stored as a positive number (2 = stop at −2R)
};

// The trader's choice, 2026-11-11: at most 2 trades, stop at −2R.
export const DEFAULT_LIMITS: DailyLimits = { maxTrades: 2, dailyStopR: 2 };

export const MAX_TRADES_LIMIT = 20;
export const MAX_STOP_R = 20;

export type LimitStatus = 'open' | 'lastTrade' | 'maxReached' | 'stopHit';

export type DayLimits = {
  trades: number;
  netR: number | null; // known results only; null when none is known
  unknownResults: number;
  tradesLeft: number | null;
  status: LimitStatus;
};

export function dayLimits(trades: Trade[], date: string, limits: DailyLimits): DayLimits {
  const today = trades.filter((t) => t.date === date);
  const known = today.flatMap((t) => (t.resultR === null ? [] : [t.resultR]));
  const netR = known.length ? Math.round(known.reduce((s, r) => s + r, 0) * 100) / 100 : null;
  const tradesLeft =
    limits.maxTrades === null ? null : Math.max(limits.maxTrades - today.length, 0);
  const stopHit = limits.dailyStopR !== null && netR !== null && netR <= -limits.dailyStopR;
  return {
    trades: today.length,
    netR,
    unknownResults: today.length - known.length,
    tradesLeft,
    status: stopHit
      ? 'stopHit'
      : tradesLeft === 0
        ? 'maxReached'
        : tradesLeft === 1
          ? 'lastTrade'
          : 'open',
  };
}

// "2" or "" (no limit) as a whole number of trades.
export function parseMaxTrades(text: string): number | null {
  const clean = text.trim();
  if (clean === '') return null;
  const value = Number(clean);
  if (!Number.isInteger(value) || value < 1 || value > MAX_TRADES_LIMIT) {
    throw new Error(
      `Enter the most trades a day as a whole number from 1 to ${MAX_TRADES_LIMIT}, or leave it empty.`,
    );
  }
  return value;
}

// "2", "-2", "−2R" or "" (no stop) as a loss in R, stored positive.
export function parseDailyStop(text: string): number | null {
  const typed = text.trim();
  if (typed === '') return null; // only an empty field means "no stop"
  const clean = typed.replace(/^[−-]/, '').replace(/r$/i, '').trim();
  const value = clean === '' ? NaN : Number(clean);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_STOP_R) {
    throw new Error(
      `Enter the daily stop as a number of R from 0 to ${MAX_STOP_R}, e.g. 2 for −2R, or leave it empty.`,
    );
  }
  return value;
}

export function isValidLimits(limits: DailyLimits): boolean {
  const { maxTrades, dailyStopR } = limits;
  return (
    (maxTrades === null ||
      (Number.isInteger(maxTrades) && maxTrades >= 1 && maxTrades <= MAX_TRADES_LIMIT)) &&
    (dailyStopR === null ||
      (Number.isFinite(dailyStopR) && dailyStopR > 0 && dailyStopR <= MAX_STOP_R))
  );
}
