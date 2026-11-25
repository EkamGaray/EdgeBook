import { EARLIER_USER_SETUP, NEW_DEVICE_SETUP } from './appSetup';
import {
  DEFAULT_SESSIONS,
  FIRST_DEFAULT_KEY_TIMES,
  FIRST_DEFAULT_SESSIONS,
} from '../review/sessions';
import { DEFAULT_PLAYBOOK } from '../review/playbook';
import { addWatchedPair } from '../review/daily';
import { newScreenshotId } from './screenshots';
import { DEFAULT_CHECKLIST, VERSION_6_DEFAULTS } from '../review/checklist';
import { EMPTY_OPTIONS } from '../stats/options';
import { NO_AUDIT } from '../review/weekly';
import { DEFAULT_AUDIT_QUESTIONS } from '../review/audit';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import type { Trade } from '../import/trades';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from './journal';
import { EARLIER_FUNDED_ACCOUNT, NEW_DEVICE_ACCOUNT } from './accounts';
import {
  BEFORE_RESTORE_KEY,
  EMPTY_APP_DATA,
  SCHEMA_VERSION,
  STORAGE_KEY,
  canUndoRestore,
  loadAppData,
  readUndoCopy,
  restoreAppData,
  undoRestore,
  parseAppData,
  saveAppData,
  serializeAppData,
  type AppData,
  type KeyValueStore,
} from './storage';

// An in-memory stand-in for AsyncStorage.
function memoryStore(initial: Record<string, string> = {}): KeyValueStore & {
  items: Record<string, string>;
} {
  const items = { ...initial };
  return {
    items,
    getItem: async (key) => items[key] ?? null,
    setItem: async (key, value) => {
      items[key] = value;
    },
    removeItem: async (key) => {
      delete items[key];
    },
  };
}

// Synthetic data only.
const trade: Trade = {
  id: 'N1',
  date: '2026-10-01',
  pair: 'EURUSD',
  resultR: -1,
  plannedRR: 3,
  smt: null,
  setups: ['4H CRT'],
  keyLevel: null,
  processWin: true,
  mistakeTypes: null,
};

const appEntry: JournalEntry = {
  ...trade,
  id: 'journal-1',
  date: '2026-10-05',
  source: 'journal',
  direction: 'long',
  session: 'NY',
  emotions: 'Calm',
  reflection: 'Synthetic reflection',
  ...NOT_ASSESSED,
  ...NO_TRADE_LOG_EXTRAS,
  ...NO_PLAYBOOK_TAGS,
  ...NO_SCREENSHOTS,
  accountId: 'funded',
  amount: null,
  htfQuality: 'questionable',
  htfNote: 'Against daily structure',
  notionTradeId: null,
};

const current: AppData = {
  version: SCHEMA_VERSION,
  journal: [appEntry],
  lastImport: {
    fileName: 'demo_all.csv',
    importedAt: '2026-10-31T10:00:00.000Z',
    added: 0,
    alreadyInJournal: 0,
    skippedBefore: 0,
    skipped: [{ rowNumber: 3, tradeId: 'X', reason: 'not a Funded trade' }],
  },
  pendingDuplicates: [],
  skippedNotionIds: ['N9'],
  reviews: [],
  rules: [],
  adherence: [],
  checklistItems: DEFAULT_CHECKLIST,
  checklistDays: [],
  dailyPlans: [],
  htfBiases: [],
  watchedPairs: [],
  playbook: DEFAULT_PLAYBOOK,
  fieldOptions: EMPTY_OPTIONS,
  auditQuestions: DEFAULT_AUDIT_QUESTIONS,
  monthlyReviews: [],
  lastBackupAt: null,
  setup: EARLIER_USER_SETUP,
  accounts: [EARLIER_FUNDED_ACCOUNT],
};

const oldImport = {
  source: 'notion-csv',
  fileName: 'demo_all.csv',
  importedAt: '2026-10-31T10:00:00.000Z',
  result: { trades: [trade], skipped: [] },
};

describe('saveAppData and loadAppData', () => {
  it('keep the journal exactly as it was, including unknown values', async () => {
    const store = memoryStore();
    await saveAppData(store, current);
    expect(await loadAppData(store)).toEqual({ data: current, problem: null });
  });

  it('start empty when nothing was saved yet', async () => {
    expect(await loadAppData(memoryStore())).toEqual({ data: EMPTY_APP_DATA, problem: null });
  });

  it('keep unreadable data under a backup key instead of losing it', async () => {
    const store = memoryStore({ [STORAGE_KEY]: '{not json' });
    const outcome = await loadAppData(store);
    expect(outcome.data).toEqual(EMPTY_APP_DATA);
    expect(outcome.problem).toMatch(/could not be read/);
    const backups = Object.entries(store.items).filter(([key]) => key.includes('unreadable'));
    expect(backups.map(([, value]) => value)).toEqual(['{not json']);
  });

  it('leave the original untouched if the backup fails', async () => {
    const store = memoryStore({ [STORAGE_KEY]: '{broken' });
    store.setItem = async () => {
      throw new Error('quota');
    };
    await expect(loadAppData(store)).rejects.toThrow('quota');
    expect(store.items[STORAGE_KEY]).toBe('{broken');
  });

  it('report save failures to the caller', async () => {
    const store = memoryStore();
    store.setItem = async () => {
      throw new Error('quota');
    };
    await expect(saveAppData(store, current)).rejects.toThrow('quota');
    expect(store.items[STORAGE_KEY]).toBeUndefined();
  });
});

