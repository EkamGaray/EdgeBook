// Saving app data on the device, separate from React. Everything the app
// keeps is one versioned JSON document under one key, so it can be read,
// checked and migrated in a single place.
//
// The functions take a `KeyValueStore` instead of importing AsyncStorage
// directly: the app passes AsyncStorage, tests pass a simple in-memory store.
import type { SkippedRow } from '../import/trades';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import {
  NOT_ASSESSED,
  NO_PLAYBOOK_TAGS,
  NO_SCREENSHOTS,
  validDate,
  type JournalEntry,
} from './journal';
import { EARLIER_USER_SETUP, NEW_DEVICE_SETUP, isAppSetup, type AppSetup } from './appSetup';
import {
  EARLIER_FUNDED_ACCOUNT,
  NEW_DEVICE_ACCOUNT,
  isAccountList,
  type TradingAccount,
} from './accounts';
import { MAX_SCREENSHOTS, isScreenshotId } from './screenshots';
import { mergeImport, type PossibleDuplicate } from './merge';
import {
  DEFAULT_CHECKLIST,
  isSharedGroup,
  isUntouchedVersion6List,
  type ChecklistDay,
  type ChecklistItem,
} from '../review/checklist';
import type { RuleAdherence } from '../review/adherence';
import {
  CANDLE_LABELS,
  DEFAULT_AUDIT_QUESTIONS,
  WEEKDAY_LABELS,
  type AuditAnswer,
  type AuditQuestion,
  type PairWeek,
} from '../review/audit';
import { FIRST_PAIR, pairKey, type DailyPlan, type HtfBias } from '../review/daily';
import type { MonthlyReview } from '../review/monthly';
import { isValidLimits, type DailyLimits } from '../review/limits';
import {
  DEFAULT_KEY_TIMES,
  DEFAULT_SESSIONS,
  FIRST_DEFAULT_KEY_TIMES,
  FIRST_DEFAULT_SESSIONS,
  isUntouched,
  type TimeWindow,
} from '../review/sessions';
import {
  DEFAULT_DAY_PLAN,
  DEFAULT_PLAYBOOK,
  hasUsableSetups,
  isValidWindow,
  type Playbook,
  type PlaybookSetup,
} from '../review/playbook';
import { EMPTY_OPTIONS, OPTION_FIELDS, type FieldOptions } from '../stats/options';
import { NO_AUDIT, type ImprovementRule, type WeeklyReview } from '../review/weekly';

// Keeps the app's earlier name: changing it would hide everything saved so far.
export const STORAGE_KEY = 'trading-coach/app-data';
// Bump when the shape of AppData changes, and add a migration in parseAppData.
// 1: Notion import only. 2: import and journal side by side. 3: one journal
// that imported trades are merged into (PRODUCT.md decision 16). 4: journal
// entries gain session, emotions and the manual HTF / emotion assessments.
// 5: weekly reviews and improvement rules. ... 11: bias, Playbook ticks and
// weekly candles per pair, and the watchlist (decision 24). 12: the Playbook
// tab and trades tagged with a setup (decision 25). 13: daily limits, sessions
// and key times in the Playbook (decision 26). 14: when the last backup was
// made (decision 28). 15: screenshots on trades (decision 29). 16: the
// first-start choices (decision 31). 17: trading accounts; every trade belongs
// to one and may record its amount (decision 33).
export const SCHEMA_VERSION = 17;

// The same three methods AsyncStorage has.
export type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

// What the last Notion import did, shown in Settings.
export type ImportSummary = {
  fileName: string;
  importedAt: string; // ISO timestamp
  added: number;
  alreadyInJournal: number;
  skippedBefore: number; // look-alikes skipped at an earlier import
  skipped: SkippedRow[];
};

export type AppData = {
  version: typeof SCHEMA_VERSION;
  journal: JournalEntry[];
  lastImport: ImportSummary | null;
  // Imported trades that look like app-written ones, waiting for the trader
  // to choose "keep both" or "skip". Saved, so leaving the screen loses nothing.
  pendingDuplicates: PossibleDuplicate[];
  // Notion Trade IDs the trader chose to skip, so later imports don't ask again.
  skippedNotionIds: string[];
  // Completed weekly reviews and the rules they set (DESIGN.md D2–D4). Kept
  // forever, so the history shows how the trader's focus changed over time.
  reviews: WeeklyReview[];
  rules: ImprovementRule[];
  // Per-trade answers to "did this trade follow the week's rule?".
  adherence: RuleAdherence[];
  // The trader's "Before you trade" items and the ticks of every day.
  checklistItems: ChecklistItem[];
  checklistDays: ChecklistDay[];
  // The HTF ladder (PRODUCT.md decisions 19 and 24): today's bias per pair
  // per day, the month's and week's direction per pair, and the watchlist of
  // pairs that get a card on Home.
  dailyPlans: DailyPlan[];
  htfBiases: HtfBias[];
  watchedPairs: string[];
  // The Playbook tab (decision 25): setups, rules for every trade, risk.
  playbook: Playbook;
  // The trader's own tap-to-choose lists for Add trade (decision 20).
  fieldOptions: FieldOptions;
  // The trader's own discipline audit questions for the weekly review (decision 21).
  auditQuestions: AuditQuestion[];
  // Completed monthly reviews with their 80/20 snapshot (decision 22).
  monthlyReviews: MonthlyReview[];
  // When the trader last made a backup file (decision 28); null = never.
  lastBackupAt: string | null;
  // The first-start choices (decision 31).
  setup: AppSetup;
  // The trader's accounts (decision 33); never empty, every trade's
  // accountId is one of them.
  accounts: TradingAccount[];
};

