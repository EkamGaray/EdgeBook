import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import type { ImportedTrade } from '../import/trades';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from './journal';
import {
  combinePending,
  fillMissingContext,
  mergeImport,
  notionIdOf,
  resolveDuplicate,
} from './merge';

const ACCOUNT = 'funded';

function imported(fields: Partial<ImportedTrade>): ImportedTrade {
  return {
    id: 'N1',
    date: '2026-10-01',
    pair: 'EURUSD',
    resultR: -1,
    plannedRR: 3,
    smt: true,
    setups: ['4H CRT'],
    keyLevel: '4H FVG',
    processWin: true,
    mistakeTypes: null,
    direction: 'long',
    session: 'London',
    emotions: '',
    reflection: 'Synthetic reflection',
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    ...fields,
  };
}

function appEntry(fields: Partial<JournalEntry>): JournalEntry {
  return {
    ...imported({}),
    ...NOT_ASSESSED,
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    id: 'journal-1',
    source: 'journal',
    accountId: ACCOUNT,
    amount: null,
    notionTradeId: null,
    ...fields,
  };
}

describe('mergeImport', () => {
  it('adds new trades with their Notion fields kept', () => {
    const result = mergeImport([], [imported({})], ACCOUNT);
    expect(result.added).toBe(1);
    expect(result.journal[0]).toMatchObject({
      id: 'notion-N1',
      notionTradeId: 'N1',
      smt: true,
      keyLevel: '4H FVG',
      reflection: 'Synthetic reflection',
      accountId: ACCOUNT,
      amount: null,
    });
  });

  it('never overwrites a trade that is already in the journal, even if edited', () => {
    const first = mergeImport([], [imported({})], ACCOUNT).journal;
    const edited = first.map((entry) => ({ ...entry, reflection: 'Edited in the app' }));
    const again = mergeImport(edited, [imported({ reflection: 'Changed in Notion' })], ACCOUNT);
    expect(again).toMatchObject({ added: 0, alreadyInJournal: 1 });
    expect(again.journal[0].reflection).toBe('Edited in the app');
  });

  it('holds back a trade that looks like one written in the app', () => {
    const existing = appEntry({ direction: null });
    const result = mergeImport([existing], [imported({})], ACCOUNT);
    expect(result.added).toBe(0);
    expect(result.journal).toEqual([existing]);
    expect(result.possibleDuplicates).toEqual([
      { imported: expect.objectContaining({ id: 'notion-N1' }), existing },
    ]);
  });

  it('does not treat opposite directions or other dates as duplicates', () => {
    const result = mergeImport(
      [appEntry({ direction: 'short' })],
      [imported({}), imported({ id: 'N2', date: '2026-10-02' })],
      ACCOUNT,
    );
    expect(result).toMatchObject({ added: 2, possibleDuplicates: [] });
  });

  it('counts a repeated row in the same file only once', () => {
    expect(mergeImport([], [imported({}), imported({})], ACCOUNT)).toMatchObject({
      added: 1,
      alreadyInJournal: 1,
    });
  });
});

describe('resolveDuplicate', () => {
  const existing = appEntry({});
  const [duplicate] = mergeImport([existing], [imported({})], ACCOUNT).possibleDuplicates;
  const waiting = { journal: [existing], pendingDuplicates: [duplicate], skippedNotionIds: [] };

  it('"keep both" adds the imported trade once and closes the question', () => {
    const kept = resolveDuplicate(waiting, duplicate, 'keepBoth');
    expect(kept.journal.map((entry) => entry.id)).toEqual(['journal-1', 'notion-N1']);
    expect(kept.pendingDuplicates).toEqual([]);
    expect(resolveDuplicate(kept, duplicate, 'keepBoth').journal).toHaveLength(2);
  });

  it('"skip" leaves the journal unchanged and remembers the Notion ID', () => {
    const skipped = resolveDuplicate(waiting, duplicate, 'skip');
    expect(skipped).toEqual({
      journal: [existing],
      pendingDuplicates: [],
      skippedNotionIds: ['N1'],
    });
  });

  it('a skipped trade is not asked about again on the next import, even after edits', () => {
    const skipped = resolveDuplicate(waiting, duplicate, 'skip');
    const editedJournal = skipped.journal.map((entry) => ({ ...entry, reflection: 'Edited' }));
    const again = mergeImport(editedJournal, [imported({})], ACCOUNT, skipped.skippedNotionIds);
    expect(again).toMatchObject({ added: 0, skippedBefore: 1, possibleDuplicates: [] });
    expect(again.journal).toEqual(editedJournal);
  });
});

