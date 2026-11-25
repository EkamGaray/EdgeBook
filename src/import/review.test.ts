import { parseCsv } from './csv';
import { NO_TRADE_LOG_EXTRAS, importTrades, parseNotionDate } from './trades';

// Synthetic review cases only; no private journal data.
const header =
  'Trade ID,Account,Date,Pair,Result,RR,SMT?,Setup,Keylevel,Process Win,Mistake Type,Taken?';

describe('product decisions 3–4: review coverage', () => {
  it('uses Account rather than Taken? and preserves unknown checkbox values', () => {
    const result = importTrades(
      [
        header,
        'Synthetic1,Funded,"October 1, 2026",EURUSD,+3R,1:3,Maybe,,,Maybe,,No',
        'Synthetic2,Live,"October 1, 2026",EURUSD,+3R,1:3,Yes,,,Yes,None,Yes',
      ].join('\n'),
    );
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0]).toMatchObject({
      id: 'Synthetic1',
      smt: null,
      processWin: null,
      mistakeTypes: null,
    });
    expect(result.skipped).toEqual([
      { rowNumber: 3, tradeId: 'Synthetic2', reason: 'not a Funded trade' },
    ]);
  });

  it('keeps pre-cutoff SMT unknown even when the checkbox is Yes', () => {
    const result = importTrades(
      [header, 'Synthetic1,Funded,"September 27, 2026",EURUSD,+3R,1:3,Yes,,,Yes,None,Yes'].join(
        '\n',
      ),
    );
    expect(result.trades[0].smt).toBeNull();
  });
});

describe('review regressions', () => {
  it('rejects an impossible calendar date instead of returning a dated trade', () => {
    expect(parseNotionDate('February 31, 2026')).toBeNull();
  });

  it('reports an unclosed quote rather than swallowing the next CSV row', () => {
    expect(() => parseCsv('id,Setup\nSynthetic1,"unfinished\nSynthetic2,CRT')).toThrow(
      'The CSV file is damaged: a quoted cell is never closed.',
    );
  });

  it.each(['February 31, 2026', 'April 31, 2026', 'February 29, 2026'])(
    'skips %s with an explicit reason and still imports the following valid row',
    (date) => {
      const result = importTrades(
        [
          header,
          `Invalid,Funded,"${date}",EURUSD,+3R,1:3,Yes,,,Yes,None,Yes`,
          'Valid,Funded,"February 29, 2028",EURUSD,+3R,1:3,Yes,,,Yes,None,Yes',
        ].join('\r\n'),
      );
      expect(result.skipped).toEqual([
        { rowNumber: 2, tradeId: 'Invalid', reason: 'no valid date' },
      ]);
      expect(result.trades).toEqual([
        {
          id: 'Valid',
          date: '2028-02-29',
          pair: 'EURUSD',
          resultR: 3,
          plannedRR: 3,
          smt: true,
          setups: [],
          keyLevel: null,
          processWin: true,
          mistakeTypes: [],
          ...NO_TRADE_LOG_EXTRAS,
          direction: null,
          session: null,
          emotions: '',
          reflection: '',
        },
      ]);
    },
  );

  it('preserves valid CRLF multiline cells, escaped quotes, and following records', () => {
    expect(parseCsv('id,Reflection\r\nOne,"first\r\nsecond ""quoted"""\r\nTwo,plain')).toEqual([
      ['id', 'Reflection'],
      ['One', 'first\r\nsecond "quoted"'],
      ['Two', 'plain'],
    ]);
  });
});
