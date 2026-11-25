import {
  MAX_SCREENSHOTS,
  isScreenshotId,
  newScreenshotId,
  screenshotsLeft,
  unusedScreenshots,
} from './screenshots';

describe('screenshot ids', () => {
  it('makes distinct, valid ids and refuses anything else', () => {
    const a = newScreenshotId(1_700_000_000_000, 0.123);
    const b = newScreenshotId(1_700_000_000_000, 0.456);
    expect(a).not.toBe(b);
    expect(isScreenshotId(a)).toBe(true);
    expect(isScreenshotId('../journal.json')).toBe(false);
    expect(isScreenshotId('shot-1-2.png')).toBe(false);
    expect(isScreenshotId(3)).toBe(false);
  });

  it('allows four per trade', () => {
    expect(screenshotsLeft([])).toBe(MAX_SCREENSHOTS);
    expect(screenshotsLeft(['a', 'b', 'c', 'd', 'e'])).toBe(0);
  });
});

describe('clean-up', () => {
  it('finds stored images that no journal uses, keeping those the undo copy needs', () => {
    const [kept, undoOnly, unused] = [1, 2, 3].map((n) => newScreenshotId(n, 0.5));
    const used = new Set([kept, undoOnly]);
    expect(unusedScreenshots([kept, undoOnly, unused, 'notes.txt'], used)).toEqual([unused]);
  });
});
