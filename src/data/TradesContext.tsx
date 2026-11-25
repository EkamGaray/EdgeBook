import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

// One journal for the whole app (PRODUCT.md decision 16): trades written in
// the app and trades imported from Notion live in the same list. The rules
// for combining them are in merge.ts; saving is in storage.ts.
import { importTrades } from '../import/trades';
import {
  addOption,
  cleanOption,
  removeOption,
  type AddOutcome,
  type OptionField,
} from '../stats/options';
import { setAdherence, type AdherenceStatus } from '../review/adherence';
import type { AuditQuestion } from '../review/audit';
import type { MonthlyReview } from '../review/monthly';
import type { Playbook } from '../review/playbook';
import { toggleItem, type ChecklistItem } from '../review/checklist';
import {
  addWatchedPair,
  removeWatchedPair,
  setDailyBias,
  setHtfBias,
  type DailyBias,
  type HtfDirection,
  type HtfTimeframe,
} from '../review/daily';
import type { ImprovementRule, WeeklyReview } from '../review/weekly';
import type { JournalEntry } from './journal';
import {
  addAccount,
  accountUse,
  newAccountId,
  removeAccount,
  renameAccount,
  setAccountCurrency,
  type Currency,
  type TradingAccount,
} from './accounts';
import {
  combinePending,
  fillMissingContext,
  mergeImport,
  resolveDuplicate as resolveOne,
  type PossibleDuplicate,
} from './merge';
import { localToday } from '../stats/dates';
import {
  backupFileName,
  makeBackup,
  readBackup,
  screenshotsUsedBy,
  withAvailableScreenshots,
  type ReadBackup,
  type ScreenshotFiles,
} from './backup';
import {
  listScreenshots,
  readScreenshot,
  removeScreenshot,
  writeScreenshot,
} from './screenshotStore';
import { unusedScreenshots } from './screenshots';
import { pickBackupFile, shareBackupFile } from './backupFile';
import { applySetup, type SetupChoices } from './onboarding';
import {
  EMPTY_APP_DATA,
  canUndoRestore,
  loadAppData,
  readUndoCopy,
  restoreAppData,
  saveAppData,
  undoRestore,
  type AppData,
} from './storage';

