import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import { setDailyBias } from './daily';
import {
  AGAINST_BIAS,
  buildMonthlyReview,
  completedMonths,
  contributorLabel,
  monthProblem,
  monthSummary,
  nextMonth,
  previousMonth,
  topNegative,
  topPositive,
} from './monthly';

// Synthetic journal entries only.
function entry(fields: Partial<JournalEntry>): JournalEntry {
  return {
    id: 'E',
    date: '2026-10-05',
    pair: 'EURUSD',
    resultR: 1,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    source: 'journal',
    direction: 'long',
    session: null,
    emotions: '',
    reflection: '',
    ...NOT_ASSESSED,
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    accountId: 'funded',
    amount: null,
    notionTradeId: null,
    ...fields,
  };
}

const now = '2026-11-02T08:00:00.000Z';

describe('months', () => {
  it('steps between months across a year boundary', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(nextMonth('2026-09')).toBe('2026-10');
    expect(previousMonth('2026-01')).toBe('2025-12');
  });

  it('lists finished months, newest first, across a year boundary', () => {
    expect(completedMonths('2026-01-15')).toEqual(['2025-12', '2025-11', '2025-10']);
  });

  it.each([
    ['2026-10', '2026-11-01', null],
    ['2026-11', '2026-11-30', /not finished/],
    ['2026-07', '2026-11-01', /last 3/],
    ['2026-13', '2026-11-01', /valid month/],
  ])('month %s on %s', (month, today, message) => {
    const problem = monthProblem(month, today, []);
    if (message === null) expect(problem).toBeNull();
    else expect(problem).toMatch(message);
  });
});

describe('80/20', () => {
  const trades = [
    entry({ setups: ['4H CRT', 'SMT DXY'], session: 'London', resultR: 3 }),
    entry({ setups: ['4H CRT'], session: 'London', resultR: 3 }),
    entry({ pair: 'GBPUSD', session: 'NY', resultR: -1, mistakeTypes: ['FOMO / Chase'] }),
    entry({ pair: 'GBPUSD', session: 'NY', resultR: -1, mistakeTypes: ['FOMO / Chase'] }),
    entry({ resultR: null, setups: ['4H CRT'] }), // unknown result: left out
  ];

  it('ranks the most positive R across setup, session, pair, key level and entry type', () => {
    expect(topPositive(trades).map((c) => [contributorLabel(c), c.netR, c.trades])).toEqual([
      ['Setup · 4H CRT', 6, 2],
      ['Pair · EURUSD', 6, 2], // ties: alphabetical by value
      ['Session · London', 6, 2],
    ]);
  });

  it('ranks the most negative R from mistakes and trades against the daily bias', () => {
    const plans = setDailyBias([], '2026-10-06', 'EURUSD', 'shortsOnly', now);
    const withAgainst = [...trades, entry({ date: '2026-10-06', direction: 'long', resultR: -1 })];
    expect(topNegative(withAgainst, plans).map((c) => [contributorLabel(c), c.netR])).toEqual([
      ['Mistake · FOMO / Chase', -2],
      [AGAINST_BIAS, -1],
    ]);
  });

  it('leaves out groups that are not negative', () => {
    expect(topNegative([entry({ resultR: 2, mistakeTypes: ['Early entry'] })], [])).toEqual([]);
  });
});

describe('monthSummary', () => {
  it('counts all trades, known results and net R; no result means no net R', () => {
    expect(
      monthSummary([entry({ resultR: 2 }), entry({ resultR: 0 }), entry({ resultR: null })]),
    ).toEqual({ trades: 3, withResult: 2, netR: 2 });
    expect(monthSummary([entry({ resultR: null })])).toEqual({
      trades: 1,
      withResult: 0,
      netR: null,
    });
    expect(monthSummary([])).toEqual({ trades: 0, withResult: 0, netR: null });
  });
});

describe('buildMonthlyReview', () => {
  it('snapshots the month and trims the decisions', () => {
    const review = buildMonthlyReview(
      { month: '2026-10', increase: ' Setup · 4H CRT ', reduce: 'FOMO', paragraph: '' },
      {
        entries: [
          entry({ resultR: 3, setups: ['4H CRT'] }),
          entry({ date: '2026-11-01', resultR: -5 }),
        ],
        plans: [],
        reviews: [],
        id: 'M1',
        now,
        today: '2026-11-02',
      },
    );
    expect(review).toMatchObject({
      month: '2026-10',
      trades: 1,
      withResult: 1,
      netR: 3,
      increase: 'Setup · 4H CRT',
      reduce: 'FOMO',
    });
    expect(review.positive[0]).toMatchObject({ value: '4H CRT', netR: 3 });
  });

  it('refuses a second review of the same month', () => {
    const context = { entries: [], plans: [], reviews: [], id: 'M1', now, today: '2026-11-02' };
    const first = buildMonthlyReview(
      { month: '2026-10', increase: '', reduce: '', paragraph: '' },
      context,
    );
    expect(() =>
      buildMonthlyReview(
        { month: '2026-10', increase: '', reduce: '', paragraph: '' },
        { ...context, reviews: [first] },
      ),
    ).toThrow(/already/);
  });
});