// Everything except the review history; versions before 5 only had this.
type JournalData = Omit<
  AppData,
  | 'version'
  | 'reviews'
  | 'rules'
  | 'adherence'
  | 'checklistItems'
  | 'checklistDays'
  | 'dailyPlans'
  | 'htfBiases'
  | 'watchedPairs'
  | 'playbook'
  | 'fieldOptions'
  | 'auditQuestions'
  | 'monthlyReviews'
  | 'lastBackupAt'
  | 'setup'
  | 'accounts'
>;

export const EMPTY_APP_DATA: AppData = {
  version: SCHEMA_VERSION,
  journal: [],
  lastImport: null,
  pendingDuplicates: [],
  skippedNotionIds: [],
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
  setup: NEW_DEVICE_SETUP,
  accounts: [NEW_DEVICE_ACCOUNT],
};

export type LoadOutcome = {
  data: AppData;
  // Set when saved data existed but could not be used. The unreadable text is
  // kept under a backup key so nothing is silently lost.
  problem: string | null;
};

const UNKNOWN_FORMAT = 'Saved data on this device has an unknown format.';

export function serializeAppData(data: AppData): string {
  return JSON.stringify(data);
}

export function parseAppData(raw: string | null): LoadOutcome {
  if (raw === null) {
    return { data: EMPTY_APP_DATA, problem: null }; // nothing saved yet
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { data: EMPTY_APP_DATA, problem: 'Saved data on this device could not be read.' };
  }

  if (!isRecord(parsed) || typeof parsed.version !== 'number') {
    return { data: EMPTY_APP_DATA, problem: UNKNOWN_FORMAT };
  }
  if (parsed.version > SCHEMA_VERSION) {
    return {
      data: EMPTY_APP_DATA,
      problem: 'Saved data comes from a newer version of the app. Update the app to use it.',
    };
  }

  const journalData =
    parsed.version >= 17
      ? readJournalDocument(parsed, isJournalEntry)
      : addAccounts(
          parsed.version >= 15
            ? readJournalDocument(parsed, isVersion16JournalEntry)
            : addScreenshots(
                parsed.version >= 12
                  ? readJournalDocument(parsed, isVersion14JournalEntry)
                  : addPlaybookTags(
                      parsed.version >= 8
                        ? readJournalDocument(parsed, isVersion11JournalEntry)
                        : addTradeLogExtras(
                            parsed.version >= 4
                              ? readJournalDocument(parsed, isVersion7JournalEntry)
                              : parsed.version === 3
                                ? upgradeVersion3(
                                    readJournalDocument(parsed, isVersion3JournalEntry),
                                  )
                                : upgradeVersion3(migrateFromSideBySide(parsed)),
                          ),
                    ),
              ),
        );
  // Version 12 adds the Playbook tab; older data starts from the Notion Playbook.
  const playbook =
    parsed.version >= 12 ? readPlaybook(parsed.playbook, parsed.version) : DEFAULT_PLAYBOOK;
  // Version 4 → 5: no reviews or rules existed yet.
  const history = parsed.version >= 5 ? readHistory(parsed, parsed.version) : NO_HISTORY;
  // Version 5 → 6: the checklist starts with the default items, nothing ticked.
  const checklist = parsed.version >= 6 ? readChecklist(parsed, parsed.version) : NEW_CHECKLIST;
  // Version 6 → 7: no bias existed yet; checklist items get Playbook groups.
  const bias = parsed.version >= 7 ? readBias(parsed, parsed.version) : NO_BIAS;
  // Version 8 adds the option lists; they start empty (a blank slate), also
  // for version 8 documents saved before the lists existed.
  const fieldOptions = parsed.version >= 8 ? readFieldOptions(parsed.fieldOptions) : EMPTY_OPTIONS;
  const auditQuestions = readAuditQuestions(parsed.auditQuestions, parsed.version);
  // Version 10 adds monthly reviews; there were none before.
  const monthlyReviews = parsed.version >= 10 ? readMonthlyReviews(parsed.monthlyReviews) : [];
  // Version 14 records the last backup; there was none before.
  const lastBackupAt = parsed.version >= 14 ? readLastBackupAt(parsed.lastBackupAt) : null;
  // Version 16 adds the first-start choices; earlier data keeps the app as it was.
  const setup =
    parsed.version >= 16 ? (isAppSetup(parsed.setup) ? parsed.setup : null) : EARLIER_USER_SETUP;
  // Version 17 adds accounts; every earlier trade was on the funded account.
  const accounts =
    parsed.version >= 17
      ? isAccountList(parsed.accounts)
        ? parsed.accounts
        : null
      : [EARLIER_FUNDED_ACCOUNT];
  // Version 11 adds the watchlist (decision 24). Older bias, ticks and candles
  // all belonged to EURUSD, so it starts with EURUSD when any of them exist.
  const watchedPairs =
    parsed.version >= 11
      ? readWatchedPairs(parsed.watchedPairs)
      : history &&
          checklist &&
          bias &&
          usedFirstPair(history.reviews, checklist.checklistDays, bias)
        ? [FIRST_PAIR]
        : [];
  if (
    !journalData ||
    !history ||
    !checklist ||
    !bias ||
    !watchedPairs ||
    !playbook ||
    !fieldOptions ||
    !auditQuestions ||
    !monthlyReviews ||
    lastBackupAt === undefined ||
    !setup ||
    !accounts ||
    !everyTradeHasAccount(journalData, accounts)
  ) {
    return { data: EMPTY_APP_DATA, problem: UNKNOWN_FORMAT };
  }
  return {
    data: {
      version: SCHEMA_VERSION,
      ...journalData,
      ...history,
      ...checklist,
      ...bias,
      watchedPairs,
      playbook,
      fieldOptions,
      auditQuestions,
      monthlyReviews,
      lastBackupAt,
      setup,
      accounts,
    },
    problem: null,
  };
}

