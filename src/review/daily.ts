// The HTF ladder on Home (PRODUCT.md decisions 19 and 24), from the trader's
// Playbook, per pair on the watchlist: a direction for the month (set on the
// 1st) and the week (set on Monday), and today's bias (set each morning,
// changeable any time). One tap each; no typing. Trades are compared with
// the bias of their own pair. A kept no-trade day is a decision worth keeping.
import type { Direction, Trade } from '../import/trades';
import { weekStartOf } from '../stats/dates';

export type DailyBias = 'longsOnly' | 'shortsOnly' | 'noTrade';
export type HtfDirection = 'bullish' | 'bearish' | 'range';
export type HtfTimeframe = 'month' | 'week';

export const BIAS_LABELS: Record<DailyBias, string> = {
  longsOnly: 'Longs only',
  shortsOnly: 'Shorts only',
  noTrade: 'No trade',
};

export const HTF_LABELS: Record<HtfDirection, string> = {
  bullish: 'Bullish',
  bearish: 'Bearish',
  range: 'Range',
};

// The pair the saved bias belonged to before biases were per pair (decision 24).
export const FIRST_PAIR = 'EURUSD';
export const MAX_PAIR_LENGTH = 20;

// Today's bias for one pair. The last choice of the day counts ("final bias").
export type DailyPlan = { date: string; pair: string; bias: DailyBias; updatedAt: string };

// A pair's month or week direction, keyed by the period's first day.
export type HtfBias = {
  timeframe: HtfTimeframe;
  periodStart: string; // first of the month, or the Monday of the week
  pair: string;
  direction: HtfDirection;
  updatedAt: string;
};

