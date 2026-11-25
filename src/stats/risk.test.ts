import type { Trade } from '../import/trades';
import { riskStats } from './risk';

// Synthetic trades only.
function trade(date: string, resultR: number | null): Trade {
  return {
    id: date,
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

describe('riskStats', () => {
  it('averages wins and losses separately; 0R and unknown results are neither', () => {
    const stats = riskStats([
      trade('2026-10-01', 3),
      trade('2026-10-02', 2),
      trade('2026-10-03', -1),
      trade('2026-10-04', 0),
      trade('2026-10-05', null),
    ]);
    expect(stats).toMatchObject({ averageWin: 2.5, wins: 2, averageLoss: -1, losses: 1 });
  });

  it('finds the deepest drop from a peak of the running total, with its dates', () => {
    const stats = riskStats([
      trade('2026-10-01', 3), // peak 3
      trade('2026-10-02', -1),
      trade('2026-10-03', -1),
      trade('2026-10-04', -1), // 0: drop of 3 from the peak
      trade('2026-10-05', 5), // new peak 5
      trade('2026-10-06', -1),
    ]);
    expect(stats).toMatchObject({
      maxDrawdown: -3,
      drawdownFrom: '2026-10-01',
      drawdownTo: '2026-10-04',
      longestLosingRun: 3,
    });
  });

  it('counts a drop from the start (no peak yet) and uses date order', () => {
    const stats = riskStats([
      trade('2026-10-03', 2),
      trade('2026-10-01', -1),
      trade('2026-10-02', -1),
    ]);
    expect(stats).toMatchObject({
      maxDrawdown: -2,
      drawdownFrom: '2026-10-01',
      drawdownTo: '2026-10-02',
      longestLosingRun: 2,
    });
  });

  it('ends a losing run at a breakeven trade, and says nothing without results', () => {
    expect(
      riskStats([trade('2026-10-01', -1), trade('2026-10-02', 0), trade('2026-10-03', -1)])
        .longestLosingRun,
    ).toBe(1);
    expect(riskStats([trade('2026-10-01', null)])).toEqual({
      averageWin: null,
      wins: 0,
      averageLoss: null,
      losses: 0,
      maxDrawdown: 0,
      drawdownFrom: null,
      drawdownTo: null,
      longestLosingRun: 0,
    });
  });
});