describe('skipped duplicates across a restart', () => {
  it('are saved and still known after loading', async () => {
    const store = memoryStore();
    await saveAppData(store, current);
    expect((await loadAppData(store)).data.skippedNotionIds).toEqual(['N9']);
  });

  it('default to none for version 3 data saved before they existed', () => {
    const { skippedNotionIds, ...older } = current;
    void skippedNotionIds;
    const { skippedBefore, ...olderSummary } = current.lastImport!;
    void skippedBefore;
    const { data, problem } = parseAppData(JSON.stringify({ ...older, lastImport: olderSummary }));
    expect(problem).toBeNull();
    expect(data.skippedNotionIds).toEqual([]);
    expect(data.lastImport?.skippedBefore).toBe(0);
  });
});

describe('parseAppData', () => {
  it('refuses data from a newer app version instead of guessing', () => {
    const outcome = parseAppData(JSON.stringify({ version: SCHEMA_VERSION + 1 }));
    expect(outcome.data).toEqual(EMPTY_APP_DATA);
    expect(outcome.problem).toMatch(/newer version/);
  });

  it.each([
    ['not an object', '[]'],
    ['no version', '{"journal":[]}'],
    ['journal entry without notionTradeId', JSON.stringify({ ...current, journal: [trade] })],
    [
      'invalid date',
      JSON.stringify({ ...current, journal: [{ ...appEntry, date: '2026-02-31' }] }),
    ],
    [
      'negative count',
      JSON.stringify({ ...current, lastImport: { ...current.lastImport, added: -1 } }),
    ],
  ])('reports an unknown format: %s', (_label, raw) => {
    const outcome = parseAppData(raw);
    expect(outcome.data).toEqual(EMPTY_APP_DATA);
    expect(outcome.problem).toMatch(/unknown format/);
  });
});

// The shape of a journal entry before versions 3 and 4 added fields.
function toVersion2(entry: JournalEntry) {
  const { id, date, pair, resultR, plannedRR, smt, setups, keyLevel, processWin, mistakeTypes } =
    entry;
  return {
    ...{ id, date, pair, resultR, plannedRR, smt, setups, keyLevel, processWin, mistakeTypes },
    source: 'journal' as const,
    direction: entry.direction,
    reflection: entry.reflection,
  };
}

describe('weekly reviews (version 5)', () => {
  const rule = {
    id: 'R1',
    sourceReviewId: 'W1',
    focus: 'HTF / Bias',
    trigger: 'the weekly DOL is unclear',
    action: 'wait for daily confirmation',
    successMeasure: 'no questionable HTF trades',
    startDate: '2026-11-09',
    endDate: '2026-11-15',
    createdAt: '2026-11-08T18:00:00.000Z',
  };
  const review = {
    id: 'W1',
    weekStart: '2026-11-02',
    weekEnd: '2026-11-08',
    completedAt: '2026-11-08T18:00:00.000Z',
    summary: {
      trades: 1,
      withResult: 1,
      netR: -1,
      averageR: -1,
      wins: 0,
      losses: 1,
      breakevens: 0,
      processWins: 1,
      processAssessed: 1,
      mistakesRecorded: 0,
      mistakeCounts: [],
      htfQuestionable: 0,
      htfAssessed: 0,
      emotionAffected: 0,
      emotionAssessed: 0,
    },
    previousRuleId: null,
    previousRuleAdherence: null,
    previousRuleLearning: '',
    focus: 'HTF / Bias',
    lesson: 'Synthetic lesson',
    nextRuleId: 'R1',
    ...NO_AUDIT,
  };

  it('are saved and loaded with their rules and adherence', async () => {
    const store = memoryStore();
    const data: AppData = {
      ...current,
      reviews: [review],
      rules: [rule],
      adherence: [
        { ruleId: 'R1', entryId: 'journal-1', status: 'followed', assessedAt: rule.createdAt },
      ],
    };
    await saveAppData(store, data);
    expect((await loadAppData(store)).data).toEqual(data);
  });

  it('start empty when upgrading version 4 data', () => {
    const { reviews, rules, adherence, ...version4 } = current;
    void reviews;
    void rules;
    void adherence;
    const { data, problem } = parseAppData(JSON.stringify({ ...version4, version: 4 }));
    expect(problem).toBeNull();
    expect(data).toEqual(current);
  });

  it.each([
    ['a rule starting on a Tuesday', { rules: [{ ...rule, startDate: '2026-11-10' }] }],
    ['a review without a summary', { reviews: [{ ...review, summary: null }] }],
    ['a negative count', { reviews: [{ ...review, summary: { ...review.summary, wins: -1 } }] }],
    [
      'an unknown adherence status',
      { adherence: [{ ruleId: 'R1', entryId: 'x', status: 'maybe', assessedAt: rule.createdAt }] },
    ],
  ])('rejects %s', (_label, change) => {
    expect(parseAppData(JSON.stringify({ ...current, ...change })).problem).toMatch(
      /unknown format/,
    );
  });
});

describe('version 5 documents from before adherence existed', () => {
  it('load with no answers and no adherence snapshot', () => {
    const { adherence, ...older } = current;
    void adherence;
    const { previousRuleAdherence, ...olderReview } = {
      id: 'W1',
      weekStart: '2026-11-02',
      weekEnd: '2026-11-08',
      completedAt: '2026-11-08T18:00:00.000Z',
      summary: {
        trades: 0,
        withResult: 0,
        netR: null,
        averageR: null,
        wins: 0,
        losses: 0,
        breakevens: 0,
        processWins: 0,
        processAssessed: 0,
        mistakesRecorded: 0,
        mistakeCounts: [],
        htfQuestionable: 0,
        htfAssessed: 0,
        emotionAffected: 0,
        emotionAssessed: 0,
      },
      previousRuleId: null,
      previousRuleAdherence: null,
      previousRuleLearning: '',
      focus: 'Patience',
      lesson: '',
      nextRuleId: 'R1',
    };
    void previousRuleAdherence;
    const { data, problem } = parseAppData(JSON.stringify({ ...older, reviews: [olderReview] }));
    expect(problem).toBeNull();
    expect(data.adherence).toEqual([]);
    expect(data.reviews[0].previousRuleAdherence).toBeNull();
  });
});

