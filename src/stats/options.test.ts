import { EMPTY_OPTIONS, addOption, cleanOption, removeOption, visibleOptions } from './options';

describe('the trader’s own option lists', () => {
  it('start empty and keep options in the order they were added, once each', () => {
    let options = addOption(EMPTY_OPTIONS, 'pair', ' EURUSD ');
    options = addOption(options, 'pair', 'GBPUSD');
    options = addOption(options, 'pair', 'EURUSD');
    expect(options.pair).toEqual(['EURUSD', 'GBPUSD']);
    expect(options.setup).toEqual([]);
  });

  it('removes an option from its own list only', () => {
    let options = addOption(EMPTY_OPTIONS, 'setup', '4H CRT');
    options = addOption(options, 'keyLevel', '4H CRT');
    options = removeOption(options, 'setup', '4H CRT');
    expect(options.setup).toEqual([]);
    expect(options.keyLevel).toEqual(['4H CRT']);
  });

  it('stores result buttons as plain numbers and refuses anything else', () => {
    expect(cleanOption('result', '+3')).toBe('3');
    expect(cleanOption('result', '-1.50')).toBe('-1.5');
    expect(() => cleanOption('result', '3R')).toThrow(/number of R/);
  });

  it('refuses empty, too long, and "None" as a mistake type', () => {
    expect(() => cleanOption('pair', '  ')).toThrow(/Type something/);
    expect(() => cleanOption('setup', 'x'.repeat(41))).toThrow(/under 40/);
    expect(() => cleanOption('mistake', 'none')).toThrow(/no mistake/);
  });
});

describe('visibleOptions', () => {
  const pairs = Array.from({ length: 10 }, (_, i) => `A0${i}`);

  it('shows a chosen option from far down the list before "More…" (single and multiple)', () => {
    expect(visibleOptions([], ['A09'], pairs, false).shown.slice(0, 1)).toEqual(['A09']);
    const multiple = visibleOptions([], ['A08', 'A09'], pairs, false);
    expect(multiple.shown).toHaveLength(8);
    expect(multiple.shown.slice(0, 2)).toEqual(['A08', 'A09']);
    expect(multiple.hidden).toBe(2);
  });

  it('keeps fixed chips first, values from older trades visible, and each value once', () => {
    expect(visibleOptions(['None'], ['Old', 'A01'], ['A01', 'A02'], false).shown).toEqual([
      'None',
      'Old',
      'A01',
      'A02',
    ]);
  });

  it('shows everything when expanded', () => {
    expect(visibleOptions([], [], pairs, true)).toEqual({ shown: pairs, hidden: 0 });
  });
});
