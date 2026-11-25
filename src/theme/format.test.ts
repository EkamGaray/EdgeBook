import { colors, formatPercent, formatR, resultColor } from '.';

describe('formatR', () => {
  it.each([
    [2.25, '+2.25R'],
    [-1, '\u22121R'],
    [0, '0R'],
    [-0.125, '\u22120.13R'],
    [-0.001, '0R'],
    [null, '–'],
  ])('%p -> %p', (input, expected) => {
    expect(formatR(input)).toBe(expected);
  });
});

describe('formatPercent', () => {
  it('rounds to a whole percentage and shows a dash for unknown', () => {
    expect(formatPercent(0.234)).toBe('23%');
    expect(formatPercent(0)).toBe('0%');
    expect(formatPercent(null)).toBe('–');
  });
});

describe('resultColor', () => {
  it('uses green and red only for wins and losses', () => {
    expect(resultColor(3)).toBe(colors.positive);
    expect(resultColor(-1)).toBe(colors.negative);
    expect(resultColor(0)).toBe(colors.neutral);
    expect(resultColor(null)).toBe(colors.neutral);
  });
});