describe('migration to version 4', () => {
  it('gives version 3 entries empty context and "not assessed"', () => {
    const version3Entry = { ...toVersion2(appEntry), notionTradeId: null };
    const { data, problem } = parseAppData(
      JSON.stringify({ ...current, version: 3, journal: [version3Entry] }),
    );
    expect(problem).toBeNull();
    expect(data.journal).toEqual([
      {
        ...version3Entry,
        session: null,
        emotions: '',
        ...NOT_ASSESSED,
        ...NO_TRADE_LOG_EXTRAS,
        ...NO_PLAYBOOK_TAGS,
        ...NO_SCREENSHOTS,
        accountId: 'funded',
        amount: null,
      },
    ]);
  });

  it('rejects an invalid assessment value', () => {
    const bad = { ...appEntry, htfQuality: 'great' };
    expect(parseAppData(JSON.stringify({ ...current, journal: [bad] })).problem).toMatch(
      /unknown format/,
    );
  });
});

describe('migration to one journal (version 3)', () => {
  it('turns a version 1 import into journal entries', () => {
    const { data, problem } = parseAppData(JSON.stringify({ version: 1, notionImport: oldImport }));
    expect(problem).toBeNull();
    expect(data.journal).toEqual([
      {
        ...trade,
        id: 'notion-N1',
        source: 'journal',
        notionTradeId: 'N1',
        direction: null,
        reflection: '',
        session: null,
        emotions: '',
        ...NOT_ASSESSED,
        ...NO_TRADE_LOG_EXTRAS,
        ...NO_PLAYBOOK_TAGS,
        ...NO_SCREENSHOTS,
        accountId: 'funded',
        amount: null,
      },
    ]);
    expect(data.lastImport).toMatchObject({ fileName: 'demo_all.csv', added: 1 });
  });

  it('keeps version 2 app entries and merges the import next to them', () => {
    const version2Entry = toVersion2(appEntry);
    const { data } = parseAppData(
      JSON.stringify({ version: 2, notionImport: oldImport, journal: [version2Entry] }),
    );
    expect(data.journal.map((entry) => [entry.id, entry.notionTradeId])).toEqual([
      ['journal-1', null],
      ['notion-N1', 'N1'],
    ]);
  });

  it('holds look-alikes back for the trader instead of adding them twice', () => {
    const version2Entry = toVersion2({ ...appEntry, date: trade.date });
    const { data } = parseAppData(
      JSON.stringify({ version: 2, notionImport: oldImport, journal: [version2Entry] }),
    );
    expect(data.journal).toHaveLength(1);
    expect(data.pendingDuplicates).toHaveLength(1);
    expect(data.pendingDuplicates[0].imported.notionTradeId).toBe('N1');
  });

  it('migrates a version 2 file without an import', () => {
    const { data } = parseAppData(JSON.stringify({ version: 2, notionImport: null, journal: [] }));
    // Saved data existed, so this is an earlier user: no first-start flow.
    expect(data).toEqual({
      ...EMPTY_APP_DATA,
      setup: EARLIER_USER_SETUP,
      accounts: [EARLIER_FUNDED_ACCOUNT],
    });
  });

  it('starts with no skipped trades', () => {
    const { data } = parseAppData(JSON.stringify({ version: 1, notionImport: oldImport }));
    expect(data.skippedNotionIds).toEqual([]);
  });
});

