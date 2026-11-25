// Screenshots on trades (PRODUCT.md decision 29): up to four chart images per
// trade, picked from the photo library. Each image is kept as its own file
// (screenshotStore.ts); a trade only stores the screenshots' ids, so the saved
// journal stays small. Plain functions for ids, limits and clean-up.

export const MAX_SCREENSHOTS = 4;
// Compression when picking (0–1): chart screenshots stay readable at a
// fraction of the size.
export const SCREENSHOT_QUALITY = 0.6;

const ID_PATTERN = /^shot-[a-z0-9]+-[a-z0-9]+\.jpg$/;

// "shot-mhx3k2a1-9f8e7d6c.jpg": time and randomness, so ids never collide.
export function newScreenshotId(now: number, random: number): string {
  const time = now.toString(36);
  const salt = Math.floor(random * 36 ** 8)
    .toString(36)
    .padStart(8, '0');
  return `shot-${time}-${salt}.jpg`;
}

export function isScreenshotId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

// How many more can be added to a trade.
export function screenshotsLeft(current: string[]): number {
  return Math.max(MAX_SCREENSHOTS - current.length, 0);
}

// Stored images that nothing in `used` points to (removed from a trade, a
// deleted trade, or picked for a trade that was never saved).
export function unusedScreenshots(stored: string[], used: Set<string>): string[] {
  return stored.filter((id) => isScreenshotId(id) && !used.has(id));
}
