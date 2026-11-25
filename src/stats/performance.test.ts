import type { Trade } from '../import/trades';
import {
  cumulativeR,
  filterByTimeframe,
  localToday,
  mistakePatterns,
  processWinRate,
  sampleSize,
  timeframeStart,
} from './performance';

function trade(fields: Partial<Trade>): Trade {
  return {
    id: 'T',
    date: '2026-10-01',
    pair: 'EURUSD',
    resultR: null,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    ...fields,
  };
}

describe('filterByTimeframe', () => {
  const dates = [
    '2026-04-30',
    '2026-05-01',
    '2026-05-02',
    '2026-10-01',
    '2026-10-02',
    '2026-10-25',
    '2026-10-26',
    '2026-11-01',
    '2026-11-02',
  ];
  const trades = dates.map((date) => trade({ id: date, date }));
  const ids = (list: Trade[]) => list.map((t) => t.id);
  const today = '2026-11-01';

  it('"Last week" is today and the 6 days before it', () => {
    expect(ids(filterByTimeframe(trades, 'week', today))).toEqual(['2026-10-26', '2026-11-01']);
  });

  it('"Last month" starts the day after the same date last month', () => {
    expect(ids(filterByTimeframe(trades, 'month', today))).toEqual([
      '2026-10-02',
      '2026-10-25',
      '2026-10-26',
      '2026-11-01',
    ]);
  });

  it('"Last 6 months" starts the day after the same date 6 months ago', () => {
    expect(ids(filterByTimeframe(trades, '6months', today))[0]).toBe('2026-05-02');
  });

  it('never includes trades dated after today', () => {
    expect(ids(filterByTimeframe(trades, 'week', today))).not.toContain('2026-11-02');
  });

  it('"All time" keeps everything', () => {
    expect(filterByTimeframe(trades, 'all', today)).toHaveLength(dates.length);
  });
});

describe('timeframeStart', () => {
  it.each([
    ['month', '2026-03-31', '2026-03-01'], // Feb 28 + 1 day
    ['month', '2028-03-31', '2028-03-01'], // leap year: Feb 29 + 1 day
    ['month', '2026-01-15', '2025-12-16'], // across a year boundary
    ['6months', '2026-08-31', '2026-03-01'], // Feb 28 + 1 day
    ['week', '2026-03-03', '2026-02-25'],
  ] as const)('%s ending %s starts %s', (timeframe, today, expected) => {
    expect(timeframeStart(timeframe, today)).toBe(expected);
  });
});

describe('processWinRate', () => {
  it('leaves unknown process out instead of counting it as a loss', () => {
    expect(
      processWinRate([
        trade({ processWin: true }),
        trade({ processWin: false }),
        trade({ processWin: null }),
      ]),
    ).toEqual({ wins: 1, assessed: 2, rate: 0.5 });
  });

  it('has no rate when nothing was assessed', () => {
    expect(processWinRate([trade({})])).toEqual({ wins: 0, assessed: 0, rate: null });
  });
});

describe('cumulativeR', () => {
  it('adds results in date order and skips unknown results', () => {
    const points = cumulativeR([
      trade({ date: '2026-10-03', resultR: -1 }),
      trade({ date: '2026-10-01', resultR: 3 }),
      trade({ date: '2026-10-02', resultR: null }),
      trade({ date: '2026-10-04', resultR: 0.1 }),
      trade({ date: '2026-10-05', resultR: 0.2 }),
    ]);
    expect(points.map((p) => [p.date, p.cumulativeR])).toEqual([
      ['2026-10-01', 3],
      ['2026-10-03', 2],
      ['2026-10-04', 2.1],
      ['2026-10-05', 2.3],
    ]);
  });
});

describe('sampleSize', () => {
  it.each([
    [0, 'too few'],
    [4, 'too few'],
    [5, 'very small'],
    [9, 'very small'],
    [10, 'limited'],
    [19, 'limited'],
    [20, 'usable'],
  ])('%p trades -> %p', (n, expected) => {
    expect(sampleSize(n)).toBe(expected);
  });
});

describe('localToday', () => {
  it('formats the local date', () => {
    expect(localToday(new Date(2026, 9, 5, 23, 30))).toBe('2026-10-05');
  });
});

describe('mistakePatterns', () => {
  it('counts each type once per trade, most frequent first', () => {
    expect(
      mistakePatterns([
        trade({ mistakeTypes: ['FOMO / Chase', 'HTF / Bias'] }),
        trade({ mistakeTypes: ['HTF / Bias', 'HTF / Bias'] }),
        trade({ mistakeTypes: [] }), // explicit None
      ]),
    ).toEqual({
      recorded: 3,
      counts: [
        { type: 'HTF / Bias', count: 2 },
        { type: 'FOMO / Chase', count: 1 },
      ],
    });
  });

  it('leaves trades without recorded mistakes out of the base', () => {
    expect(
      mistakePatterns([trade({ mistakeTypes: null }), trade({ mistakeTypes: ['Risk'] })]),
    ).toEqual({
      recorded: 1,
      counts: [{ type: 'Risk', count: 1 }],
    });
  });
});