export async function loadAppData(store: KeyValueStore): Promise<LoadOutcome> {
  const raw = await store.getItem(STORAGE_KEY);
  const outcome = parseAppData(raw);
  if (outcome.problem && raw !== null) {
    await store.setItem(backupKey(), raw);
  }
  return outcome;
}

export async function saveAppData(store: KeyValueStore, data: AppData): Promise<void> {
  await store.setItem(STORAGE_KEY, serializeAppData(data));
}

// Version 3 is AppData with journal entries that lack the version 4 fields.
type Version3Entry = Omit<JournalEntry, 'session' | 'emotions' | keyof typeof NOT_ASSESSED>;
type Version3Data = Omit<JournalData, 'journal' | 'pendingDuplicates'> & {
  journal: Version3Entry[];
  pendingDuplicates: { imported: Version3Entry; existing: Version3Entry }[];
};

const NO_HISTORY = { reviews: [], rules: [], adherence: [] };
const NEW_CHECKLIST = { checklistItems: DEFAULT_CHECKLIST, checklistDays: [] };
const NO_BIAS = { dailyPlans: [], htfBiases: [] };

function readChecklist(
  parsed: Record<string, unknown>,
  version: number,
): { checklistItems: ChecklistItem[]; checklistDays: ChecklistDay[] } | null {
  const { checklistItems } = parsed;
  if (version >= 7) {
    if (!Array.isArray(checklistItems) || !checklistItems.every(isChecklistItem)) return null;
    const checklistDays = readChecklistDays(parsed.checklistDays, version, checklistItems);
    return checklistDays && { checklistItems, checklistDays };
  }
  // Version 6 → 7: items had no Playbook group. The untouched starting items
  // are replaced by the Playbook steps; the trader's own items become daily.
  if (!Array.isArray(checklistItems) || !checklistItems.every(isVersion6Item)) return null;
  const checklistDays = readChecklistDays(parsed.checklistDays, version, []); // all daily
  if (!checklistDays) return null;
  return {
    checklistItems: isUntouchedVersion6List(checklistItems)
      ? DEFAULT_CHECKLIST
      : checklistItems.map((item) => ({ ...item, group: 'daily' as const })),
    checklistDays,
  };
}

type Version10Day = Omit<ChecklistDay, 'pair'>;

function readChecklistDays(
  value: unknown,
  version: number,
  items: ChecklistItem[],
): ChecklistDay[] | null {
  if (!Array.isArray(value)) return null;
  if (version >= 11) return value.every(isChecklistDay) ? value : null;
  return value.every(isVersion10Day) ? splitByPair(value, items) : null;
}

// Version 10 → 11: ticks get a pair. Context steps become shared (null);
// chart steps, and ticks of steps no longer on the list, become EURUSD's.
function splitByPair(days: Version10Day[], items: ChecklistItem[]): ChecklistDay[] {
  const shared = new Set(items.filter((i) => isSharedGroup(i.group)).map((i) => i.id));
  return days.flatMap(({ date, checked }) =>
    [
      { date, pair: null, checked: checked.filter((id) => shared.has(id)) },
      { date, pair: FIRST_PAIR, checked: checked.filter((id) => !shared.has(id)) },
    ].filter((day) => day.checked.length > 0),
  );
}

function readWatchedPairs(value: unknown): string[] | null {
  return strings(value) && value.every((pair) => pairKey(pair) !== '') ? value : null;
}

function usedFirstPair(
  reviews: WeeklyReview[],
  days: ChecklistDay[],
  bias: { dailyPlans: DailyPlan[]; htfBiases: HtfBias[] },
): boolean {
  return (
    bias.dailyPlans.length > 0 ||
    bias.htfBiases.length > 0 ||
    days.some((day) => day.pair !== null) ||
    reviews.some((review) => review.candles.length > 0)
  );
}

function readFieldOptions(value: unknown): FieldOptions | null {
  if (value === undefined) return EMPTY_OPTIONS;
  if (!isRecord(value)) return null;
  const lists = OPTION_FIELDS.map((field) => value[field] ?? []);
  if (!lists.every(strings)) return null;
  return Object.fromEntries(OPTION_FIELDS.map((field, i) => [field, lists[i]])) as FieldOptions;
}

function readBias(
  parsed: Record<string, unknown>,
  version: number,
): {
  dailyPlans: DailyPlan[];
  htfBiases: HtfBias[];
} | null {
  // Version 10 → 11: every saved bias was EURUSD's.
  const dailyPlans = version >= 11 ? parsed.dailyPlans : withFirstPair(parsed.dailyPlans);
  const htfBiases = version >= 11 ? parsed.htfBiases : withFirstPair(parsed.htfBiases);
  return Array.isArray(dailyPlans) &&
    dailyPlans.every(isDailyPlan) &&
    Array.isArray(htfBiases) &&
    htfBiases.every(isHtfBias)
    ? { dailyPlans, htfBiases }
    : null;
}

