// Adding a Notion import to the journal (PRODUCT.md decision 16). Plain
// functions without React, so the rules can be tested directly:
// - A trade whose Notion Trade ID is already in the journal is left alone, so
//   edits made in the app are never overwritten by a re-import.
// - A trade that looks like one written in the app (same date and pair, and
//   the same direction when both are known) is held back as a possible
//   duplicate; the trader decides whether to keep both or skip it.
// - A look-alike the trader already skipped once stays skipped.
// - Everything else is added.
import type { ImportedTrade } from '../import/trades';
import { entryFromImported, type JournalEntry } from './journal';

export type PossibleDuplicate = {
  imported: JournalEntry; // what would be added
  existing: JournalEntry; // the app-written entry it resembles
};

export type MergeResult = {
  journal: JournalEntry[];
  added: number;
  alreadyInJournal: number;
  skippedBefore: number;
  possibleDuplicates: PossibleDuplicate[];
};

// `accountId`: the account the imported trades go to (decision 33).
// `skippedNotionIds`: imported trades the trader chose to skip earlier.
export function mergeImport(
  journal: JournalEntry[],
  imported: ImportedTrade[],
  accountId: string,
  skippedNotionIds: readonly string[] = [],
): MergeResult {
  const knownNotionIds = new Set(
    journal.map((entry) => entry.notionTradeId).filter((id): id is string => id !== null),
  );
  const skipped = new Set(skippedNotionIds);
  const appWritten = journal.filter((entry) => entry.notionTradeId === null);

  const additions: JournalEntry[] = [];
  const possibleDuplicates: PossibleDuplicate[] = [];
  let alreadyInJournal = 0;
  let skippedBefore = 0;

  for (const trade of imported) {
    const notionTradeId = notionIdOf(trade);
    if (knownNotionIds.has(notionTradeId)) {
      alreadyInJournal++;
      continue;
    }
    if (skipped.has(notionTradeId)) {
      skippedBefore++;
      continue;
    }
    knownNotionIds.add(notionTradeId); // a repeated row in the same file counts once
    const entry = entryFromImported(trade, notionTradeId, accountId);
    const lookalike = appWritten.find((existing) => looksLikeSameTrade(existing, entry));
    if (lookalike) {
      possibleDuplicates.push({ imported: entry, existing: lookalike });
    } else {
      additions.push(entry);
    }
  }

  return {
    journal: [...journal, ...additions],
    added: additions.length,
    alreadyInJournal,
    skippedBefore,
    possibleDuplicates,
  };
}

// Questions still open after an import: the ones that were waiting before
// plus the new ones, each Notion trade once, leaving out any that have been
// added or skipped in the meantime. A new import never drops an open question.
export function combinePending(
  waiting: PossibleDuplicate[],
  incoming: PossibleDuplicate[],
  journal: JournalEntry[],
  skippedNotionIds: readonly string[],
): PossibleDuplicate[] {
  const handled = new Set(skippedNotionIds);
  journal.forEach((entry) => entry.notionTradeId !== null && handled.add(entry.notionTradeId));
  const combined: PossibleDuplicate[] = [];
  for (const duplicate of [...waiting, ...incoming]) {
    const id = duplicate.imported.notionTradeId;
    if (id !== null && !handled.has(id)) {
      handled.add(id);
      combined.push(duplicate);
    }
  }
  return combined;
}

export type DuplicateState = {
  journal: JournalEntry[];
  pendingDuplicates: PossibleDuplicate[];
  skippedNotionIds: string[];
};

// The trader's answer for one possible duplicate. Both answers are kept:
// "keep both" puts the trade in the journal, "skip" remembers its Notion ID
// so the same question doesn't come back on the next import.
export function resolveDuplicate<T extends DuplicateState>(
  state: T,
  duplicate: PossibleDuplicate,
  choice: 'keepBoth' | 'skip',
): T {
  const id = duplicate.imported.notionTradeId;
  const pendingDuplicates = state.pendingDuplicates.filter(
    (pending) => pending.imported.notionTradeId !== id,
  );
  if (choice === 'skip') {
    const skippedNotionIds =
      id === null || state.skippedNotionIds.includes(id)
        ? state.skippedNotionIds
        : [...state.skippedNotionIds, id];
    return { ...state, pendingDuplicates, skippedNotionIds };
  }
  const journal = state.journal.some((entry) => entry.id === duplicate.imported.id)
    ? state.journal
    : [...state.journal, duplicate.imported];
  return { ...state, journal, pendingDuplicates };
}

// The Notion Trade ID, or a stand-in built from the trade itself when an
// export has no ID (so the same row is still recognised next time).
export function notionIdOf(trade: ImportedTrade): string {
  const id = trade.id.trim();
  return id !== '' ? id : `${trade.date}|${trade.pair ?? ''}|${trade.resultR ?? ''}`;
}

function looksLikeSameTrade(a: JournalEntry, b: JournalEntry): boolean {
  const sameDirection = a.direction === null || b.direction === null || a.direction === b.direction;
  return a.date === b.date && a.pair === b.pair && sameDirection;
}

// Explicit recovery only (Settings → Fill missing context from CSV): for
// exact existing Notion IDs, fill fields that are still empty — session,
// direction and the Trade Log extras (HTF DOL, entry type, followed HTF bias,
// model). Ordinary import still leaves known entries entirely unchanged.
export function fillMissingContext(journal: JournalEntry[], imported: ImportedTrade[]) {
  const byId = new Map(imported.map((trade) => [notionIdOf(trade), trade]));
  let updated = 0;
  const next = journal.map((entry) => {
    const source = entry.notionTradeId === null ? undefined : byId.get(entry.notionTradeId);
    if (!source) return entry;
    const filled: JournalEntry = {
      ...entry,
      direction: entry.direction ?? source.direction,
      session: entry.session ?? source.session,
      // Keep the existing list unless the export actually has DOL values.
      htfDol: entry.htfDol.length || !source.htfDol.length ? entry.htfDol : source.htfDol,
      entryType: entry.entryType ?? source.entryType,
      followedHtfBias: entry.followedHtfBias ?? source.followedHtfBias,
      model: entry.model ?? source.model,
    };
    if (CONTEXT_FIELDS.every((key) => filled[key] === entry[key])) return entry;
    updated++;
    return filled;
  });
  return { journal: next, updated };
}

const CONTEXT_FIELDS = [
  'direction',
  'session',
  'htfDol',
  'entryType',
  'followedHtfBias',
  'model',
] as const;