// "EUR/USD", "eurusd " and "EURUSD" are the same pair.
export function pairKey(pair: string | null): string {
  return (pair ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function samePair(a: string | null, b: string | null): boolean {
  return pairKey(a) !== '' && pairKey(a) === pairKey(b);
}

// "2026-11-18" -> "2026-11-01".
export function monthStartOf(date: string): string {
  return `${date.slice(0, 8)}01`;
}

export function periodStartOf(timeframe: HtfTimeframe, date: string): string {
  return timeframe === 'month' ? monthStartOf(date) : weekStartOf(date);
}

export function planFor(plans: DailyPlan[], date: string, pair: string | null): DailyPlan | null {
  return plans.find((plan) => plan.date === date && samePair(plan.pair, pair)) ?? null;
}

// Sets (or clears, with null) one pair's bias for one day; the rest stays.
export function setDailyBias(
  plans: DailyPlan[],
  date: string,
  pair: string,
  bias: DailyBias | null,
  now: string,
): DailyPlan[] {
  const others = plans.filter((plan) => !(plan.date === date && samePair(plan.pair, pair)));
  return bias === null ? others : [...others, { date, pair, bias, updatedAt: now }];
}

export function htfBiasFor(
  biases: HtfBias[],
  timeframe: HtfTimeframe,
  date: string,
  pair: string | null,
): HtfDirection | null {
  const start = periodStartOf(timeframe, date);
  return (
    biases.find(
      (b) => b.timeframe === timeframe && b.periodStart === start && samePair(b.pair, pair),
    )?.direction ?? null
  );
}

// Sets (or clears) a pair's month or week direction for the period of `date`.
export function setHtfBias(
  biases: HtfBias[],
  timeframe: HtfTimeframe,
  date: string,
  pair: string,
  direction: HtfDirection | null,
  now: string,
): HtfBias[] {
  const periodStart = periodStartOf(timeframe, date);
  const others = biases.filter(
    (b) => !(b.timeframe === timeframe && b.periodStart === periodStart && samePair(b.pair, pair)),
  );
  return direction === null
    ? others
    : [...others, { timeframe, periodStart, pair, direction, updatedAt: now }];
}

// Does today's bias follow the week? Nothing to say for a range week, a
// no-trade day or when either is missing.
export type Agreement = 'agrees' | 'against' | 'none';

export function agreementWithWeek(today: DailyBias | null, week: HtfDirection | null): Agreement {
  if (today === null || week === null || today === 'noTrade' || week === 'range') return 'none';
  return (today === 'longsOnly') === (week === 'bullish') ? 'agrees' : 'against';
}

// Did a trade go with the day's bias? Unknown when either side is missing.
export type BiasFit = 'with' | 'against' | 'unknown';

export function biasFit(bias: DailyBias | null, direction: Direction | null): BiasFit {
  if (bias === null) return 'unknown';
  if (bias === 'noTrade') return 'against'; // any trade on a no-trade day
  if (direction === null) return 'unknown';
  return (bias === 'longsOnly') === (direction === 'long') ? 'with' : 'against';
}

type BiasTrade = Trade & { direction: Direction | null };

// Which pair's bias a trade is compared with: its own pair. A trade without
// a pair can only be matched when exactly one pair had a bias that day.
export function tradeIsOn(plans: DailyPlan[], trade: Trade, pair: string): boolean {
  if (pairKey(trade.pair) !== '') return samePair(trade.pair, pair);
  const thatDay = plans.filter((plan) => plan.date === trade.date);
  return thatDay.length === 1 && samePair(thatDay[0].pair, pair);
}

// The final bias of the trade's pair that day (trades have a date but no time).
export function biasForTrade(plans: DailyPlan[], trade: Trade): DailyBias | null {
  return plans.find((p) => p.date === trade.date && tradeIsOn(plans, trade, p.pair))?.bias ?? null;
}

export function tradeFit(plans: DailyPlan[], trade: BiasTrade): BiasFit {
  return biasFit(biasForTrade(plans, trade), trade.direction);
}

export type DayFit = { trades: number; with: number; against: number; unknown: number };

// How one pair's trades fit its bias, counted per trade.
export function summarizeDay(bias: DailyBias | null, directions: (Direction | null)[]): DayFit {
  const fits = directions.map((direction) => biasFit(bias, direction));
  return {
    trades: fits.length,
    with: fits.filter((f) => f === 'with').length,
    against: fits.filter((f) => f === 'against').length,
    unknown: fits.filter((f) => f === 'unknown').length,
  };
}

// Pair-days planned as "No trade" without a trade on that pair: kept decisions.
// A trade without a pair could be on any pair, so it breaks every one that day.
export function keptNoTrades(plans: DailyPlan[], trades: Trade[]): DailyPlan[] {
  const breaks = (plan: DailyPlan, trade: Trade) =>
    trade.date === plan.date && (pairKey(trade.pair) === '' || samePair(trade.pair, plan.pair));
  return plans.filter((p) => p.bias === 'noTrade' && !trades.some((t) => breaks(p, t)));
}

// Calendar days without any trade on which a "No trade" plan was kept. A day
// with trades on another pair shows its result instead.
export function keptNoTradeDates(plans: DailyPlan[], trades: Trade[]): Set<string> {
  const traded = new Set(trades.map((t) => t.date));
  return new Set(
    keptNoTrades(plans, trades)
      .map((p) => p.date)
      .filter((date) => !traded.has(date)),
  );
}

// The watchlist: the pairs with a bias card on Home, in the trader's order.
export function addWatchedPair(pairs: string[], pair: string): string[] {
  const clean = pair.trim().toUpperCase();
  if (!clean) throw new Error('Choose or type a pair.');
  // The same check the saved-data reader makes, so every accepted pair reloads.
  if (pairKey(clean) === '') throw new Error('A pair needs at least one letter or digit.');
  if (clean.length > MAX_PAIR_LENGTH) throw new Error('That pair name is too long.');
  return pairs.some((p) => samePair(p, clean)) ? pairs : [...pairs, clean];
}

export function removeWatchedPair(pairs: string[], pair: string): string[] {
  return pairs.filter((p) => !samePair(p, pair));
}
