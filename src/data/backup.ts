// Backing up and restoring the whole journal (PRODUCT.md decision 28): one
// file with everything the app saves, which the trader keeps in Files /
// iCloud Drive or sends to themselves. Restoring replaces everything, after
// a look at what the file holds; the data from before stays for an undo.
// Plain functions; the screen does the file picking and sharing.
import { daysBetween, localToday } from '../stats/dates';
import { isScreenshotId } from './screenshots';
import { parseAppData, serializeAppData, SCHEMA_VERSION, type AppData } from './storage';

// The format name inside every backup file. It keeps the app's earlier name,
// so backups made before the app was called Edgebook still restore.
export const BACKUP_FORMAT = 'trading-coach-backup';
const BACKUP_FILE_PREFIX = 'edgebook-backup';
// A reminder on Home when the last backup is this old (the trader's choice).
export const BACKUP_REMINDER_DAYS = 30;

// Screenshot images by id, as base64 (decision 29).
export type ScreenshotFiles = Record<string, string>;

type BackupFile = {
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  document: unknown;
  screenshots: ScreenshotFiles;
};

// The file's text. The document is exactly what the app saves on the device,
// with its version, so a later app version can still read it; the trades'
// screenshots travel along as base64.
export function makeBackup(
  data: AppData,
  exportedAt: string,
  screenshots: ScreenshotFiles = {},
): string {
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    exportedAt,
    document: JSON.parse(serializeAppData(data)),
    screenshots,
  };
  return JSON.stringify(file);
}

// "edgebook-backup-2026-11-12.json" (the day in the trader's own time).
export function backupFileName(today: string): string {
  return `${BACKUP_FILE_PREFIX}-${today}.json`;
}

export type ReadBackup =
  { data: AppData; exportedAt: string; screenshots: ScreenshotFiles } | { problem: string };

// Reads a chosen file. Anything that is not a complete, valid backup is
// refused with a message; nothing is guessed.
export function readBackup(text: string): ReadBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { problem: 'This file is not an Edgebook backup.' };
  }
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    (parsed as Record<string, unknown>).format !== BACKUP_FORMAT
  ) {
    return { problem: 'This file is not an Edgebook backup.' };
  }
  const { exportedAt, document, screenshots = {} } = parsed as Record<string, unknown>;
  if (!isScreenshotFiles(screenshots)) {
    return { problem: 'This backup is damaged: its screenshots cannot be read.' };
  }
  if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt))) {
    return { problem: 'This backup is damaged: its date is missing.' };
  }
  const version = (document as { version?: unknown } | null)?.version;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return { problem: 'This backup comes from a newer version of the app. Update the app first.' };
  }
  const outcome = parseAppData(JSON.stringify(document ?? null));
  if (outcome.problem || document === null || document === undefined) {
    return { problem: 'This backup is damaged and cannot be restored.' };
  }
  // The restored data counts as backed up on the day the file was made.
  const missing = screenshotsUsedBy(outcome.data).filter((id) => !(id in screenshots));
  if (missing.length > 0) {
    return {
      problem: `This backup is incomplete: ${missing.length} ${missing.length === 1 ? 'screenshot is' : 'screenshots are'} missing.`,
    };
  }
  return { data: { ...outcome.data, lastBackupAt: exportedAt }, exportedAt, screenshots };
}

// Every screenshot the data's trades point to (also in duplicate questions).
export function screenshotsUsedBy(data: AppData): string[] {
  const entries = [
    ...data.journal,
    ...data.pendingDuplicates.flatMap((d) => [d.imported, d.existing]),
  ];
  return [...new Set(entries.flatMap((e) => e.screenshots))];
}

// Before making a backup: trades keep only the screenshots whose images could
// be read, so the file is complete. `missing` counts the ones left out, so
// the trader is told instead of the file being silently incomplete.
export function withAvailableScreenshots(
  data: AppData,
  available: ScreenshotFiles,
): { data: AppData; missing: number } {
  const keep = <E extends { screenshots: string[] }>(entry: E): E => ({
    ...entry,
    screenshots: entry.screenshots.filter((id) => id in available),
  });
  const missing = screenshotsUsedBy(data).filter((id) => !(id in available)).length;
  return {
    data: {
      ...data,
      journal: data.journal.map(keep),
      pendingDuplicates: data.pendingDuplicates.map((d) => ({
        imported: keep(d.imported),
        existing: keep(d.existing),
      })),
    },
    missing,
  };
}

// Backups made before screenshots existed have none ({}).
function isScreenshotFiles(value: unknown): value is ScreenshotFiles {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([id, base64]) => isScreenshotId(id) && typeof base64 === 'string' && BASE64.test(base64),
    )
  );
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

// What a backup holds, shown before restoring it.
export type BackupSummary = {
  trades: number;
  firstTrade: string | null;
  lastTrade: string | null;
  weeklyReviews: number;
  monthlyReviews: number;
  setups: number;
  pairs: number;
  screenshots: number;
};

export function backupSummary(data: AppData, screenshots: ScreenshotFiles = {}): BackupSummary {
  const dates = data.journal.map((e) => e.date).sort();
  return {
    trades: data.journal.length,
    firstTrade: dates[0] ?? null,
    lastTrade: dates[dates.length - 1] ?? null,
    weeklyReviews: data.reviews.length,
    monthlyReviews: data.monthlyReviews.length,
    setups: data.playbook.setups.length,
    pairs: data.watchedPairs.length,
    screenshots: Object.keys(screenshots).length,
  };
}

// Days since the last backup (in the trader's calendar), or null for never.
export function daysSinceBackup(lastBackupAt: string | null, today: string): number | null {
  if (lastBackupAt === null) return null;
  return daysBetween(localToday(new Date(lastBackupAt)), today);
}

// Remind when there is something to lose: trades in the journal and no
// backup yet, or the last one is a month old.
export function backupDue(lastBackupAt: string | null, trades: number, today: string): boolean {
  if (trades === 0) return false;
  const days = daysSinceBackup(lastBackupAt, today);
  return days === null || days >= BACKUP_REMINDER_DAYS;
}