function withFirstPair(value: unknown): unknown {
  return Array.isArray(value)
    ? value.map((v) => (isRecord(v) && !('pair' in v) ? { ...v, pair: FIRST_PAIR } : v))
    : value;
}

function isPair(v: unknown): v is string {
  return typeof v === 'string' && pairKey(v) !== '';
}

function isDailyPlan(v: unknown): v is DailyPlan {
  return (
    isRecord(v) &&
    validDate(v.date) &&
    isPair(v.pair) &&
    oneOf(['longsOnly', 'shortsOnly', 'noTrade'], v.bias) &&
    isTimestamp(v.updatedAt)
  );
}

function isHtfBias(v: unknown): v is HtfBias {
  return (
    isRecord(v) &&
    oneOf(['month', 'week'], v.timeframe) &&
    validDate(v.periodStart) &&
    isPair(v.pair) &&
    oneOf(['bullish', 'bearish', 'range'], v.direction) &&
    isTimestamp(v.updatedAt)
  );
}

function isVersion6Item(v: unknown): v is Omit<ChecklistItem, 'group'> {
  return isRecord(v) && typeof v.id === 'string' && typeof v.label === 'string';
}

function isChecklistItem(v: unknown): v is ChecklistItem {
  return isVersion6Item(v) && oneOf(['monthly', 'weekly', 'daily', 'context'], groupOf(v));
}

function groupOf(v: object): unknown {
  return (v as Record<string, unknown>).group;
}

function isVersion10Day(v: unknown): v is Version10Day {
  return isRecord(v) && validDate(v.date) && strings(v.checked);
}

function isChecklistDay(v: unknown): v is ChecklistDay {
  if (!isRecord(v)) return false;
  return (v.pair === null || isPair(v.pair)) && isVersion10Day(v);
}

function readHistory(
  parsed: Record<string, unknown>,
  version: number,
): {
  reviews: WeeklyReview[];
  rules: ImprovementRule[];
  adherence: RuleAdherence[];
} | null {
  // `adherence` and a review's `previousRuleAdherence` were added while
  // version 5 was in testing; documents saved before that have none.
  const adherence = parsed.adherence ?? [];
  const reviews = Array.isArray(parsed.reviews)
    ? parsed.reviews.map((r) => (isRecord(r) ? withCandles(r, version) : r))
    : parsed.reviews;
  const { rules } = parsed;
  if (
    !Array.isArray(reviews) ||
    reviews.includes(DAMAGED) ||
    !reviews.every(isWeeklyReview) ||
    !Array.isArray(rules) ||
    !rules.every(isImprovementRule) ||
    !Array.isArray(adherence) ||
    !adherence.every(isRuleAdherence)
  ) {
    return null;
  }
  return { reviews, rules, adherence };
}

// Version 7 → 8: the Trade Log extras (HTF DOL, entry type, followed HTF
// bias, model) start empty; nothing is guessed.
function addTradeLogExtras(
  data: {
    journal: Version7Entry[];
    lastImport: ImportSummary | null;
    pendingDuplicates: { imported: Version7Entry; existing: Version7Entry }[];
    skippedNotionIds: string[];
  } | null,
): JournalDocument<Version11Entry> | null {
  if (!data) return null;
  const upgrade = (entry: Version7Entry): Version11Entry => ({ ...NO_TRADE_LOG_EXTRAS, ...entry });
  return {
    ...data,
    journal: data.journal.map(upgrade),
    pendingDuplicates: data.pendingDuplicates.map((d) => ({
      imported: upgrade(d.imported),
      existing: upgrade(d.existing),
    })),
  };
}

type JournalDocument<E> = {
  journal: E[];
  lastImport: ImportSummary | null;
  pendingDuplicates: { imported: E; existing: E }[];
  skippedNotionIds: string[];
};

// Version 11 → 12: trades start without a Playbook setup.
function addPlaybookTags(
  data: JournalDocument<Version11Entry> | null,
): JournalDocument<Version14Entry> | null {
  if (!data) return null;
  const upgrade = (entry: Version11Entry): Version14Entry => ({ ...NO_PLAYBOOK_TAGS, ...entry });
  return {
    ...data,
    journal: data.journal.map(upgrade),
    pendingDuplicates: data.pendingDuplicates.map((d) => ({
      imported: upgrade(d.imported),
      existing: upgrade(d.existing),
    })),
  };
}

// A trade pointing to an account that does not exist means damaged data.
function everyTradeHasAccount(data: JournalData, accounts: TradingAccount[]): boolean {
  const ids = new Set(accounts.map((a) => a.id));
  return [
    ...data.journal,
    ...data.pendingDuplicates.flatMap((d) => [d.imported, d.existing]),
  ].every((entry) => ids.has(entry.accountId));
}

// Version 16 → 17: every trade goes to the funded account, without an amount.
function addAccounts(data: JournalDocument<Version16Entry> | null): JournalData | null {
  if (!data) return null;
  // Set deliberately, never taken from the older entry (see addScreenshots).
  const upgrade = (entry: Version16Entry): JournalEntry => ({
    ...entry,
    accountId: EARLIER_FUNDED_ACCOUNT.id,
    amount: null,
  });
  return {
    ...data,
    journal: data.journal.map(upgrade),
    pendingDuplicates: data.pendingDuplicates.map((d) => ({
      imported: upgrade(d.imported),
      existing: upgrade(d.existing),
    })),
  };
}

