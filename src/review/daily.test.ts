import type { Trade } from '../import/trades';
import {
  addWatchedPair,
  agreementWithWeek,
  biasFit,
  biasForTrade,
  htfBiasFor,
  keptNoTradeDates,
  keptNoTrades,
  monthStartOf,
  pairKey,
  planFor,
  removeWatchedPair,
  setDailyBias,
  setHtfBias,
  summarizeDay,
  tradeFit,
} from './daily';

const now = '2026-11-07T08:00:00.000Z';

function trade(fields: Partial<Trade> & { direction?: 'long' | 'short' | null }) {
  return {
    id: 't',
    date: '2026-11-07',
    pair: null,
    resultR: null,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    direction: null,
    ...fields,
  };
}

describe('pairs', () => {
  it('treats spelling variants as the same pair', () => {
    expect(pairKey('eur/usd ')).toBe('EURUSD');
    expect(pairKey(null)).toBe('');
  });

  it('adds a pair once, in upper case, and removes it', () => {
    let pairs = addWatchedPair([], 'eurusd');
    pairs = addWatchedPair(pairs, 'EUR/USD');
    pairs = addWatchedPair(pairs, 'gbpusd');
    expect(pairs).toEqual(['EURUSD', 'GBPUSD']);
    expect(removeWatchedPair(pairs, 'eurusd')).toEqual(['GBPUSD']);
    expect(() => addWatchedPair(pairs, '  ')).toThrow();
    expect(() => addWatchedPair(pairs, '///')).toThrow('letter or digit');
    expect(() => addWatchedPair(pairs, '€-€')).toThrow('letter or digit');
    expect(() => addWatchedPair(pairs, 'X'.repeat(21))).toThrow();
  });
});

describe('daily bias', () => {
  it('keeps one bias per pair per day; the last choice counts and clearing removes it', () => {
    let plans = setDailyBias([], '2026-11-06', 'EURUSD', 'shortsOnly', now);
    plans = setDailyBias(plans, '2026-11-07', 'EURUSD', 'longsOnly', now);
    plans = setDailyBias(plans, '2026-11-07', 'GBPUSD', 'shortsOnly', now);
    plans = setDailyBias(plans, '2026-11-07', 'eur/usd', 'noTrade', now); // changed midday
    expect(planFor(plans, '2026-11-07', 'EURUSD')?.bias).toBe('noTrade');
    expect(planFor(plans, '2026-11-07', 'GBPUSD')?.bias).toBe('shortsOnly');
    expect(planFor(plans, '2026-11-06', 'EURUSD')?.bias).toBe('shortsOnly');
    expect(planFor(plans, '2026-11-06', 'GBPUSD')).toBeNull();
    const cleared = setDailyBias(plans, '2026-11-07', 'EURUSD', null, now);
    expect(planFor(cleared, '2026-11-07', 'EURUSD')).toBeNull();
    expect(planFor(cleared, '2026-11-07', 'GBPUSD')?.bias).toBe('shortsOnly');
  });
});

describe('HTF bias', () => {
  it('applies a month bias to every day of that month and a week bias to its week', () => {
    let biases = setHtfBias([], 'month', '2026-11-02', 'EURUSD', 'bullish', now);
    biases = setHtfBias(biases, 'week', '2026-11-03', 'EURUSD', 'bearish', now);
    expect(monthStartOf('2026-11-18')).toBe('2026-11-01');
    expect(htfBiasFor(biases, 'month', '2026-11-30', 'EURUSD')).toBe('bullish');
    expect(htfBiasFor(biases, 'month', '2026-11-30', 'GBPUSD')).toBeNull();
    expect(htfBiasFor(biases, 'month', '2026-12-01', 'EURUSD')).toBeNull();
    expect(htfBiasFor(biases, 'week', '2026-11-08', 'EURUSD')).toBe('bearish'); // Sunday
    expect(htfBiasFor(biases, 'week', '2026-11-09', 'EURUSD')).toBeNull(); // next Monday
  });

  it('replaces the period’s direction per pair and can clear it', () => {
    let biases = setHtfBias([], 'week', '2026-11-03', 'EURUSD', 'bearish', now);
    biases = setHtfBias(biases, 'week', '2026-11-04', 'GBPUSD', 'bullish', now);
    biases = setHtfBias(biases, 'week', '2026-11-05', 'EURUSD', 'range', now);
    expect(biases).toHaveLength(2);
    expect(htfBiasFor(biases, 'week', '2026-11-02', 'EURUSD')).toBe('range');
    expect(setHtfBias(biases, 'week', '2026-11-02', 'GBPUSD', null, now)).toHaveLength(1);
  });
});

