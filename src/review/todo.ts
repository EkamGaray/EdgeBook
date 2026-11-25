// The "To do" card on Home: what's still open after trading. Last week's
// review, a backup when one is due (decision 28), then recent trades whose
// journal entry is unfinished.
import { backupDue, daysSinceBackup } from '../data/backup';
import type { JournalEntry } from '../data/journal';
import { addDays } from '../stats/dates';
import { lastCompletedWeekStart, reviewForWeek, type WeeklyReview } from './weekly';

// How far back an unfinished entry is still worth a reminder.
export const TODO_DAYS = 7;
export const MAX_TODOS = 3;

export type MissingPart = 'reflection' | 'process';

export type Todo =
  | { kind: 'review'; weekStart: string }
  | { kind: 'backup'; daysSince: number | null } // null = never backed up
  | { kind: 'finishTrade'; entry: JournalEntry; missing: MissingPart[] };

export function missingParts(entry: JournalEntry): MissingPart[] {
  const missing: MissingPart[] = [];
  if (!entry.reflection.trim()) missing.push('reflection');
  if (entry.processWin === null) missing.push('process');
  return missing;
}

export function todos(
  journal: JournalEntry[],
  reviews: WeeklyReview[],
  today: string,
  lastBackupAt: string | null = null,
): Todo[] {
  const lastWeek = lastCompletedWeekStart(today);
  const review: Todo[] = reviewForWeek(reviews, lastWeek)
    ? []
    : [{ kind: 'review', weekStart: lastWeek }];
  const from = addDays(today, -(TODO_DAYS - 1));
  const unfinished: Todo[] = journal
    .filter((entry) => entry.date >= from && entry.date <= today)
    .map((entry) => ({ kind: 'finishTrade' as const, entry, missing: missingParts(entry) }))
    .filter((todo) => todo.missing.length > 0)
    .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  const backup: Todo[] = backupDue(lastBackupAt, journal.length, today)
    ? [{ kind: 'backup', daysSince: daysSinceBackup(lastBackupAt, today) }]
    : [];
  return [...review, ...backup, ...unfinished].slice(0, MAX_TODOS);
}