describe('checklist (version 6)', () => {
  it('starts version 5 data with the default items and no ticks', () => {
    const version5 = { ...current, version: 5 } as Record<string, unknown>;
    delete version5.checklistItems;
    delete version5.checklistDays;
    const { data, problem } = parseAppData(JSON.stringify(version5));
    expect(problem).toBeNull();
    expect(data.checklistItems).toEqual(DEFAULT_CHECKLIST);
    expect(data.checklistDays).toEqual([]);
    expect(data.journal).toEqual(current.journal);
  });

  it('keeps edited items and every day’s ticks', () => {
    const saved: AppData = {
      ...current,
      checklistItems: [{ id: 'own', label: 'News checked', group: 'context' }],
      checklistDays: [
        { date: '2026-11-04', pair: null, checked: ['own'] },
        { date: '2026-11-05', pair: 'EURUSD', checked: ['removed-item'] },
      ],
    };
    expect(parseAppData(JSON.stringify(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged checklist instead of guessing', () => {
    const damaged = { ...current, checklistDays: [{ date: 'yesterday', checked: [] }] };
    expect(parseAppData(JSON.stringify(damaged)).problem).toMatch(/unknown format/);
  });
});

describe('HTF ladder and Playbook groups (version 7)', () => {
  const version6 = (items: { id: string; label: string }[]) => {
    const doc = { ...current, version: 6, checklistItems: items } as Record<string, unknown>;
    delete doc.dailyPlans;
    delete doc.htfBiases;
    return JSON.stringify(doc);
  };

  it('replaces untouched version 6 starting items with the Playbook steps', () => {
    const old = VERSION_6_DEFAULTS.map((item) => ({ ...item }));
    const { data, problem } = parseAppData(version6(old));
    expect(problem).toBeNull();
    expect(data.checklistItems).toEqual(DEFAULT_CHECKLIST);
    expect(data.dailyPlans).toEqual([]);
    expect(data.htfBiases).toEqual([]);
    expect(data.journal).toEqual(current.journal);
  });

  it('keeps renamed starting items (same IDs, own labels) and saves them unchanged', () => {
    const renamed = VERSION_6_DEFAULTS.map((item, i) =>
      i === 0 ? { ...item, label: 'My custom renamed step' } : { ...item },
    );
    const { data } = parseAppData(version6(renamed));
    expect(data.checklistItems.map((item) => item.label)).toEqual(
      renamed.map((item) => item.label),
    );
    expect(data.checklistItems.every((item) => item.group === 'daily')).toBe(true);
    // After a save (version 8) and a reload, the trader's labels are still there.
    const reloaded = parseAppData(serializeAppData(data)).data;
    expect(reloaded.checklistItems).toEqual(data.checklistItems);
  });

  it('keeps the trader’s own version 6 items, as daily steps', () => {
    const { data } = parseAppData(version6([{ id: 'own', label: 'News checked' }]));
    expect(data.checklistItems).toEqual([{ id: 'own', label: 'News checked', group: 'daily' }]);
  });

  it('saves and loads the daily bias and HTF directions unchanged', () => {
    const saved: AppData = {
      ...current,
      dailyPlans: [
        {
          date: '2026-11-07',
          pair: 'GBPUSD',
          bias: 'noTrade',
          updatedAt: '2026-11-07T08:00:00.000Z',
        },
      ],
      watchedPairs: ['GBPUSD'],
      htfBiases: [
        {
          timeframe: 'week',
          periodStart: '2026-11-02',
          pair: 'GBPUSD',
          direction: 'bullish',
          updatedAt: '2026-11-02T08:00:00.000Z',
        },
      ],
    };
    expect(parseAppData(JSON.stringify(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged bias or group instead of guessing', () => {
    const badBias = { ...current, dailyPlans: [{ date: '2026-11-07', bias: 'maybe' }] };
    const badGroup = {
      ...current,
      checklistItems: [{ id: 'x', label: 'X', group: 'yearly' }],
    };
    expect(parseAppData(JSON.stringify(badBias)).problem).toMatch(/unknown format/);
    expect(parseAppData(JSON.stringify(badGroup)).problem).toMatch(/unknown format/);
  });
});

describe('Trade Log extras (version 8)', () => {
  it('start empty when upgrading version 7 entries, nothing guessed', () => {
    const { htfDol, entryType, followedHtfBias, model, ...version7Entry } = appEntry;
    void [htfDol, entryType, followedHtfBias, model];
    const { data, problem } = parseAppData(
      JSON.stringify({ ...current, version: 7, journal: [version7Entry] }),
    );
    expect(problem).toBeNull();
    expect(data.journal).toEqual([{ ...version7Entry, ...NO_TRADE_LOG_EXTRAS }]);
  });

  it('keeps filled-in extras unchanged', () => {
    const filled = {
      ...appEntry,
      htfDol: ['PWL'],
      entryType: '15M OB',
      followedHtfBias: true,
      model: false,
    };
    const saved = { ...current, journal: [filled] };
    expect(parseAppData(JSON.stringify(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged extra instead of guessing', () => {
    const bad = { ...appEntry, model: 'maybe' };
    expect(parseAppData(JSON.stringify({ ...current, journal: [bad] })).problem).toMatch(
      /unknown format/,
    );
  });
});

describe('option lists (version 8)', () => {
  it('start empty for older data and for version 8 documents without them', () => {
    const version7 = { ...current, version: 7 } as Record<string, unknown>;
    delete version7.fieldOptions;
    expect(parseAppData(JSON.stringify(version7)).data.fieldOptions).toEqual(EMPTY_OPTIONS);
    const early8 = { ...current } as Record<string, unknown>;
    delete early8.fieldOptions;
    expect(parseAppData(JSON.stringify(early8)).data.fieldOptions).toEqual(EMPTY_OPTIONS);
  });

  it('are saved and loaded unchanged', () => {
    const saved = {
      ...current,
      fieldOptions: { ...EMPTY_OPTIONS, pair: ['EURUSD'], result: ['3', '-1'] },
    };
    expect(parseAppData(JSON.stringify(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuse a damaged list instead of guessing', () => {
    const bad = { ...current, fieldOptions: { ...EMPTY_OPTIONS, pair: [1] } };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });
});

const reviewV8 = {
  id: 'W1',
  weekStart: '2026-10-26',
  weekEnd: '2026-11-01',
  completedAt: '2026-11-02T09:00:00.000Z',
  summary: {
    trades: 0,
    withResult: 0,
    netR: null,
    averageR: null,
    wins: 0,
    losses: 0,
    breakevens: 0,
    processWins: 0,
    processAssessed: 0,
    mistakesRecorded: 0,
    mistakeCounts: [],
    htfQuestionable: 0,
    htfAssessed: 0,
    emotionAffected: 0,
    emotionAssessed: 0,
  },
  previousRuleId: null,
  previousRuleAdherence: null,
  previousRuleLearning: '',
  focus: 'Patience',
  lesson: '',
  nextRuleId: 'R1',
};
const auditRule = {
  id: 'R1',
  sourceReviewId: 'W1',
  focus: 'Patience',
  trigger: 'x',
  action: 'y',
  successMeasure: 'z',
  startDate: '2026-11-02',
  endDate: '2026-11-08',
  createdAt: '2026-11-02T09:00:00.000Z',
};

describe('weekly review audit (version 9)', () => {
  const rule = auditRule;
  it('gives older reviews an empty audit and older data the Notion questions', () => {
    const v8 = { ...current, version: 8, reviews: [reviewV8], rules: [rule] } as Record<
      string,
      unknown
    >;
    delete v8.auditQuestions;
    const { data, problem } = parseAppData(JSON.stringify(v8));
    expect(problem).toBeNull();
    expect(data.reviews[0]).toEqual({ ...reviewV8, ...NO_AUDIT });
    expect(data.auditQuestions).toEqual(DEFAULT_AUDIT_QUESTIONS);
  });

  it('saves and loads a review with candle, days and audit unchanged', () => {
    const review = {
      ...reviewV8,
      candles: [
        {
          pair: 'EURUSD',
          candle: 'bullishExpansion' as const,
          highDay: 'thu' as const,
          lowDay: 'mon' as const,
          weekBias: 'bullish' as const,
        },
      ],
      audit: [
        {
          questionId: 'audit-model',
          label: 'Followed my model?',
          goodAnswer: true,
          answer: true,
          fromJournal: true,
        },
      ],
      againstBias: 1,
      keptNoTradeDays: 2,
    };
    const saved: AppData = { ...current, reviews: [review], rules: [rule] };
    expect(parseAppData(JSON.stringify(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged candle or question instead of guessing', () => {
    const badReview = {
      ...current,
      reviews: [
        {
          ...reviewV8,
          ...NO_AUDIT,
          candles: [
            { pair: 'EURUSD', candle: 'hammer', highDay: null, lowDay: null, weekBias: null },
          ],
        },
      ],
      rules: [rule],
    };
    const badQuestion = {
      ...current,
      auditQuestions: [{ id: 'q', label: 'Q', goodAnswer: 'yes', prefill: null }],
    };
    expect(parseAppData(JSON.stringify(badReview)).problem).toMatch(/unknown format/);
    expect(parseAppData(JSON.stringify(badQuestion)).problem).toMatch(/unknown format/);
  });
});

describe('monthly reviews (version 10)', () => {
  const monthly = {
    id: 'M1',
    month: '2026-10',
    completedAt: '2026-11-02T08:00:00.000Z',
    trades: 4,
    withResult: 4,
    netR: 4,
    positive: [{ dimension: 'Setup', value: '4H CRT', netR: 6, trades: 2 }],
    negative: [{ dimension: 'Mistake', value: 'FOMO / Chase', netR: -2, trades: 2 }],
    increase: 'Setup · 4H CRT',
    reduce: 'Mistake · FOMO / Chase',
    paragraph: '',
  };

  it('start empty for older data, keeping everything else', () => {
    const v9 = { ...current, version: 9 } as Record<string, unknown>;
    delete v9.monthlyReviews;
    const { data, problem } = parseAppData(JSON.stringify(v9));
    expect(problem).toBeNull();
    expect(data.monthlyReviews).toEqual([]);
    expect(data.journal).toEqual(current.journal);
  });

  it('are saved and loaded unchanged', () => {
    const saved: AppData = { ...current, monthlyReviews: [monthly] };
    expect(parseAppData(JSON.stringify(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuse a damaged review instead of guessing', () => {
    const bad = { ...current, monthlyReviews: [{ ...monthly, month: '2026-13' }] };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });
});

describe('bias per pair (version 11)', () => {
  const now = '2026-11-02T08:00:00.000Z';
  const version10 = (fields: Record<string, unknown>) => {
    const doc = { ...current, version: 10, ...fields } as Record<string, unknown>;
    delete doc.watchedPairs;
    return JSON.stringify(doc);
  };

  it('starts a new device with an empty watchlist', () => {
    expect(parseAppData(version10({})).data.watchedPairs).toEqual([]);
  });

  it('gives the saved bias to EURUSD and puts EURUSD on the watchlist', () => {
    const { data, problem } = parseAppData(
      version10({
        dailyPlans: [{ date: '2026-11-03', bias: 'longsOnly', updatedAt: now }],
        htfBiases: [
          { timeframe: 'month', periodStart: '2026-11-01', direction: 'bullish', updatedAt: now },
        ],
      }),
    );
    expect(problem).toBeNull();
    expect(data.watchedPairs).toEqual(['EURUSD']);
    expect(data.dailyPlans[0].pair).toBe('EURUSD');
    expect(data.htfBiases[0].pair).toBe('EURUSD');
  });

  it('splits ticks: context steps become shared, chart steps EURUSD’s', () => {
    const items = [
      { id: 'chart', label: 'Market structure', group: 'weekly' },
      { id: 'news', label: 'News checked', group: 'context' },
    ];
    const { data } = parseAppData(
      version10({
        checklistItems: items,
        checklistDays: [{ date: '2026-11-03', checked: ['chart', 'news', 'gone'] }],
      }),
    );
    expect(data.checklistDays).toEqual([
      { date: '2026-11-03', pair: null, checked: ['news'] },
      { date: '2026-11-03', pair: 'EURUSD', checked: ['chart', 'gone'] },
    ]);
    expect(data.watchedPairs).toEqual(['EURUSD']);
  });

  it('turns a review’s one candle into EURUSD’s candle', () => {
    const old = {
      ...reviewV8,
      ...NO_AUDIT,
      candle: 'bearishRejection',
      highDay: 'tue',
      lowDay: null,
      weekBias: 'bearish',
    } as Record<string, unknown>;
    delete old.candles;
    const unmarked = { ...old, id: 'R2', candle: null, highDay: null, weekBias: null };
    const { data, problem } = parseAppData(
      version10({ reviews: [old, unmarked], rules: [auditRule] }),
    );
    expect(problem).toBeNull();
    expect(data.reviews[0].candles).toEqual([
      {
        pair: 'EURUSD',
        candle: 'bearishRejection',
        highDay: 'tue',
        lowDay: null,
        weekBias: 'bearish',
      },
    ]);
    expect(data.reviews[0]).not.toHaveProperty('candle');
    expect(data.reviews[1].candles).toEqual([]);
  });

  it('keeps a saved week bias without a candle as EURUSD’s', () => {
    const old = {
      ...reviewV8,
      ...NO_AUDIT,
      candle: null,
      highDay: null,
      lowDay: null,
      weekBias: 'bearish',
    } as Record<string, unknown>;
    delete old.candles;
    const { data, problem } = parseAppData(version10({ reviews: [old], rules: [auditRule] }));
    expect(problem).toBeNull();
    const expected = [
      { pair: 'EURUSD', candle: null, highDay: null, lowDay: null, weekBias: 'bearish' },
    ];
    expect(data.reviews[0].candles).toEqual(expected);
    expect(parseAppData(serializeAppData(data)).data.reviews[0].candles).toEqual(expected);
  });

  it.each([
    ['highDay', 'someday'],
    ['lowDay', 'someday'],
    ['weekBias', 'sideways'],
    ['candle', 'hammer'],
  ])('refuses an old review with a damaged %s, with or without a candle', (field, value) => {
    const base = { ...reviewV8, ...NO_AUDIT, [field]: value } as Record<string, unknown>;
    delete base.candles;
    const withoutCandle = { ...base };
    if (field !== 'candle') delete withoutCandle.candle;
    for (const review of [base, withoutCandle]) {
      const { problem } = parseAppData(version10({ reviews: [review], rules: [auditRule] }));
      expect(problem).toMatch(/unknown format/);
    }
  });

  it('reloads every pair the watchlist accepts', () => {
    const watchedPairs = addWatchedPair(addWatchedPair([], 'eur/usd'), 'XAU-USD');
    const saved: AppData = { ...current, watchedPairs };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged watchlist or a bias without a pair', () => {
    const badList = { ...current, watchedPairs: ['EURUSD', ''] };
    const noPair = {
      ...current,
      dailyPlans: [{ date: '2026-11-03', bias: 'longsOnly', updatedAt: now }],
    };
    expect(parseAppData(JSON.stringify(badList)).problem).toMatch(/unknown format/);
    expect(parseAppData(JSON.stringify(noPair)).problem).toMatch(/unknown format/);
  });
});

describe('Playbook (version 12)', () => {
  const setup = DEFAULT_PLAYBOOK.setups[0];
  const version11 = () => {
    const doc = { ...current, version: 11 } as Record<string, unknown>;
    delete doc.playbook;
    doc.journal = current.journal.map((e) => {
      const { playbookSetupId, triggers, confirmations, ...rest } = e;
      void playbookSetupId;
      void triggers;
      void confirmations;
      return rest;
    });
    return JSON.stringify(doc);
  };

  it('starts older data with the Notion Playbook and untagged trades', () => {
    const { data, problem } = parseAppData(version11());
    expect(problem).toBeNull();
    expect(data.playbook).toEqual(DEFAULT_PLAYBOOK);
    expect(data.journal[0]).toMatchObject({
      playbookSetupId: null,
      triggers: [],
      confirmations: [],
    });
  });

  it('saves and loads an edited Playbook and tagged trades unchanged', () => {
    const saved: AppData = {
      ...current,
      journal: [
        { ...appEntry, playbookSetupId: 'setup-4h-crt', triggers: ['SMT'], confirmations: [] },
      ],
      playbook: { ...DEFAULT_PLAYBOOK, rules: [{ text: 'Max 2 trades a day', kind: 'do' }] },
    };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it.each([
    ['a duplicate setup id', [setup, { ...setup, name: 'Other' }]],
    ['an empty setup id', [{ ...setup, id: ' ' }]],
    ['a blank setup name', [{ ...setup, name: '  ' }]],
    ['a target above the limit', [{ ...setup, targetR: 51 }]],
    ['a negative target', [{ ...setup, targetR: -1 }]],
  ])('refuses a Playbook with %s', (_, setups) => {
    const bad = { ...current, playbook: { ...DEFAULT_PLAYBOOK, setups } };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });

  it('refuses an infinite target written as a huge number', () => {
    const raw = JSON.stringify({ ...current, playbook: DEFAULT_PLAYBOOK }).replace(
      '"targetR":3',
      '"targetR":1e309',
    );
    expect(raw).toContain('1e309');
    expect(parseAppData(raw).problem).toMatch(/unknown format/);
  });

  it('loads an empty Playbook, and trades tagged with a removed setup', () => {
    const saved: AppData = {
      ...current,
      journal: [
        { ...appEntry, playbookSetupId: 'removed-setup', triggers: ['SMT'], confirmations: [] },
      ],
      playbook: {
        ...DEFAULT_PLAYBOOK,
        setups: [],
        rules: [],
        risk: [],
        sessions: [],
        keyTimes: [],
      },
    };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged Playbook instead of guessing', () => {
    const bad = {
      ...current,
      playbook: { ...DEFAULT_PLAYBOOK, rules: [{ text: 'x', kind: 'maybe' }] },
    };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });
});

describe('daily limits and session clock (version 13)', () => {
  it('gives a version 12 Playbook the starting limits, sessions and key times', () => {
    const { limits, sessions, keyTimes, ...version12Playbook } = DEFAULT_PLAYBOOK;
    void limits;
    void sessions;
    void keyTimes;
    const doc = { ...current, version: 12, playbook: version12Playbook };
    const { data, problem } = parseAppData(JSON.stringify(doc));
    expect(problem).toBeNull();
    expect(data.playbook).toEqual(DEFAULT_PLAYBOOK);
  });

  it('replaces the first starting sessions, unless the trader changed them', () => {
    const first = {
      ...current,
      playbook: { ...DEFAULT_PLAYBOOK, sessions: FIRST_DEFAULT_SESSIONS },
    };
    expect(parseAppData(JSON.stringify(first)).data.playbook.sessions).toEqual(DEFAULT_SESSIONS);
    const changed = FIRST_DEFAULT_SESSIONS.map((s, i) => (i === 0 ? { ...s, end: '01:00' } : s));
    const own = { ...current, playbook: { ...DEFAULT_PLAYBOOK, sessions: changed } };
    expect(parseAppData(JSON.stringify(own)).data.playbook.sessions).toEqual(changed);
  });

  it('removes the first starting macros, unless the trader changed them', () => {
    const first = {
      ...current,
      playbook: { ...DEFAULT_PLAYBOOK, keyTimes: FIRST_DEFAULT_KEY_TIMES },
    };
    expect(parseAppData(JSON.stringify(first)).data.playbook.keyTimes).toEqual([]);
    const mine = [{ name: 'News', start: '08:30', end: '08:45' }];
    const own = { ...current, playbook: { ...DEFAULT_PLAYBOOK, keyTimes: mine } };
    expect(parseAppData(JSON.stringify(own)).data.playbook.keyTimes).toEqual(mine);
  });

  it('keeps a session that runs past midnight', () => {
    const sessions = [{ name: 'Late', start: '22:00', end: '02:00' }];
    const saved: AppData = { ...current, playbook: { ...DEFAULT_PLAYBOOK, sessions } };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it.each([
    ['a limit of 0 trades', { limits: { maxTrades: 0, dailyStopR: 2 } }],
    [
      'a session time that is not HH:MM',
      { sessions: [{ name: 'Asia', start: '8pm', end: '00:00' }] },
    ],
    ['a key time without a name', { keyTimes: [{ name: ' ', start: '09:50', end: '10:10' }] }],
    [
      'a session whose start and end are the same time',
      { sessions: [{ name: 'Same', start: '9:00', end: '09:00' }] },
    ],
    [
      'a key time with padded times',
      { keyTimes: [{ name: 'Macro', start: ' 09:50', end: '10:10' }] },
    ],
    [
      'a key time whose start and end are equal',
      { keyTimes: [{ name: 'Macro', start: '09:50', end: '09:50' }] },
    ],
  ])('refuses %s', (_, fields) => {
    const bad = { ...current, playbook: { ...DEFAULT_PLAYBOOK, ...fields } };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });
});

describe('last backup and restoring (version 14)', () => {
  it('starts older data without a backup and keeps the date after that', () => {
    const doc = { ...current, version: 13 } as Record<string, unknown>;
    delete doc.lastBackupAt;
    expect(parseAppData(JSON.stringify(doc)).data.lastBackupAt).toBeNull();
    const saved: AppData = { ...current, lastBackupAt: '2026-11-12T09:00:00.000Z' };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it('refuses a damaged backup date', () => {
    const bad = { ...current, lastBackupAt: 'yesterday' };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });

  it('keeps the data from before a restore and puts it back on undo', async () => {
    const before = serializeAppData(current);
    const store = memoryStore({ [STORAGE_KEY]: before });
    const restored: AppData = { ...current, journal: [], watchedPairs: ['GBPUSD'] };
    await restoreAppData(store, restored);
    expect(JSON.parse(store.items[BEFORE_RESTORE_KEY])).toEqual({ previous: before });
    expect(JSON.parse(store.items[STORAGE_KEY]).watchedPairs).toEqual(['GBPUSD']);
    expect(await canUndoRestore(store)).toBe(true);
    const outcome = await undoRestore(store);
    expect(outcome).toEqual({ data: current, problem: null });
    expect(store.items[STORAGE_KEY]).toBe(before);
    expect(await canUndoRestore(store)).toBe(false);
    expect(await undoRestore(store)).toBeNull();
  });

  it('can restore over unreadable data and still undo to the exact old text', async () => {
    const store = memoryStore({ [STORAGE_KEY]: '{"version": 99}' });
    await restoreAppData(store, current);
    expect((await loadAppData(store)).data).toEqual(current);
    expect((await undoRestore(store))?.problem).toMatch(/newer version/);
    expect(store.items[STORAGE_KEY]).toBe('{"version": 99}');
  });

  it('undoes a restore on a new phone back to an empty app, also after a restart', async () => {
    const store = memoryStore();
    await restoreAppData(store, current);
    expect(await canUndoRestore(store)).toBe(true); // read again from storage, as after a restart
    expect(await undoRestore(store)).toEqual({ data: EMPTY_APP_DATA, problem: null });
    expect(store.items[STORAGE_KEY]).toBeUndefined();
    expect(await canUndoRestore(store)).toBe(false);
  });

  it('keeps the earlier undo record when a second restore fails to save', async () => {
    const original = serializeAppData(current);
    const store = memoryStore({ [STORAGE_KEY]: original });
    const first: AppData = { ...current, watchedPairs: ['GBPUSD'] };
    await restoreAppData(store, first);
    const undoAfterFirst = store.items[BEFORE_RESTORE_KEY];
    const failing: KeyValueStore = {
      ...store,
      setItem: async (key, value) => {
        if (key === STORAGE_KEY) throw new Error('Storage is full');
        await store.setItem(key, value);
      },
    };
    await expect(restoreAppData(failing, { ...current, watchedPairs: ['XAUUSD'] })).rejects.toThrow(
      'Storage is full',
    );
    expect(store.items[BEFORE_RESTORE_KEY]).toBe(undoAfterFirst);
    expect(JSON.parse(store.items[STORAGE_KEY]).watchedPairs).toEqual(['GBPUSD']);
    expect((await undoRestore(store))?.data).toEqual(current);
  });

  it('removes a new undo record when the first restore fails to save', async () => {
    const store = memoryStore({ [STORAGE_KEY]: serializeAppData(current) });
    const failing: KeyValueStore = {
      ...store,
      setItem: async (key, value) => {
        if (key === STORAGE_KEY) throw new Error('Storage is full');
        await store.setItem(key, value);
      },
    };
    await expect(restoreAppData(failing, current)).rejects.toThrow();
    expect(await canUndoRestore(store)).toBe(false);
  });
});

describe('screenshots (version 15)', () => {
  const shot = (n: number) => newScreenshotId(n, 0.5);

  it('starts older trades without screenshots and keeps them after that', () => {
    const doc = {
      ...current,
      version: 14,
      journal: current.journal.map(({ screenshots, ...rest }) => {
        void screenshots;
        return rest;
      }),
    };
    expect(parseAppData(JSON.stringify(doc)).data.journal[0].screenshots).toEqual([]);
    const saved: AppData = {
      ...current,
      journal: [{ ...appEntry, screenshots: [shot(1), shot(2)] }],
    };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it.each([
    ['five screenshots', [1, 2, 3, 4, 5].map(shot)],
    ['a bad id', ['../journal.json']],
    ['the same screenshot twice', [shot(1), shot(1)]],
  ])('refuses a trade with %s', (_, screenshots) => {
    const bad = { ...current, journal: [{ ...appEntry, screenshots }] };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });
});

describe('screenshots in older data and the undo copy', () => {
  it('never takes screenshots from a version 14 document, which could not have had them', () => {
    const junk = ['../bad.jpg', 'x', 'x', 'y', 'z', 'w'];
    const doc = {
      ...current,
      version: 14,
      journal: [{ ...appEntry, screenshots: junk }],
      pendingDuplicates: [
        {
          imported: { ...appEntry, screenshots: junk },
          existing: { ...appEntry, screenshots: junk },
        },
      ],
    };
    const { data, problem } = parseAppData(JSON.stringify(doc));
    expect(problem).toBeNull();
    expect(data.journal[0].screenshots).toEqual([]);
    expect(data.pendingDuplicates[0].imported.screenshots).toEqual([]);
    expect(data.pendingDuplicates[0].existing.screenshots).toEqual([]);
    expect(parseAppData(serializeAppData(data)).problem).toBeNull(); // reloads
  });

  it('tells "nothing to undo" apart from undo data it cannot read', async () => {
    expect(await readUndoCopy(memoryStore())).toEqual({ kind: 'none' });
    const fresh = memoryStore();
    await restoreAppData(fresh, current);
    expect(await readUndoCopy(fresh)).toEqual({ kind: 'none' }); // the app was empty
    const normal = memoryStore({ [STORAGE_KEY]: serializeAppData(current) });
    await restoreAppData(normal, current);
    expect(await readUndoCopy(normal)).toEqual({ kind: 'data', data: current });
    const newer = memoryStore({ [STORAGE_KEY]: '{"version": 99}' });
    await restoreAppData(newer, current);
    expect(await readUndoCopy(newer)).toEqual({ kind: 'unreadable' });
    const damaged = memoryStore({ [BEFORE_RESTORE_KEY]: 'not json' });
    expect(await readUndoCopy(damaged)).toEqual({ kind: 'unreadable' });
  });
});

describe('first-start choices (version 16)', () => {
  it('keeps the app as it was for data saved before the choices existed', () => {
    const doc = { ...current, version: 15 } as Record<string, unknown>;
    delete doc.setup;
    expect(parseAppData(JSON.stringify(doc)).data.setup).toEqual(EARLIER_USER_SETUP);
  });

  it('starts a new device with the first-start flow', () => {
    expect(parseAppData(null).data.setup).toEqual(NEW_DEVICE_SETUP);
    expect(NEW_DEVICE_SETUP.completed).toBe(false);
  });

  it('saves the choices and refuses damaged ones', () => {
    const saved: AppData = {
      ...current,
      setup: { ...EARLIER_USER_SETUP, start: 'empty', extraFields: false },
    };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
    const bad = { ...current, setup: { ...EARLIER_USER_SETUP, start: 'maybe' } };
    expect(parseAppData(JSON.stringify(bad)).problem).toMatch(/unknown format/);
  });
});

describe('trading accounts (version 17)', () => {
  const live = { id: 'live', name: 'Personal', currency: 'EUR' as const };
  const withoutAccount = ({ accountId, amount, ...rest }: JournalEntry) => {
    void accountId;
    void amount;
    return rest;
  };

  it('puts every earlier trade in the "Funded" account without an amount', () => {
    const doc = {
      ...current,
      version: 16,
      journal: current.journal.map(withoutAccount),
      pendingDuplicates: [
        { imported: withoutAccount(appEntry), existing: withoutAccount(appEntry) },
      ],
    } as Record<string, unknown>;
    delete doc.accounts;
    const { data, problem } = parseAppData(JSON.stringify(doc));
    expect(problem).toBeNull();
    expect(data.accounts).toEqual([EARLIER_FUNDED_ACCOUNT]);
    expect(data.journal[0]).toMatchObject({ accountId: 'funded', amount: null });
    expect(data.pendingDuplicates[0].imported).toMatchObject({ accountId: 'funded' });
    expect(parseAppData(serializeAppData(data)).problem).toBeNull(); // reloads
  });

  it('never takes an account or amount from older data, which could not have had them', () => {
    const doc = { ...current, version: 16, journal: [{ ...appEntry, accountId: 'x', amount: 9 }] };
    expect(parseAppData(JSON.stringify(doc)).data.journal[0]).toMatchObject({
      accountId: 'funded',
      amount: null,
    });
  });

  it('starts a new device with one account to rename', () => {
    expect(parseAppData(null).data.accounts).toEqual([NEW_DEVICE_ACCOUNT]);
  });

  it('saves several accounts and amounts', () => {
    const saved: AppData = {
      ...current,
      accounts: [EARLIER_FUNDED_ACCOUNT, live],
      journal: [appEntry, { ...appEntry, id: 'journal-2', accountId: 'live', amount: -45.5 }],
    };
    expect(parseAppData(serializeAppData(saved))).toEqual({ data: saved, problem: null });
  });

  it.each([
    ['no accounts', { accounts: [] }],
    ['a trade in an account that does not exist', { journal: [{ ...appEntry, accountId: 'x' }] }],
    ['an amount that is not a number', { journal: [{ ...appEntry, amount: '45' }] }],
    ['a trade without an account', { journal: [withoutAccount(appEntry)] }],
  ])('refuses %s', (_, change) => {
    expect(parseAppData(JSON.stringify({ ...current, ...change })).problem).toMatch(
      /unknown format/,
    );
  });
});
