import {
  BACKUP_FORMAT,
  backupDue,
  backupFileName,
  backupSummary,
  daysSinceBackup,
  makeBackup,
  readBackup,
  screenshotsUsedBy,
  withAvailableScreenshots,
} from './backup';
import { newScreenshotId } from './screenshots';
import { EMPTY_APP_DATA, SCHEMA_VERSION, type AppData } from './storage';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from './journal';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';

// Synthetic data only.
function entry(id: string, date: string): JournalEntry {
  return {
    id,
    date,
    pair: 'EURUSD',
    resultR: 1,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    source: 'journal',
    direction: 'long',
    session: null,
    emotions: '',
    reflection: '',
    ...NOT_ASSESSED,
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    accountId: 'main', // EMPTY_APP_DATA's account
    amount: null,
    notionTradeId: null,
  };
}

const data: AppData = {
  ...EMPTY_APP_DATA,
  journal: [entry('b', '2026-11-03'), entry('a', '2026-10-01')],
  watchedPairs: ['EURUSD'],
};
const exportedAt = '2026-11-12T09:00:00.000Z';

describe('making and reading a backup', () => {
  it('round-trips everything, marking the restored data as backed up', () => {
    const read = readBackup(makeBackup(data, exportedAt));
    expect(read).toEqual({
      data: { ...data, lastBackupAt: exportedAt },
      exportedAt,
      screenshots: {},
    });
  });

  it('stores the saved document with its version and names the file by day', () => {
    const file = JSON.parse(makeBackup(data, exportedAt));
    expect(file).toMatchObject({ format: BACKUP_FORMAT, exportedAt });
    expect(file.document.version).toBe(SCHEMA_VERSION);
    expect(backupFileName('2026-11-12')).toBe('edgebook-backup-2026-11-12.json');
  });

  it('reads a backup made by an older version of the app', () => {
    const old = JSON.parse(makeBackup(data, exportedAt));
    old.document.version = 13;
    delete old.document.lastBackupAt;
    const read = readBackup(JSON.stringify(old));
    expect('data' in read && read.data.journal).toHaveLength(2);
  });

  it.each([
    ['not JSON', 'hello', /not an Edgebook backup/],
    ['another JSON file', '{"version": 14}', /not an Edgebook backup/],
    ['a missing date', JSON.stringify({ format: BACKUP_FORMAT, document: {} }), /date/],
    [
      'a damaged document',
      JSON.stringify({ format: BACKUP_FORMAT, exportedAt, document: { version: 14, journal: 3 } }),
      /damaged/,
    ],
    ['no document', JSON.stringify({ format: BACKUP_FORMAT, exportedAt }), /damaged/],
    [
      'a newer app version',
      JSON.stringify({ format: BACKUP_FORMAT, exportedAt, document: { version: 999 } }),
      /newer version/,
    ],
  ])('refuses %s', (_, text, message) => {
    const read = readBackup(text);
    expect('problem' in read && read.problem).toMatch(message);
  });
});

describe('screenshots in a backup', () => {
  const id = newScreenshotId(1, 0.5);
  const withShot: AppData = {
    ...data,
    journal: [{ ...data.journal[0], screenshots: [id] }, data.journal[1]],
  };

  it('carries the images along and counts them in the summary', () => {
    const read = readBackup(makeBackup(withShot, exportedAt, { [id]: 'aGVsbG8=' }));
    expect('screenshots' in read && read.screenshots).toEqual({ [id]: 'aGVsbG8=' });
    expect(backupSummary(withShot, { [id]: 'aGVsbG8=' }).screenshots).toBe(1);
  });

  it('reads older backups without screenshots', () => {
    const old = JSON.parse(makeBackup(data, exportedAt));
    delete old.screenshots;
    const read = readBackup(JSON.stringify(old));
    expect('screenshots' in read && read.screenshots).toEqual({});
  });

  it('refuses a backup whose trades point to images it does not carry', () => {
    const noMap = JSON.parse(makeBackup(withShot, exportedAt, { [id]: 'aGVsbG8=' }));
    delete noMap.screenshots;
    const read = readBackup(JSON.stringify(noMap));
    expect('problem' in read && read.problem).toMatch(/incomplete: 1 screenshot is missing/);
    const second = newScreenshotId(2, 0.5);
    const two: AppData = {
      ...withShot,
      journal: [{ ...withShot.journal[0], screenshots: [id, second] }],
    };
    const oneMissing = readBackup(makeBackup(two, exportedAt, { [id]: 'aGVsbG8=' }));
    expect('problem' in oneMissing && oneMissing.problem).toMatch(/1 screenshot is missing/);
  });

  it('leaves images that cannot be read out of the trades before backing up, and counts them', () => {
    const second = newScreenshotId(2, 0.5);
    const two: AppData = {
      ...withShot,
      journal: [{ ...withShot.journal[0], screenshots: [id, second] }],
    };
    expect(screenshotsUsedBy(two)).toEqual([id, second]);
    const { data: complete, missing } = withAvailableScreenshots(two, { [id]: 'aGVsbG8=' });
    expect(missing).toBe(1);
    expect(complete.journal[0].screenshots).toEqual([id]);
    expect('data' in readBackup(makeBackup(complete, exportedAt, { [id]: 'aGVsbG8=' }))).toBe(true);
  });

  it.each([
    ['a bad image id', { '../escape.jpg': 'aGVsbG8=' }],
    ['an image that is not base64', { [id]: 'not base64!' }],
    ['a list instead of images by id', ['aGVsbG8=']],
  ])('refuses %s', (_, screenshots) => {
    const file = JSON.parse(makeBackup(data, exportedAt));
    file.screenshots = screenshots;
    const read = readBackup(JSON.stringify(file));
    expect('problem' in read && read.problem).toMatch(/screenshots/);
  });
});

describe('summary and reminder', () => {
  it('summarises what a backup holds', () => {
    expect(backupSummary(data)).toMatchObject({
      trades: 2,
      firstTrade: '2026-10-01',
      lastTrade: '2026-11-03',
      pairs: 1,
    });
    expect(backupSummary(EMPTY_APP_DATA)).toMatchObject({ trades: 0, firstTrade: null });
  });

  it('reminds when there are trades and no backup in the last 30 days', () => {
    expect(backupDue(null, 0, '2026-11-12')).toBe(false); // nothing to lose
    expect(backupDue(null, 2, '2026-11-12')).toBe(true); // never backed up
    const recent = { ...data, lastBackupAt: '2026-10-20T12:00:00.000Z' };
    expect(daysSinceBackup(recent.lastBackupAt, '2026-11-12')).toBe(23);
    expect(backupDue(recent.lastBackupAt, 2, '2026-11-12')).toBe(false);
    expect(backupDue(recent.lastBackupAt, 2, '2026-11-19')).toBe(true); // 30 days
  });
});
