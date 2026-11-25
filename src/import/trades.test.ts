import {
  NO_TRADE_LOG_EXTRAS,
  importTrades,
  parseNotionDate,
  parseResultR,
  parseRR,
} from './trades';

// Made-up rows in the same format as the Notion "_all.csv" export.
const HEADER =
  'Trade ID,Account,Date,Keylevel,Mistake Type,Pair,Process Win,RR,Reflection,Result,SMT?,Setup';

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join('\r\n');
}

describe('importTrades', () => {
  it('turns a Funded row into a trade', () => {
    const { trades, skipped } = importTrades(
      csv(
        'T1,Funded,"October 28, 2026 9:30 (GMT+1)",4H FVG,FOMO / Chase,EURUSD,Yes,1:3,"Calm, patient",-1R,Yes,"4H CRT, SMT GU"',
      ),
    );
    expect(skipped).toEqual([]);
    expect(trades).toEqual([
      {
        id: 'T1',
        date: '2026-10-28',
        pair: 'EURUSD',
        resultR: -1,
        plannedRR: 3,
        smt: true,
        setups: ['4H CRT', 'SMT GU'],
        keyLevel: '4H FVG',
        processWin: true,
        mistakeTypes: ['FOMO / Chase'],
        direction: null,
        session: null,
        emotions: '',
        reflection: 'Calm, patient',
        ...NO_TRADE_LOG_EXTRAS,
      },
    ]);
  });

  it('only keeps Funded trades and says why other rows were left out', () => {
    const { trades, skipped } = importTrades(
      csv(
        'T1,Live,"April 7, 2026",,,BTCUSD,No,-,,+$600,No,',
        'T2,,"April 10, 2026 11:00 (GMT+2)",,,EURUSD,,1:3,,+3R,No,',
        ',,,,,,,,,,,',
        'T4,Funded,"April 8, 2026 11:00 (GMT+2)",,,EURUSD,Yes,1:3,,-1R,No,',
      ),
    );
    expect(trades.map((trade) => trade.id)).toEqual(['T4']);
    expect(skipped).toEqual([
      { rowNumber: 2, tradeId: 'T1', reason: 'not a Funded trade' },
      { rowNumber: 3, tradeId: 'T2', reason: 'not a Funded trade' },
      { rowNumber: 4, tradeId: '', reason: 'empty row' },
    ]);
  });

  it('treats SMT as unknown before the checkbox was in use', () => {
    const { trades } = importTrades(
      csv(
        'Before,Funded,"September 27, 2026",,,EURUSD,Yes,1:3,,-1R,No,SMT GU',
        'From,Funded,"September 28, 2026",,,EURUSD,Yes,1:3,,-1R,No,',
      ),
    );
    expect(trades.map((trade) => trade.smt)).toEqual([null, false]);
  });

  it('keeps "no mistake" apart from "not recorded"', () => {
    const { trades } = importTrades(
      csv(
        'Empty,Funded,"October 1, 2026",,,EURUSD,Yes,1:3,,-1R,No,',
        'None,Funded,"October 26, 2026",,None,XAUUSD,Yes,1:3,,-1R,Yes,',
        'Two,Funded,"October 27, 2026",,"FOMO / Chase, Risk",XAUUSD,No,1:3,,-1R,Yes,',
      ),
    );
    expect(trades.map((trade) => trade.mistakeTypes)).toEqual([null, [], ['FOMO / Chase', 'Risk']]);
  });

  it('treats empty and "-" values as unknown', () => {
    const { trades } = importTrades(csv('T1,Funded,"May 12, 2026",-,,,,-,,,,'));
    expect(trades[0]).toMatchObject({
      pair: null,
      keyLevel: null,
      resultR: null,
      plannedRR: null,
      processWin: null,
      setups: [],
    });
  });

  it('skips a Funded row without a date', () => {
    const { trades, skipped } = importTrades(csv('T1,Funded,,,,EURUSD,Yes,1:3,,-1R,No,'));
    expect(trades).toEqual([]);
    expect(skipped).toEqual([{ rowNumber: 2, tradeId: 'T1', reason: 'no valid date' }]);
  });

  it('explains when a zip file was chosen instead of the CSV', () => {
    expect(() => importTrades('PK\u0003\u0004binary zip content')).toThrow(/This is a zip file/);
  });

  it('explains which columns are missing', () => {
    expect(() => importTrades('Trade ID,Account,Date\nT1,Funded,"May 1, 2026"')).toThrow(
      /Column\(s\) not found: Pair, Result, RR, SMT\?, Setup, Keylevel, Process Win, Mistake Type/,
    );
  });
});

describe('optional journal columns', () => {
  it('reads Direction, Reflection, Session and Emotions when the export has them', () => {
    const { trades } = importTrades(
      [
        'Trade ID,Account,Date,Keylevel,Mistake Type,Pair,Process Win,RR,Result,SMT?,Setup,Direction,Reflection,Session,Emotions',
        'T1,Funded,"October 2, 2026",,,EURUSD,Yes,1:3,-1R,No,,Short,"  Waited for the close.  ",London," Calm "',
        'T2,Funded,"October 3, 2026",,,EURUSD,Yes,1:3,-1R,No,,Sideways,,-,',
      ].join('\r\n'),
    );
    expect(trades.map((t) => [t.direction, t.reflection, t.session, t.emotions])).toEqual([
      ['short', 'Waited for the close.', 'London', 'Calm'],
      [null, '', null, ''],
    ]);
  });
});

describe('parseNotionDate', () => {
  it.each([
    ['April 7, 2026 7:45 (GMT+2)', '2026-04-07'],
    ['April 7, 2026', '2026-04-07'],
    ['December 31, 2026 23:59 (GMT+1)', '2026-12-31'],
    ['February 29, 2028', '2028-02-29'],
    ['February 29, 2026', null],
    ['April 31, 2026', null],
    ['April 0, 2026', null],
    ['', null],
    ['7 april 2026', null],
  ])('%p -> %p', (input, expected) => {
    expect(parseNotionDate(input)).toBe(expected);
  });
});

describe('parseResultR', () => {
  it.each([
    ['+3R', 3],
    ['-1R', -1],
    ['0R', 0],
    ['+1.25R', 1.25],
    ['+$600', null],
    ['', null],
  ])('%p -> %p', (input, expected) => {
    expect(parseResultR(input)).toBe(expected);
  });
});

describe('parseRR', () => {
  it.each([
    ['1:3', 3],
    ['1:3R', 3],
    ['1:7.4', 7.4],
    ['-', null],
    ['', null],
  ])('%p -> %p', (input, expected) => {
    expect(parseRR(input)).toBe(expected);
  });
});

describe('Trade Log extras (decision 20)', () => {
  it('reads HTF DOL, entry type, followed HTF bias and model when the export has them', () => {
    const header =
      'Trade ID,Account,Date,Pair,Result,RR,SMT?,Setup,Keylevel,Process Win,Mistake Type,HTF DOL,Entry Type,Followed HTF bias?,Model?';
    const { trades } = importTrades(
      [
        header,
        'A,Funded,"October 28, 2026",EURUSD,+3R,1:3,Yes,,,Yes,None,"PWL, Daily FVG",15M OB,Yes,Yes',
        'B,Funded,"October 29, 2026",EURUSD,-1R,1:3,Yes,,,No,None,-,,,No',
      ].join('\r\n'),
    );
    expect(trades.map((t) => [t.htfDol, t.entryType, t.followedHtfBias, t.model])).toEqual([
      [['PWL', 'Daily FVG'], '15M OB', true, true],
      [[], null, null, false],
    ]);
  });
});
