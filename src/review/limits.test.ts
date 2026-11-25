import type { Trade } from '../import/trades';
import { DEFAULT_LIMITS, dayLimits, isValidLimits, parseDailyStop, parseMaxTrades } from './limits';

// Synthetic trades only.
function trade(date: string, resultR: number | null): Trade {
  return {
    id: `${date}-${resultR}`,
    date,
    pair: 'EURUSD',
    resultR,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
  };
}

const day = '2026-11-11';

describe('dayLimits', () => {
  it('starts the day open', () => {
    expect(dayLimits([trade('2026-11-10', -2)], day, DEFAULT_LIMITS)).toEqual({
      trades: 0,
      netR: null,
      unknownResults: 0,
      tradesLeft: 2,
      status: 'open',
    });
  });

  it('warns at the last trade and stops at the maximum', () => {
    expect(dayLimits([trade(day, 1)], day, DEFAULT_LIMITS)).toMatchObject({
      tradesLeft: 1,
      status: 'lastTrade',
    });
    expect(dayLimits([trade(day, 1), trade(day, 3)], day, DEFAULT_LIMITS)).toMatchObject({
      netR: 4,
      tradesLeft: 0,
      status: 'maxReached',
    });
  });

  it('stops at the daily loss, counting known results only', () => {
    const limits = { maxTrades: null, dailyStopR: 2 };
    expect(dayLimits([trade(day, -1), trade(day, -1)], day, limits)).toMatchObject({
      netR: -2,
      tradesLeft: null,
      status: 'stopHit',
    });
    expect(dayLimits([trade(day, -1), trade(day, null)], day, limits)).toMatchObject({
      netR: -1,
      unknownResults: 1,
      status: 'open',
    });
  });

  it('has no limits when none are set', () => {
    const none = { maxTrades: null, dailyStopR: null };
    expect(dayLimits([trade(day, -5)], day, none).status).toBe('open');
  });
});

describe('editing the limits', () => {
  it('reads the numbers and refuses nonsense', () => {
    expect(parseMaxTrades(' 3 ')).toBe(3);
    expect(parseMaxTrades('')).toBeNull();
    expect(() => parseMaxTrades('1.5')).toThrow();
    expect(() => parseMaxTrades('0')).toThrow();
    expect(parseDailyStop('−2R')).toBe(2);
    expect(parseDailyStop('-1.5')).toBe(1.5);
    expect(parseDailyStop('2')).toBe(2);
    expect(parseDailyStop('')).toBeNull();
    expect(() => parseDailyStop('lots')).toThrow();
    for (const signOnly of ['R', 'r', '-', '−', '-R', '−R', ' − R ']) {
      expect(() => parseDailyStop(signOnly)).toThrow('daily stop');
    }
    expect(parseDailyStop('   ')).toBeNull();
    expect(parseDailyStop('−2R')).toBe(2);
  });

  it('checks saved limits', () => {
    expect(isValidLimits(DEFAULT_LIMITS)).toBe(true);
    expect(isValidLimits({ maxTrades: 0, dailyStopR: null })).toBe(false);
    expect(isValidLimits({ maxTrades: null, dailyStopR: Infinity })).toBe(false);
  });
});
