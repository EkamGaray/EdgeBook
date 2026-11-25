import type { Trade } from '../import/trades';
import { countDays, tradingCalendar, weekToDate } from './calendar';

// Synthetic trades only.
function trade(fields: Partial<Trade>): Trade {
  return {
    id: 'T',
    date: '2026-11-02',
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

describe('tradingCalendar', () => {
  const today = '2026-11-05'; // Thursday

  it('covers the last weeks Monday to Friday, ending with this week', () => {
    const calendar = tradingCalendar([], today);
    expect(calendar).toHaveLength(4);
    expect(calendar[0][0].date).toBe('2026-10-12');
    expect(calendar[3].map((d) => d.date)).toEqual([
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
    ]);
    expect(calendar[3][4].future).toBe(true);
    expect(calendar[3][3].future).toBe(false);
  });

  it('sums known results per day and keeps unknown results apart', () => {
    const calendar = tradingCalendar(
      [
        trade({ date: '2026-11-02', resultR: 2 }),
        trade({ date: '2026-11-02', resultR: -1 }),
        trade({ date: '2026-11-03', resultR: null }),
        trade({ date: '2026-11-07', resultR: 5 }), // Saturday: not shown
      ],
      today,
    );
    const [monday, tuesday, wednesday] = calendar[3];
    expect(monday).toMatchObject({ trades: 2, netR: 1 });
    expect(tuesday).toMatchObject({ trades: 1, netR: null });
    expect(wednesday).toMatchObject({ trades: 0, netR: null });
  });

  it('counts green and red days; 0R and unknown days are neither', () => {
    const calendar = tradingCalendar(
      [
        trade({ date: '2026-11-02', resultR: 1 }),
        trade({ date: '2026-11-03', resultR: -1 }),
        trade({ date: '2026-11-04', resultR: 0 }),
        trade({ date: '2026-10-30', resultR: 3 }),
      ],
      today,
    );
    expect(countDays(calendar)).toEqual({ green: 2, red: 1 });
  });

  it('leaves future days empty until their date arrives', () => {
    const trades = [
      trade({ date: '2026-11-06', resultR: 7 }), // Friday, still ahead
      trade({ date: '2026-11-05', resultR: -1 }),
    ];
    const now = tradingCalendar(trades, today);
    expect(now[3][4]).toMatchObject({ future: true, trades: 0, netR: null });
    expect(countDays(now)).toEqual({ green: 0, red: 1 });
    const friday = tradingCalendar(trades, '2026-11-06');
    expect(friday[3][4]).toMatchObject({ future: false, trades: 1, netR: 7 });
    expect(countDays(friday)).toEqual({ green: 1, red: 1 });
  });
});

describe('weekToDate', () => {
  it('counts weekday and weekend trades up to today, not future ones', () => {
    const trades = [
      trade({ date: '2026-11-02', resultR: -1 }), // Monday
      trade({ date: '2026-11-08', resultR: 5 }), // Sunday (today)
      trade({ date: '2026-11-07', resultR: null }), // Saturday, unknown result
      trade({ date: '2026-11-01', resultR: 9 }), // previous week
    ];
    expect(weekToDate(trades, '2026-11-08')).toEqual({ trades: 3, netR: 4 });
    expect(weekToDate(trades, '2026-11-05')).toEqual({ trades: 1, netR: -1 });
  });

  it('has no result when no trade this week has one', () => {
    expect(weekToDate([trade({ date: '2026-11-03', resultR: null })], '2026-11-05')).toEqual({
      trades: 1,
      netR: null,
    });
  });
});