// Version 14 → 15: trades start without screenshots.
function addScreenshots(
  data: JournalDocument<Version14Entry> | null,
): JournalDocument<Version16Entry> | null {
  if (!data) return null;
  // Set deliberately, never taken from the older entry: a field these
  // versions did not have cannot be trusted (it was never validated).
  const upgrade = (entry: Version14Entry): Version16Entry => ({ ...entry, ...NO_SCREENSHOTS });
  return {
    ...data,
    journal: data.journal.map(upgrade),
    pendingDuplicates: data.pendingDuplicates.map((d) => ({
      imported: upgrade(d.imported),
      existing: upgrade(d.existing),
    })),
  };
}

// Version 3 → 4: new fields start empty and the assessments start as "not
// assessed". Nothing is guessed from the result.
function upgradeVersion3(data: Version3Data | null): JournalData | null {
  if (!data) {
    return null;
  }
  const upgrade = (entry: Version3Entry): JournalEntry => ({
    session: null,
    emotions: '',
    ...NOT_ASSESSED,
    ...entry,
  });
  return {
    ...data,
    journal: data.journal.map(upgrade),
    pendingDuplicates: data.pendingDuplicates.map((d) => ({
      imported: upgrade(d.imported),
      existing: upgrade(d.existing),
    })),
  };
}

// Shared reader for versions 3 and 4; only the entry check differs.
function readJournalDocument<E>(
  parsed: Record<string, unknown>,
  isEntry: (value: unknown) => value is E,
): {
  journal: E[];
  lastImport: ImportSummary | null;
  pendingDuplicates: { imported: E; existing: E }[];
  skippedNotionIds: string[];
} | null {
  const { journal, pendingDuplicates } = parsed;
  // `skippedNotionIds` and `lastImport.skippedBefore` were added during
  // testing of version 3; documents saved before that simply have none.
  const skippedNotionIds = parsed.skippedNotionIds ?? [];
  const lastImport = isRecord(parsed.lastImport)
    ? { skippedBefore: 0, ...parsed.lastImport }
    : parsed.lastImport;
  if (
    !Array.isArray(journal) ||
    !journal.every(isEntry) ||
    !isImportSummaryOrNull(lastImport) ||
    !Array.isArray(pendingDuplicates) ||
    !pendingDuplicates.every((d) => isRecord(d) && isEntry(d.imported) && isEntry(d.existing)) ||
    !strings(skippedNotionIds)
  ) {
    return null;
  }
  return {
    journal: journal as E[],
    lastImport,
    pendingDuplicates: pendingDuplicates as { imported: E; existing: E }[],
    skippedNotionIds: skippedNotionIds as string[],
  };
}

// Versions 1 and 2 kept the Notion import apart from the journal. They become
// one journal: app-written entries stay as they were, and the stored import
// is merged in with the same rules as a new import, so nothing is lost and
// look-alikes wait for the trader's decision.
function migrateFromSideBySide(parsed: Record<string, unknown>): Version3Data | null {
  if (parsed.version !== 1 && parsed.version !== 2) {
    return null;
  }
  const oldJournal = parsed.version === 2 ? parsed.journal : [];
  const { notionImport } = parsed;
  if (
    !Array.isArray(oldJournal) ||
    !oldJournal.every(isVersion2JournalEntry) ||
    !isVersion2ImportOrNull(notionImport)
  ) {
    return null;
  }

  const journal: Version3Entry[] = oldJournal.map((entry) => ({ ...entry, notionTradeId: null }));
  if (!notionImport) {
    return { journal, lastImport: null, pendingDuplicates: [], skippedNotionIds: [] };
  }

  const imported = notionImport.result.trades.map((trade) => ({
    ...trade,
    direction: null, // not imported before version 3
    session: null,
    emotions: '',
    reflection: '',
    ...NO_TRADE_LOG_EXTRAS,
  }));
  // mergeImport works on full entries; the extra fields are dropped again by
  // the version 3 shape and restored by upgradeVersion3.
  const merged = mergeImport(journal.map(toFullEntry), imported, EARLIER_FUNDED_ACCOUNT.id);
  return {
    journal: merged.journal,
    lastImport: {
      fileName: notionImport.fileName,
      importedAt: notionImport.importedAt,
      added: merged.added,
      alreadyInJournal: merged.alreadyInJournal,
      skippedBefore: 0,
      skipped: notionImport.result.skipped,
    },
    pendingDuplicates: merged.possibleDuplicates,
    skippedNotionIds: [],
  };
}

