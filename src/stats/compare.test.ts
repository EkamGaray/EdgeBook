import { importTrades, type Trade } from '../import/trades';
import { isWin, summarize } from './compare';
import { groupTrades, COMPARISON_FIELDS } from './insights';
const compareSmt = (trades: Trade[]) => groupTrades(trades, COMPARISON_FIELDS[0]);

// Builds a made-up trade; tests only fill in the fields they care about.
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

describe('isWin', () => {
  it('counts only results above 0R as a win', () => {
    expect(isWin(3)).toBe(true);
    expect(isWin(0.25)).toBe(true);
    expect(isWin(0)).toBe(false);
    expect(isWin(-1)).toBe(false);
  });
});

describe('summarize', () => {
  it('computes trade count, win rate and average R', () => {
    const stats = summarize('Group', [
      trade({ resultR: 3 }),
      trade({ resultR: -1 }),
      trade({ resultR: -1 }),
      trade({ resultR: 0 }),
    ]);
    expect(stats).toEqual({
      label: 'Group',
      trades: 4,
      withResult: 4,
      wins: 1,
      winRate: 0.25,
      averageR: 0.25,
    });
  });

  it('leaves trades without a known result out of the rates, but counts them', () => {
    const stats = summarize('Group', [trade({ resultR: 2 }), trade({ resultR: null })]);
    expect(stats).toMatchObject({ trades: 2, withResult: 1, winRate: 1, averageR: 2 });
  });

  it('has no rates for an empty group instead of dividing by zero', () => {
    expect(summarize('Empty', [])).toMatchObject({ trades: 0, winRate: null, averageR: null });
  });

  it('has no rates when a nonempty group has no known results', () => {
    expect(summarize('Unknown results', [trade({}), trade({})])).toEqual({
      label: 'Unknown results',
      trades: 2,
      withResult: 0,
      wins: 0,
      winRate: null,
      averageR: null,
    });
  });
});

describe('compareSmt', () => {
  it('applies the import rules before comparing synthetic Notion rows', () => {
    const header =
      'Trade ID,Account,Date,Pair,Result,RR,SMT?,Setup,Keylevel,Process Win,Mistake Type,Taken?';
    const { trades } = importTrades(
      [
        header,
        'A,Funded,"October 1, 2026",EURUSD,+3R,1:3,Yes,,,No,None,No',
        'B,Funded,"October 1, 2026",EURUSD,0R,1:3,Yes,,,Yes,None,Yes',
        'C,Funded,"October 1, 2026",EURUSD,,1:3,Yes,,,Yes,None,Yes',
        'D,Funded,"October 1, 2026",EURUSD,-1R,1:3,No,,,Yes,None,Yes',
        'E,Funded,"September 27, 2026",EURUSD,+2R,1:3,No,,,Yes,,Yes',
        'F,Funded,"October 1, 2026",EURUSD,0R,1:3,Maybe,,,Yes,,Yes',
        'G,Live,"October 1, 2026",EURUSD,+9R,1:3,Yes,,,Yes,None,Yes',
        'H,,"October 1, 2026",EURUSD,+9R,1:3,Yes,,,Yes,None,Yes',
      ].join('\r\n'),
    );
    expect(compareSmt(trades)).toEqual([
      { label: 'SMT', trades: 3, withResult: 2, wins: 1, winRate: 0.5, averageR: 1.5 },
      { label: 'No SMT', trades: 1, withResult: 1, wins: 0, winRate: 0, averageR: -1 },
      { label: 'SMT unknown', trades: 2, withResult: 2, wins: 1, winRate: 0.5, averageR: 1 },
    ]);
  });

  it('keeps SMT unknown separate from no SMT', () => {
    const groups = compareSmt([
      trade({ smt: true, resultR: 3 }),
      trade({ smt: false, resultR: -1 }),
      trade({ smt: null, resultR: -1 }),
      trade({ smt: null, resultR: 3 }),
    ]);
    expect(groups.map((group) => [group.label, group.trades, group.wins])).toEqual([
      ['SMT', 1, 1],
      ['No SMT', 1, 0],
      ['SMT unknown', 2, 1],
    ]);
  });
});