describe('combinePending', () => {
  const existing = appEntry({});
  const waitingN2 = mergeImport([existing], [imported({ id: 'N2' })], ACCOUNT).possibleDuplicates;

  it('keeps open questions when a different file is imported', () => {
    const other = mergeImport([existing], [imported({ id: 'N4', pair: 'USDJPY' })], ACCOUNT);
    expect(other.added).toBe(1);
    const pending = combinePending(waitingN2, other.possibleDuplicates, other.journal, []);
    expect(pending.map((d) => d.imported.notionTradeId)).toEqual(['N2']);
  });

  it('asks once when the same file is imported again', () => {
    const repeat = mergeImport([existing], [imported({ id: 'N2' })], ACCOUNT);
    const pending = combinePending(waitingN2, repeat.possibleDuplicates, repeat.journal, []);
    expect(pending).toHaveLength(1);
  });

  it('drops questions that were answered in the meantime', () => {
    const kept = [...[existing], waitingN2[0].imported];
    expect(combinePending(waitingN2, [], kept, [])).toEqual([]);
    expect(combinePending(waitingN2, [], [existing], ['N2'])).toEqual([]);
  });
});

describe('notionIdOf', () => {
  it('uses the Notion Trade ID, or a stand-in when it is missing', () => {
    expect(notionIdOf(imported({ id: ' N7 ' }))).toBe('N7');
    expect(notionIdOf(imported({ id: '', date: '2026-10-03', resultR: 2 }))).toBe(
      '2026-10-03|EURUSD|2',
    );
  });
});

it('explicitly fills only missing context on exact Notion matches and is repeatable', () => {
  const old = appEntry({
    notionTradeId: 'N1',
    direction: null,
    session: null,
    reflection: 'My edit',
    resultR: 9,
  });
  const manual = appEntry({ id: 'manual', direction: null, session: null });
  const known = appEntry({ id: 'known', notionTradeId: 'N2', direction: 'short', session: 'Asia' });
  const source = [imported({}), imported({ id: 'N2' })];
  const result = fillMissingContext([old, manual, known], source);
  expect(result.updated).toBe(1);
  expect(result.journal).toEqual([{ ...old, direction: 'long', session: 'London' }, manual, known]);
  expect(fillMissingContext(result.journal, source)).toEqual({
    journal: result.journal,
    updated: 0,
  });
  expect(fillMissingContext([old], [imported({ direction: null, session: null })])).toEqual({
    journal: [old],
    updated: 0,
  });
  expect(fillMissingContext([old], [imported({ id: 'different' })])).toEqual({
    journal: [old],
    updated: 0,
  });
});

describe('fillMissingContext for the Trade Log extras', () => {
  it('fills empty HTF DOL, entry type, followed HTF bias and model, never overwriting', () => {
    const journal = [appEntry({ id: 'notion-N1', notionTradeId: 'N1', model: false })];
    const csv = [
      imported({
        id: 'N1',
        htfDol: ['PWL'],
        entryType: '15M OB',
        followedHtfBias: true,
        model: true,
      }),
    ];
    const { journal: next, updated } = fillMissingContext(journal, csv);
    expect(updated).toBe(1);
    expect(next[0]).toMatchObject({
      htfDol: ['PWL'],
      entryType: '15M OB',
      followedHtfBias: true,
      model: false, // already answered: kept
    });
    expect(fillMissingContext(next, csv).updated).toBe(0);
  });
});

it('does not count a trade as filled when nothing new was added (fresh empty lists)', () => {
  const journal = [
    appEntry({
      id: 'notion-N1',
      notionTradeId: 'N1',
      direction: 'long',
      session: 'London',
      htfDol: [],
      entryType: '15M OB',
      followedHtfBias: true,
      model: true,
    }),
  ];
  // A freshly parsed export has its own new [] for HTF DOL.
  const csv = [
    imported({ id: 'N1', htfDol: [], entryType: null, followedHtfBias: null, model: null }),
  ];
  const first = fillMissingContext(journal, csv);
  expect(first.updated).toBe(0);
  expect(first.journal[0]).toBe(journal[0]);
  expect(fillMissingContext(first.journal, [{ ...csv[0], htfDol: [] }]).updated).toBe(0);
});