// undefined = damaged (refused); null = no backup made yet.
function readLastBackupAt(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

// The data from before the last restore, kept so the restore can be undone
// (decision 28). Raw text, exactly as it was stored.
export const BEFORE_RESTORE_KEY = `${STORAGE_KEY}/before-restore`;

// The undo record says what was saved before the restore: the raw text, or
// null when nothing was saved yet (a restore on a new phone).
type UndoRecord = { previous: string | null };

// Replaces the saved data with a restored backup, keeping what was there.
// If writing the restored data fails, the earlier undo record is put back,
// so a failed restore never loses the way back to older data.
export async function restoreAppData(store: KeyValueStore, data: AppData): Promise<void> {
  const previous = await store.getItem(STORAGE_KEY);
  const earlierUndo = await store.getItem(BEFORE_RESTORE_KEY);
  const record: UndoRecord = { previous };
  await store.setItem(BEFORE_RESTORE_KEY, JSON.stringify(record));
  try {
    await saveAppData(store, data);
  } catch (caught) {
    if (earlierUndo === null) await store.removeItem(BEFORE_RESTORE_KEY);
    else await store.setItem(BEFORE_RESTORE_KEY, earlierUndo);
    throw caught;
  }
}

// Puts back what was saved before the last restore, exactly as it was; on a
// new phone that means nothing saved (an empty app). null = nothing to undo.
export async function undoRestore(store: KeyValueStore): Promise<LoadOutcome | null> {
  const record = readUndoRecord(await store.getItem(BEFORE_RESTORE_KEY));
  if (record === null) return null;
  if (record.previous === null) await store.removeItem(STORAGE_KEY);
  else await store.setItem(STORAGE_KEY, record.previous);
  await store.removeItem(BEFORE_RESTORE_KEY);
  return parseAppData(record.previous);
}

// The data kept for undoing a restore, when it can be read (its trades'
// screenshots must not be cleaned up while the undo is possible).
export type UndoCopy =
  | { kind: 'none' } // nothing to undo, or the app was empty before
  | { kind: 'data'; data: AppData }
  | { kind: 'unreadable' }; // kept for undo, but this version cannot read it

export async function readUndoCopy(store: KeyValueStore): Promise<UndoCopy> {
  const raw = await store.getItem(BEFORE_RESTORE_KEY);
  if (raw === null) return { kind: 'none' };
  const record = readUndoRecord(raw);
  if (record === null) return { kind: 'unreadable' };
  if (record.previous === null) return { kind: 'none' };
  const outcome = parseAppData(record.previous);
  return outcome.problem ? { kind: 'unreadable' } : { kind: 'data', data: outcome.data };
}

function readUndoRecord(raw: string | null): UndoRecord | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && (parsed.previous === null || typeof parsed.previous === 'string')) {
      return { previous: parsed.previous };
    }
  } catch {
    // falls through: a damaged record cannot be undone
  }
  return null;
}

export async function canUndoRestore(store: KeyValueStore): Promise<boolean> {
  return readUndoRecord(await store.getItem(BEFORE_RESTORE_KEY)) !== null;
}

function backupKey(): string {
  return `${STORAGE_KEY}/unreadable-${new Date().toISOString()}`;
}

// Saved data crosses a trust boundary: validate nested records before use.

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const SKIP_REASONS = ['empty row', 'not a Funded trade', 'no valid date'];
const nullableString = (v: unknown) => v === null || typeof v === 'string';
const nullableNumber = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v));
const nullableBoolean = (v: unknown) => v === null || typeof v === 'boolean';
const strings = (v: unknown) => Array.isArray(v) && v.every((s) => typeof s === 'string');
const isTimestamp = (v: unknown) => typeof v === 'string' && Number.isFinite(Date.parse(v));
const countOf = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

function isTrade(v: unknown): v is Record<string, unknown> {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    validDate(v.date) &&
    nullableString(v.pair) &&
    nullableNumber(v.resultR) &&
    nullableNumber(v.plannedRR) &&
    nullableBoolean(v.smt) &&
    strings(v.setups) &&
    nullableString(v.keyLevel) &&
    nullableBoolean(v.processWin) &&
    (v.mistakeTypes === null || strings(v.mistakeTypes))
  );
}

function isSkippedRow(row: unknown): boolean {
  return (
    isRecord(row) &&
    Number.isInteger(row.rowNumber) &&
    typeof row.tradeId === 'string' &&
    SKIP_REASONS.includes(String(row.reason))
  );
}

function toFullEntry(entry: Version3Entry): JournalEntry {
  return { session: null, emotions: '', ...NOT_ASSESSED, ...entry };
}

function isVersion2JournalEntry(v: unknown): v is Omit<Version3Entry, 'notionTradeId'> {
  return (
    isTrade(v) &&
    v.source === 'journal' &&
    [null, 'long', 'short'].includes(v.direction as null | string) &&
    typeof v.reflection === 'string'
  );
}

function isVersion3JournalEntry(v: unknown): v is Version3Entry {
  return isVersion2JournalEntry(v) && nullableString((v as Record<string, unknown>).notionTradeId);
}

const oneOf = (options: readonly (string | null)[], v: unknown) =>
  options.includes(v as string | null);

type Version16Entry = Omit<JournalEntry, 'accountId' | 'amount'>;
type Version14Entry = Omit<Version16Entry, keyof typeof NO_SCREENSHOTS>;
type Version11Entry = Omit<Version14Entry, keyof typeof NO_PLAYBOOK_TAGS>;
type Version7Entry = Omit<Version11Entry, keyof typeof NO_TRADE_LOG_EXTRAS>;

function isJournalEntry(v: unknown): v is JournalEntry {
  if (!isVersion16JournalEntry(v)) return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.accountId === 'string' &&
    e.accountId !== '' &&
    (e.amount === null || (typeof e.amount === 'number' && Number.isFinite(e.amount)))
  );
}

function isVersion16JournalEntry(v: unknown): v is Version16Entry {
  if (!isVersion14JournalEntry(v)) return false;
  const shots = (v as Record<string, unknown>).screenshots;
  return (
    Array.isArray(shots) &&
    shots.length <= MAX_SCREENSHOTS &&
    shots.every(isScreenshotId) &&
    new Set(shots).size === shots.length
  );
}

function isVersion14JournalEntry(v: unknown): v is Version14Entry {
  if (!isVersion11JournalEntry(v)) return false;
  const e = v as Record<string, unknown>;
  return nullableString(e.playbookSetupId) && strings(e.triggers) && strings(e.confirmations);
}

