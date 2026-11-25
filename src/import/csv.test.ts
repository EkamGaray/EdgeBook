import { parseCsv, toRecords } from './csv';

describe('parseCsv', () => {
  it('splits rows and cells', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('handles Windows line breaks and a trailing line break', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('ignores the byte order mark Notion puts at the start', () => {
    expect(parseCsv('\uFEFFa,b\n1,2')[0]).toEqual(['a', 'b']);
  });

  it('keeps commas, line breaks and quotes inside quoted cells', () => {
    const text = 'Setup,Reflection\n"15M OB, 4H CRT","Line one\nhe said ""wait"""';
    expect(parseCsv(text)[1]).toEqual(['15M OB, 4H CRT', 'Line one\nhe said "wait"']);
  });

  it('keeps empty cells', () => {
    expect(parseCsv('a,b,c\n,,3')[1]).toEqual(['', '', '3']);
  });
});

describe('toRecords', () => {
  it('uses the first row as column names', () => {
    expect(
      toRecords([
        ['Pair', 'Result'],
        ['EURUSD', '+3R'],
      ]),
    ).toEqual([{ Pair: 'EURUSD', Result: '+3R' }]);
  });

  it('returns nothing for an empty file', () => {
    expect(toRecords([])).toEqual([]);
  });
});
