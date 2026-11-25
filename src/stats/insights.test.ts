import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import {
  COMPARISON_FIELDS,
  comparisonFields,
  groupTrades,
  nothingRecorded,
  processOutcome,
  recurringMistakes,
} from './insights';
import { sampleSize } from './performance';
function trade(fields: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: 'synthetic',
    date: '2026-11-04',
    pair: null,
    resultR: null,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    source: 'journal',
    direction: null,
    session: null,
    emotions: '',
    reflection: '',
    notionTradeId: null,
    ...NOT_ASSESSED,
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    accountId: 'funded',
    amount: null,
    ...fields,
  };
}
it('groups by any supplied definition, deduplicates overlap, and preserves unknown', () => {
  const groups = groupTrades(
    [trade({ setups: ['A', 'B', 'A'], resultR: 2 }), trade(), trade({ setups: ['B'], resultR: 0 })],
    COMPARISON_FIELDS[4],
  );
  expect(groups.map((g) => [g.label, g.trades, g.winRate, g.averageR])).toEqual([
    ['B', 2, 0.5, 1],
    ['A', 1, 1, 2],
    ['Unknown', 1, null, null],
  ]);
  expect(
    groupTrades([trade()], { label: 'Custom', groups: () => ['Custom group'] })[0].trades,
  ).toBe(1);
});
it('defines all ten fields and keeps missing values separate', () => {
  expect(COMPARISON_FIELDS.map((f) => f.label)).toEqual([
    'SMT',
    'Pair',
    'Session',
    'Direction',
    'Setup (older trades)',
    'Key level',
    'Followed HTF bias',
    'Model trade',
    'Entry type',
    'HTF DOL',
  ]);
  // Without the field filled in, the only group with trades is Unknown (Yes/No
  // fields also list their fixed Yes and No groups, with 0 trades).
  for (const field of COMPARISON_FIELDS.slice(1))
    expect(groupTrades([trade()], field).find((g) => g.trades > 0)?.label).toBe('Unknown');
  expect(
    groupTrades(
      [
        trade({ date: '2026-09-20', smt: true }),
        trade({ date: '2026-09-20', smt: false }),
        trade({ date: '2026-09-20', smt: null }),
      ],
      COMPARISON_FIELDS[0],
    ).map((g) => g.trades),
  ).toEqual([1, 1, 1]);
});
it('counts missing results as trades but excludes them from rates', () => {
  expect(
    groupTrades(
      [trade({ pair: 'DEMO', resultR: 2 }), trade({ pair: 'DEMO' })],
      COMPARISON_FIELDS[1],
    )[0],
  ).toMatchObject({ trades: 2, withResult: 1, winRate: 1, averageR: 2 });
});
it('counts mistake tags once and uses recorded trades including None as the base', () => {
  const stats = recurringMistakes([
    trade({ mistakeTypes: ['A', 'B', 'A'], resultR: 3 }),
    trade({ mistakeTypes: ['A'], resultR: -1 }),
    trade({ mistakeTypes: [] }),
    trade({ resultR: 100 }),
  ]);
  expect(stats).toEqual({
    recorded: 3,
    notRecorded: 1,
    noMistake: 1,
    groups: [
      { type: 'A', count: 2, share: 2 / 3, withResult: 2, netR: 2 },
      { type: 'B', count: 1, share: 1 / 3, withResult: 1, netR: 3 },
    ],
  });
  expect(recurringMistakes([trade({ mistakeTypes: ['X'] })]).groups[0].netR).toBeNull();
  expect(recurringMistakes([]).groups).toEqual([]);
});
it('keeps the four boxes distinct from missing process, zero and unknown results', () => {
  const stats = processOutcome([
    trade({ processWin: true, resultR: 2 }),
    trade({ processWin: true, resultR: -1 }),
    trade({ processWin: false, resultR: 2 }),
    trade({ processWin: false, resultR: -1 }),
    trade({ processWin: true, resultR: 0 }),
    trade({ resultR: 2 }),
    trade(),
  ]);
  expect(stats.boxes.map((b) => b.count)).toEqual([1, 1, 1, 1]);
  expect(stats).toMatchObject({ notAssessed: 2, breakeven: 1, unknownResult: 1 });
});
it.each([
  [4, 'too few'],
  [5, 'very small'],
  [9, 'very small'],
  [10, 'limited'],
  [19, 'limited'],
  [20, 'usable'],
] as const)('labels sample size %s', (n, label) => expect(sampleSize(n)).toBe(label));