function isVersion11JournalEntry(v: unknown): v is Version11Entry {
  if (!isVersion7JournalEntry(v)) return false;
  const e = v as Record<string, unknown>;
  return (
    strings(e.htfDol) &&
    nullableString(e.entryType) &&
    nullableBoolean(e.followedHtfBias) &&
    nullableBoolean(e.model)
  );
}

function isVersion7JournalEntry(v: unknown): v is Version7Entry {
  if (!isVersion3JournalEntry(v)) {
    return false;
  }
  const e = v as Record<string, unknown>;
  return (
    nullableString(e.session) &&
    typeof e.emotions === 'string' &&
    oneOf([null, 'well-justified', 'questionable'], e.htfQuality) &&
    typeof e.htfNote === 'string' &&
    oneOf([null, 'yes', 'no', 'unsure'], e.emotionInfluence) &&
    typeof e.emotionNote === 'string'
  );
}

type Version2Import = {
  fileName: string;
  importedAt: string;
  result: {
    trades: Omit<JournalEntry, 'source' | 'direction' | 'reflection' | 'notionTradeId'>[];
    skipped: SkippedRow[];
  };
};

function isVersion2ImportOrNull(value: unknown): value is Version2Import | null {
  if (value === null || value === undefined) {
    return true;
  }
  return (
    isRecord(value) &&
    value.source === 'notion-csv' &&
    typeof value.fileName === 'string' &&
    isTimestamp(value.importedAt) &&
    isRecord(value.result) &&
    Array.isArray(value.result.trades) &&
    value.result.trades.every(isTrade) &&
    Array.isArray(value.result.skipped) &&
    value.result.skipped.every(isSkippedRow)
  );
}

function isImportSummaryOrNull(value: unknown): value is ImportSummary | null {
  if (value === null) {
    return true;
  }
  return (
    isRecord(value) &&
    typeof value.fileName === 'string' &&
    isTimestamp(value.importedAt) &&
    countOf(value.added) &&
    countOf(value.alreadyInJournal) &&
    countOf(value.skippedBefore) &&
    Array.isArray(value.skipped) &&
    value.skipped.every(isSkippedRow)
  );
}

function isWeekStartDate(v: unknown): boolean {
  return validDate(v) && new Date(`${v}T12:00:00Z`).getUTCDay() === 1;
}

function isImprovementRule(v: unknown): v is ImprovementRule {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.sourceReviewId === 'string' &&
    typeof v.focus === 'string' &&
    typeof v.trigger === 'string' &&
    typeof v.action === 'string' &&
    typeof v.successMeasure === 'string' &&
    isWeekStartDate(v.startDate) &&
    validDate(v.endDate) &&
    isTimestamp(v.createdAt)
  );
}

const WEEK_SUMMARY_COUNTS = [
  'trades',
  'withResult',
  'wins',
  'losses',
  'breakevens',
  'processWins',
  'processAssessed',
  'mistakesRecorded',
  'htfQuestionable',
  'htfAssessed',
  'emotionAffected',
  'emotionAssessed',
] as const;

function isWeekSummary(v: unknown): boolean {
  return (
    isRecord(v) &&
    WEEK_SUMMARY_COUNTS.every((key) => countOf(v[key])) &&
    nullableNumber(v.netR) &&
    nullableNumber(v.averageR) &&
    Array.isArray(v.mistakeCounts) &&
    v.mistakeCounts.every((m) => isRecord(m) && typeof m.type === 'string' && countOf(m.count))
  );
}

// Marks a review that could not be upgraded, so the whole document is refused.
const DAMAGED = Symbol('damaged review');

// Fields added later start empty for reviews saved before them
// (previousRuleAdherence during version 5, the audit in version 9); before
// version 11 the one candle is upgraded too.
function withCandles(review: Record<string, unknown>, version: number) {
  const upgraded = version >= 11 ? review : candlePerPair(review);
  return upgraded === null ? DAMAGED : { previousRuleAdherence: null, ...NO_AUDIT, ...upgraded };
}

// Version 10 → 11: the review's one candle becomes EURUSD's, kept whenever
// any part of it was saved (also a week bias without a candle). A damaged
// candle returns null: the document is refused, never guessed at.
function candlePerPair(review: Record<string, unknown>): Record<string, unknown> | null {
  const { candle = null, highDay = null, lowDay = null, weekBias = null, ...rest } = review;
  const old = { pair: FIRST_PAIR, candle, highDay, lowDay, weekBias };
  if (!isPairWeek(old)) return null;
  const saved = candle !== null || highDay !== null || lowDay !== null || weekBias !== null;
  return { ...rest, candles: saved ? [old] : [] };
}

function isPairWeek(v: unknown): v is PairWeek {
  return (
    isRecord(v) &&
    isPair(v.pair) &&
    oneOf([null, ...Object.keys(CANDLE_LABELS)], v.candle) &&
    oneOf([null, ...Object.keys(WEEKDAY_LABELS)], v.highDay) &&
    oneOf([null, ...Object.keys(WEEKDAY_LABELS)], v.lowDay) &&
    oneOf([null, 'bullish', 'bearish', 'range'], v.weekBias)
  );
}

function isWeeklyReview(v: unknown): v is WeeklyReview {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    isWeekStartDate(v.weekStart) &&
    validDate(v.weekEnd) &&
    isTimestamp(v.completedAt) &&
    isWeekSummary(v.summary) &&
    nullableString(v.previousRuleId) &&
    (v.previousRuleAdherence === null || isAdherenceSummary(v.previousRuleAdherence)) &&
    typeof v.previousRuleLearning === 'string' &&
    typeof v.focus === 'string' &&
    typeof v.lesson === 'string' &&
    typeof v.nextRuleId === 'string' &&
    Array.isArray(v.candles) &&
    v.candles.every(isPairWeek) &&
    !('candle' in v) &&
    Array.isArray(v.audit) &&
    v.audit.every(isAuditAnswer) &&
    (v.againstBias === null || countOf(v.againstBias)) &&
    (v.keptNoTradeDays === null || countOf(v.keptNoTradeDays))
  );
}