function useTradeState() {
  const [data, setData] = useState<AppData>(EMPTY_APP_DATA);
  const savedData = useRef<AppData>(EMPTY_APP_DATA);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(true);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [revision, setRevision] = useState(0);

  function reload() {
    return loadAppData(AsyncStorage)
      .then((outcome) => {
        savedData.current = outcome.data;
        setData(outcome.data);
        setError(outcome.problem);
        setBlocked(outcome.problem !== null);
        // Only when the journal is known, so no image a trade uses is removed.
        if (!outcome.problem) void cleanUpScreenshots(outcome.data);
      })
      .catch((caught) => {
        setBlocked(true);
        setError(`Saved data could not be loaded. Writes are paused: ${messageOf(caught)}`);
      })
      .finally(() => setReady(true));
  }
  const [canUndo, setCanUndo] = useState(false);
  useEffect(() => {
    void reload();
    void canUndoRestore(AsyncStorage).then(setCanUndo);
  }, []);

  async function commit(update: (current: AppData) => AppData): Promise<boolean> {
    if (blocked || lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const next = update(savedData.current);
      await saveAppData(AsyncStorage, next);
      savedData.current = next;
      setData(next);
      setRevision((v) => v + 1);
      setError(null);
      return true;
    } catch (caught) {
      setError(
        `Changes were not saved. Your previously saved data is unchanged. ${messageOf(caught)}`,
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const [contextNotice, setContextNotice] = useState<string | null>(null);
  async function chooseFile(mode: 'import' | 'context' = 'import') {
    if (blocked || lock.current) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync();
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const raw = asset.file ? await asset.file.text() : await (await fetch(asset.uri)).text();
      const result = importTrades(raw);
      if (mode === 'context') {
        let updated = 0;
        const saved = await commit((current) => {
          const filled = fillMissingContext(current.journal, result.trades);
          updated = filled.updated;
          return { ...current, journal: filled.journal };
        });
        if (saved)
          setContextNotice(
            updated
              ? `Filled missing context on ${updated} ${updated === 1 ? 'trade' : 'trades'}.`
              : 'No missing context could be filled. Check that the CSV includes Session, Direction and matching Notion Trade IDs; app-written trades can be edited in Journal.',
          );
        return;
      }
      const importedAt = new Date().toISOString();
      await commit((current) => {
        // Notion trades go to the first account (decision 33; only Funded
        // trades are imported, and older data's first account is "Funded").
        const merged = mergeImport(
          current.journal,
          result.trades,
          current.accounts[0].id,
          current.skippedNotionIds,
        );
        return {
          ...current,
          journal: merged.journal,
          lastImport: {
            fileName: asset.name,
            importedAt,
            added: merged.added,
            alreadyInJournal: merged.alreadyInJournal,
            skippedBefore: merged.skippedBefore,
            skipped: result.skipped,
          },
          // Questions from earlier imports stay until answered.
          pendingDuplicates: combinePending(
            current.pendingDuplicates,
            merged.possibleDuplicates,
            merged.journal,
            current.skippedNotionIds,
          ),
        };
      });
    } catch (caught) {
      setError(messageOf(caught));
    }
  }
  // The trader's answer for one possible duplicate: add the imported trade
  // next to the app-written one, or leave it out.
  async function resolveDuplicate(duplicate: PossibleDuplicate, choice: 'keepBoth' | 'skip') {
    await commit((current) => resolveOne(current, duplicate, choice));
  }
  // Removes every trade that came from Notion, including edits made to them,
  // and forgets earlier import answers; trades written in the app stay.
  async function removeImport() {
    await commit((current) => ({
      ...current,
      journal: current.journal.filter((entry) => entry.notionTradeId === null),
      lastImport: null,
      pendingDuplicates: [],
      skippedNotionIds: [],
    }));
  }
  // Saves a completed weekly review together with the rule it sets. Reviews
  // and rules are only added, never replaced, so the history stays intact.
  async function saveReview(review: WeeklyReview, rule: ImprovementRule) {
    return commit((current) => ({
      ...current,
      reviews: [...current.reviews, review],
      rules: [...current.rules, rule],
    }));
  }
  // Saves a trade and, when a rule applied that day, the answer to "did this
  // trade follow the rule?" in the same step, so they never get out of sync.
  async function saveEntry(
    entry: JournalEntry,
    ruleAnswer?: { ruleId: string; status: AdherenceStatus | null },
  ) {
    const now = new Date().toISOString();
    return commit((current) => ({
      ...current,
      journal: current.journal.some((t) => t.id === entry.id)
        ? current.journal.map((t) => (t.id === entry.id ? entry : t))
        : [...current.journal, entry],
      adherence: ruleAnswer
        ? setAdherence(current.adherence, ruleAnswer.ruleId, entry.id, ruleAnswer.status, now)
        : current.adherence,
    }));
  }
  // Ticks or unticks one Playbook step on a pair's card (context steps are
  // shared by all pairs) for the period `date` falls in.
  async function toggleChecklist(date: string, item: ChecklistItem, pair: string | null) {
    return commit((current) => ({
      ...current,
      checklistDays: toggleItem(current.checklistDays, item, date, pair),
    }));
  }
  // Adds a pair to the watchlist on Home. Returns a message when refused.
  async function addPair(pair: string): Promise<string | null> {
    try {
      addWatchedPair(data.watchedPairs, pair); // checks the name before saving
    } catch (caught) {
      return messageOf(caught);
    }
    const saved = await commit((current) => ({
      ...current,
      watchedPairs: addWatchedPair(current.watchedPairs, pair),
    }));
    return saved ? null : 'The pair was not saved. Try again.';
  }
  // Removes a pair's card; its saved bias and ticks stay in the history.
  async function removePair(pair: string) {
    return commit((current) => ({
      ...current,
      watchedPairs: removeWatchedPair(current.watchedPairs, pair),
    }));
  }
  // Adds an option to one of the trader's lists (Add trade). Returns the
  // stored value, or a message when the value is refused.
  async function addFieldOption(field: OptionField, value: string): Promise<AddOutcome> {
    let clean: string;
    try {
      clean = cleanOption(field, value);
    } catch (caught) {
      return { problem: messageOf(caught) };
    }
    const saved = await commit((current) => ({
      ...current,
      fieldOptions: addOption(current.fieldOptions, field, clean),
    }));
    return saved ? { value: clean } : { problem: 'The option was not saved. Try again.' };
  }
  // Removes an option from its list; trades that use it keep their value.
  async function removeFieldOption(field: OptionField, value: string) {
    return commit((current) => ({
      ...current,
      fieldOptions: removeOption(current.fieldOptions, field, value),
    }));
  }
  // Saves a completed monthly review; reviews are only added, never replaced.
  async function saveMonthlyReview(review: MonthlyReview) {
    return commit((current) => ({
      ...current,
      monthlyReviews: [...current.monthlyReviews, review],
    }));
  }
  // Replaces the trader's audit questions (edited in Settings). Saved
  // reviews keep their answers as they were.
  async function saveAuditQuestions(questions: AuditQuestion[]) {
    return commit((current) => ({ ...current, auditQuestions: questions }));
  }
  // A pair's bias for one day (null clears it); the last choice of the day counts.
  async function chooseDailyBias(date: string, pair: string, bias: DailyBias | null) {
    const now = new Date().toISOString();
    return commit((current) => ({
      ...current,
      dailyPlans: setDailyBias(current.dailyPlans, date, pair, bias, now),
    }));
  }
  // A pair's month or week direction for the period `date` falls in.
  async function chooseHtfBias(
    timeframe: HtfTimeframe,
    date: string,
    pair: string,
    direction: HtfDirection | null,
  ) {
    const now = new Date().toISOString();
    return commit((current) => ({
      ...current,
      htfBiases: setHtfBias(current.htfBiases, timeframe, date, pair, direction, now),
    }));
  }
  // Makes a backup file and hands it to the share sheet (decision 28). The
  // date is saved once the sheet closes. Returns a message when it fails.
  // Screenshots whose image file cannot be found are left out of the file,
  // and the trader is told how many.
  async function backUpNow(): Promise<{ problem: string } | { missing: number }> {
    const now = new Date();
    let missing = 0;
    try {
      const images = await readScreenshotsOf(savedData.current);
      const complete = withAvailableScreenshots(savedData.current, images);
      missing = complete.missing;
      await shareBackupFile(
        backupFileName(localToday(now)),
        makeBackup(complete.data, now.toISOString(), images),
      );
    } catch (caught) {
      return { problem: `The backup was not made. ${messageOf(caught)}` };
    }
    const saved = await commit((current) => ({ ...current, lastBackupAt: now.toISOString() }));
    return saved
      ? { missing }
      : { problem: 'The backup file was made, but its date was not saved.' };
  }
  // Lets the trader pick a backup file and reads it, without changing anything.
  async function chooseBackup(): Promise<ReadBackup | null> {
    try {
      const text = await pickBackupFile();
      return text === null ? null : readBackup(text);
    } catch (caught) {
      return { problem: `The file could not be read. ${messageOf(caught)}` };
    }
  }
  // Replaces everything with a checked backup. The data from before is kept
  // for an undo. Also works when saved data could not be loaded.
  async function restoreBackup(restored: AppData, images: ScreenshotFiles): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      // Images first: the restored trades point to them. New ids never
      // overwrite another trade's image, and unused ones are cleaned up later.
      for (const [id, base64] of Object.entries(images)) await writeScreenshot(id, base64);
      await restoreAppData(AsyncStorage, restored);
      savedData.current = restored;
      setData(restored);
      setRevision((v) => v + 1);
      setError(null);
      setBlocked(false);
      setCanUndo(await canUndoRestore(AsyncStorage));
      return true;
    } catch (caught) {
      setError(`The backup was not restored. ${messageOf(caught)}`);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  // Puts back the data from before the last restore, exactly as it was.
  async function undoLastRestore(): Promise<boolean> {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const outcome = await undoRestore(AsyncStorage);
      if (!outcome) return false;
      savedData.current = outcome.data;
      setData(outcome.data);
      setRevision((v) => v + 1);
      setError(outcome.problem);
      setBlocked(outcome.problem !== null);
      setCanUndo(false);
      return true;
    } catch (caught) {
      setError(`The restore was not undone. ${messageOf(caught)}`);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  // Saves the first-start steps (decision 31), or the steps gone through again.
  async function completeSetup(choices: SetupChoices) {
    return commit((current) => applySetup(current, choices));
  }
  async function hideGettingStarted() {
    return commit((current) => ({
      ...current,
      setup: { ...current.setup, gettingStartedHidden: true },
    }));
  }
  // Replaces the Playbook (edited on the Playbook tab). Trades keep their tags.
  async function savePlaybook(playbook: Playbook) {
    return commit((current) => ({ ...current, playbook }));
  }
  // Replaces the list of checklist items (edited in Settings). Old days keep
  // their ticks, so the history stays as it was.
  async function saveChecklistItems(items: ChecklistItem[]) {
    return commit((current) => ({ ...current, checklistItems: items }));
  }
  // Accounts (decision 33). Each returns a message when refused or not saved.
  async function changeAccounts(
    update: (accounts: TradingAccount[], current: AppData) => TradingAccount[],
  ): Promise<string | null> {
    try {
      update(data.accounts, data); // checks the change before saving
    } catch (caught) {
      return messageOf(caught);
    }
    const saved = await commit((current) => ({
      ...current,
      accounts: update(current.accounts, current),
    }));
    return saved ? null : 'The account was not saved. Try again.';
  }
  const createAccount = (name: string, currency: Currency) =>
    changeAccounts((accounts) =>
      addAccount(accounts, name, currency, newAccountId(Date.now(), Math.random())),
    );
  const changeAccountName = (id: string, name: string) =>
    changeAccounts((accounts) => renameAccount(accounts, id, name));
  const changeAccountCurrency = (id: string, currency: Currency) =>
    changeAccounts((accounts) => setAccountCurrency(accounts, id, currency));
  const deleteAccount = (id: string) =>
    changeAccounts((accounts, current) => removeAccount(accounts, id, accountUse(current, id)));
  return {
    journal: data.journal,
    trades: data.journal,
    lastImport: data.lastImport,
    importedCount: data.journal.filter((entry) => entry.notionTradeId !== null).length,
    pendingDuplicates: data.pendingDuplicates,
    resolveDuplicate,
    reviews: data.reviews,
    rules: data.rules,
    adherence: data.adherence,
    checklistItems: data.checklistItems,
    checklistDays: data.checklistDays,
    dailyPlans: data.dailyPlans,
    htfBiases: data.htfBiases,
    watchedPairs: data.watchedPairs,
    playbook: data.playbook,
    setup: data.setup,
    accounts: data.accounts,
    createAccount,
    changeAccountName,
    changeAccountCurrency,
    deleteAccount,
    appData: data,
    completeSetup,
    hideGettingStarted,
    lastBackupAt: data.lastBackupAt,
    backUpNow,
    chooseBackup,
    restoreBackup,
    undoLastRestore,
    canUndoRestore: canUndo,
    savePlaybook,
    addPair,
    removePair,
    fieldOptions: data.fieldOptions,
    auditQuestions: data.auditQuestions,
    monthlyReviews: data.monthlyReviews,
    saveMonthlyReview,
    saveAuditQuestions,
    addFieldOption,
    removeFieldOption,
    chooseDailyBias,
    chooseHtfBias,
    toggleChecklist,
    saveChecklistItems,
    saveReview,
    ready,
    error,
    blocked,
    busy,
    revision,
    chooseFile,
    contextNotice,
    removeImport,
    saveEntry,
    reload,
  };
}
const TradesContext = createContext<ReturnType<typeof useTradeState> | null>(null);
export function TradesProvider({ children }: { children: ReactNode }) {
  const value = useTradeState();
  if (!value.ready) return null;
  return <TradesContext.Provider value={value}>{children}</TradesContext.Provider>;
}
export function useTrades() {
  const value = useContext(TradesContext);
  if (!value) throw new Error('useTrades must be used inside TradesProvider.');
  return value;
}
// The base64 of every screenshot the journal uses; missing files are skipped.
async function readScreenshotsOf(data: AppData): Promise<ScreenshotFiles> {
  const images: ScreenshotFiles = {};
  for (const id of screenshotsUsedBy(data)) {
    const base64 = await readScreenshot(id);
    if (base64) images[id] = base64;
  }
  return images;
}

// Removes image files no trade uses: not the current journal, and not the
// copy kept for undoing a restore. Runs after loading; failures are harmless.
async function cleanUpScreenshots(data: AppData): Promise<void> {
  try {
    const undoCopy = await readUndoCopy(AsyncStorage);
    // Undo data this version cannot read may still point to images: keep all.
    if (undoCopy.kind === 'unreadable') return;
    const undoData = undoCopy.kind === 'data' ? [undoCopy.data] : [];
    const used = new Set([data, ...undoData].flatMap(screenshotsUsedBy));
    for (const id of unusedScreenshots(await listScreenshots(), used)) {
      await removeScreenshot(id);
    }
  } catch {
    // Clean-up is only tidying; the next start tries again.
  }
}

function messageOf(caught: unknown) {
  return caught instanceof Error ? caught.message : String(caught);
}