it('reads context labels from a complete synthetic journal entry', () => {
  const entry = trade({
    pair: 'DEMO/USD',
    session: 'London',
    direction: 'short',
    setups: ['Demo setup'],
    keyLevel: 'Demo level',
  });
  expect(
    COMPARISON_FIELDS.slice(1, 6).map((field) => groupTrades([entry], field)[0].label),
  ).toEqual(['DEMO/USD', 'London', 'Short', 'Demo setup', 'Demo level']);
});

it('ranks by count, then label, always keeping Unknown last', () => {
  const entries = [
    trade(),
    trade(),
    trade(),
    trade({ pair: 'B' }),
    trade({ pair: 'A' }),
    trade({ pair: 'C' }),
    trade({ pair: 'C' }),
  ];
  const field = COMPARISON_FIELDS[1];
  expect(groupTrades(entries, field).map((g) => g.label)).toEqual(['C', 'A', 'B', 'Unknown']);
  expect(groupTrades([...entries].reverse(), field).map((g) => g.label)).toEqual([
    'C',
    'A',
    'B',
    'Unknown',
  ]);
  expect(groupTrades(entries, { ...field, initialGroups: ['B', 'A'] }).map((g) => g.label)).toEqual(
    ['B', 'A', 'C', 'Unknown'],
  );
});

describe('nothingRecorded', () => {
  const field = (label: string) => COMPARISON_FIELDS.find((f) => f.label === label)!;

  it('is true when every trade is unknown for the field', () => {
    const trades = [trade({ resultR: 1 }), trade({ resultR: -1 })];
    expect(nothingRecorded(groupTrades(trades, field('Session')))).toBe(true);
    expect(nothingRecorded(groupTrades([trade({ smt: null })], field('SMT')))).toBe(true);
  });

  it('is false once one trade has a value, and for no trades at all', () => {
    expect(
      nothingRecorded(groupTrades([trade({ smt: true }), trade({ smt: null })], field('SMT'))),
    ).toBe(false);
    expect(nothingRecorded(groupTrades([], field('Session')))).toBe(false);
  });
});

describe('Trade Log comparisons (decision 23)', () => {
  const field = (label: string) => COMPARISON_FIELDS.find((f) => f.label === label)!;

  it('keeps Yes, No and Unknown apart for Followed HTF bias and Model trade', () => {
    const trades = [
      trade({ followedHtfBias: true, model: true, resultR: 2 }),
      trade({ followedHtfBias: false, model: null, resultR: -1 }),
      trade({ followedHtfBias: null, model: false, resultR: -1 }),
    ];
    expect(groupTrades(trades, field('Followed HTF bias')).map((g) => [g.label, g.trades])).toEqual(
      [
        ['Yes', 1],
        ['No', 1],
        ['Unknown', 1],
      ],
    );
    expect(groupTrades(trades, field('Model trade')).map((g) => g.label)).toEqual([
      'Yes',
      'No',
      'Unknown',
    ]);
  });

  it('groups entry types and overlapping HTF DOL values', () => {
    const trades = [
      trade({ entryType: '15M OB', htfDol: ['PWL', 'Daily FVG'] }),
      trade({ entryType: '15M OB', htfDol: ['PWL'] }),
    ];
    expect(groupTrades(trades, field('Entry type'))[0]).toMatchObject({
      label: '15M OB',
      trades: 2,
    });
    expect(groupTrades(trades, field('HTF DOL')).map((g) => [g.label, g.trades])).toEqual([
      ['PWL', 2],
      ['Daily FVG', 1],
    ]);
  });
});

it('suggests the CSV recovery only for fields it can fill', () => {
  const recoverable = ['Session', 'Followed HTF bias', 'Model trade', 'Entry type', 'HTF DOL'];
  for (const field of COMPARISON_FIELDS) {
    if (!field.missingHint) continue;
    expect(field.missingHint.includes('Fill missing context')).toBe(
      recoverable.includes(field.label),
    );
  }
});

it('offers only the general comparisons without the extra trade fields', () => {
  expect(comparisonFields(false).map((f) => f.label)).toEqual([
    'Pair',
    'Session',
    'Direction',
    'Setup (older trades)',
  ]);
  expect(comparisonFields(true)).toBe(COMPARISON_FIELDS);
});