// Version 12 → 13: the daily limits, sessions and key times start from the
// trader's choices (decision 26).
function readPlaybook(raw: unknown, version: number): Playbook | null {
  if (!isRecord(raw)) return null;
  const value = version >= 13 ? raw : { ...DEFAULT_DAY_PLAN, ...raw };
  const { setups, rules, risk, limits, sessions, keyTimes } = value;
  return isLimits(limits) &&
    isWindowList(sessions) &&
    isWindowList(keyTimes) &&
    Array.isArray(setups) &&
    setups.every(isSetup) &&
    hasUsableSetups(setups) &&
    Array.isArray(rules) &&
    rules.every(
      (r) => isRecord(r) && typeof r.text === 'string' && oneOf(['do', 'dont'], r.kind),
    ) &&
    Array.isArray(risk) &&
    risk.every((r) => isRecord(r) && typeof r.value === 'string' && typeof r.label === 'string')
    ? {
        setups,
        rules,
        risk,
        limits,
        // Earlier starting lists, never changed, become the current ones.
        sessions: isUntouched(sessions, FIRST_DEFAULT_SESSIONS) ? DEFAULT_SESSIONS : sessions,
        keyTimes: isUntouched(keyTimes, FIRST_DEFAULT_KEY_TIMES) ? DEFAULT_KEY_TIMES : keyTimes,
      }
    : null;
}

function isLimits(v: unknown): v is DailyLimits {
  return (
    isRecord(v) &&
    (v.maxTrades === null || typeof v.maxTrades === 'number') &&
    (v.dailyStopR === null || typeof v.dailyStopR === 'number') &&
    isValidLimits({ maxTrades: v.maxTrades, dailyStopR: v.dailyStopR })
  );
}

function isWindowList(v: unknown): v is TimeWindow[] {
  return (
    Array.isArray(v) &&
    v.every(
      (w) =>
        isRecord(w) &&
        typeof w.name === 'string' &&
        typeof w.start === 'string' &&
        typeof w.end === 'string' &&
        isValidWindow({ name: w.name, start: w.start, end: w.end }),
    )
  );
}

function isSetup(v: unknown): v is PlaybookSetup {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.summary === 'string' &&
    strings(v.timeframes) &&
    strings(v.triggers) &&
    strings(v.confirmations) &&
    typeof v.entry === 'string' &&
    typeof v.stop === 'string' &&
    (v.targetR === null || typeof v.targetR === 'number') &&
    strings(v.management)
  );
}

function readMonthlyReviews(value: unknown): MonthlyReview[] | null {
  return Array.isArray(value) && value.every(isMonthlyReview) ? value : null;
}

function isContributor(v: unknown): boolean {
  return (
    isRecord(v) &&
    typeof v.dimension === 'string' &&
    typeof v.value === 'string' &&
    typeof v.netR === 'number' &&
    Number.isFinite(v.netR) &&
    countOf(v.trades)
  );
}

function isMonthlyReview(v: unknown): v is MonthlyReview {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.month === 'string' &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(v.month) &&
    isTimestamp(v.completedAt) &&
    countOf(v.trades) &&
    countOf(v.withResult) &&
    nullableNumber(v.netR) &&
    Array.isArray(v.positive) &&
    v.positive.every(isContributor) &&
    Array.isArray(v.negative) &&
    v.negative.every(isContributor) &&
    typeof v.increase === 'string' &&
    typeof v.reduce === 'string' &&
    typeof v.paragraph === 'string'
  );
}

function isAuditAnswer(v: unknown): v is AuditAnswer {
  return (
    isRecord(v) &&
    typeof v.questionId === 'string' &&
    typeof v.label === 'string' &&
    typeof v.goodAnswer === 'boolean' &&
    nullableBoolean(v.answer) &&
    typeof v.fromJournal === 'boolean'
  );
}

function isAuditQuestion(v: unknown): v is AuditQuestion {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.label === 'string' &&
    typeof v.goodAnswer === 'boolean' &&
    oneOf([null, 'followedModel', 'journaledEverySession'], v.prefill)
  );
}

// Version 9 adds the trader's audit questions; older data starts with the
// questions from the Notion Weekly Review template.
function readAuditQuestions(value: unknown, version: number): AuditQuestion[] | null {
  if (version < 9) return DEFAULT_AUDIT_QUESTIONS;
  return Array.isArray(value) && value.every(isAuditQuestion) ? value : null;
}

function isRuleAdherence(v: unknown): v is RuleAdherence {
  return (
    isRecord(v) &&
    typeof v.ruleId === 'string' &&
    typeof v.entryId === 'string' &&
    ['followed', 'broke', 'notApplicable'].includes(String(v.status)) &&
    isTimestamp(v.assessedAt)
  );
}

function isAdherenceSummary(v: unknown): boolean {
  return (
    isRecord(v) &&
    countOf(v.followed) &&
    countOf(v.broke) &&
    countOf(v.notApplicable) &&
    countOf(v.notAssessed) &&
    (v.rate === null || (typeof v.rate === 'number' && v.rate >= 0 && v.rate <= 1))
  );
}