describe('agreementWithWeek', () => {
  it.each([
    ['longsOnly', 'bullish', 'agrees'],
    ['shortsOnly', 'bearish', 'agrees'],
    ['longsOnly', 'bearish', 'against'],
    ['shortsOnly', 'bullish', 'against'],
    ['noTrade', 'bullish', 'none'],
    ['longsOnly', 'range', 'none'],
    [null, 'bullish', 'none'],
    ['longsOnly', null, 'none'],
  ] as const)('today %s, week %s → %s', (today, week, result) => {
    expect(agreementWithWeek(today, week)).toBe(result);
  });
});

describe('biasFit and summarizeDay', () => {
  it.each([
    ['longsOnly', 'long', 'with'],
    ['longsOnly', 'short', 'against'],
    ['shortsOnly', 'short', 'with'],
    ['noTrade', 'long', 'against'],
    ['noTrade', null, 'against'],
    ['longsOnly', null, 'unknown'],
    [null, 'long', 'unknown'],
  ] as const)('bias %s, trade %s → %s', (bias, direction, fit) => {
    expect(biasFit(bias, direction)).toBe(fit);
  });

  it('counts trades with, against and of unknown fit', () => {
    expect(summarizeDay('shortsOnly', ['short', 'long', null])).toEqual({
      trades: 3,
      with: 1,
      against: 1,
      unknown: 1,
    });
  });
});

describe('a trade and the bias of its own pair', () => {
  let plans = setDailyBias([], '2026-11-07', 'EURUSD', 'longsOnly', now);
  plans = setDailyBias(plans, '2026-11-07', 'GBPUSD', 'shortsOnly', now);

  it('uses the bias of the trade’s pair', () => {
    expect(tradeFit(plans, trade({ pair: 'GBP/USD', direction: 'short' }))).toBe('with');
    expect(tradeFit(plans, trade({ pair: 'EURUSD', direction: 'short' }))).toBe('against');
    expect(tradeFit(plans, trade({ pair: 'USDJPY', direction: 'short' }))).toBe('unknown');
  });

  it('matches a trade without a pair only when one pair had a bias that day', () => {
    expect(biasForTrade(plans, trade({}))).toBeNull();
    const one = setDailyBias([], '2026-11-07', 'EURUSD', 'longsOnly', now);
    expect(biasForTrade(one, trade({}))).toBe('longsOnly');
  });
});

describe('kept no-trade decisions', () => {
  it('keeps a pair’s no-trade day unless that pair (or an unnamed pair) was traded', () => {
    let plans = setDailyBias([], '2026-11-05', 'EURUSD', 'noTrade', now);
    plans = setDailyBias(plans, '2026-11-06', 'EURUSD', 'noTrade', now);
    plans = setDailyBias(plans, '2026-11-06', 'GBPUSD', 'noTrade', now);
    plans = setDailyBias(plans, '2026-11-07', 'EURUSD', 'noTrade', now);
    plans = setDailyBias(plans, '2026-11-07', 'GBPUSD', 'longsOnly', now);
    const trades = [
      trade({ date: '2026-11-06', pair: 'GBPUSD' }),
      trade({ date: '2026-11-07', pair: null }),
    ];
    expect(keptNoTrades(plans, trades).map((p) => `${p.date} ${p.pair}`)).toEqual([
      '2026-11-05 EURUSD',
      '2026-11-06 EURUSD',
    ]);
    expect([...keptNoTradeDates(plans, trades)]).toEqual(['2026-11-05']); // 6th had a trade
  });
});
