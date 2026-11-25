import type { Direction, ImportedTrade, Session, Trade } from '../import/trades';
import { MAX_SCREENSHOTS, isScreenshotId } from './screenshots';

// Manual assessments (PRODUCT.md decision 11). Never derived from the result:
// a losing trade can rest on a well-justified HTF decision, and feeling an
// emotion is not the same as acting on it. null = not assessed.
export type HtfQuality = 'well-justified' | 'questionable';
export type EmotionInfluence = 'yes' | 'no' | 'unsure';

export const HTF_QUALITY_LABELS: Record<HtfQuality, string> = {
  'well-justified': 'Well-justified',
  questionable: 'Questionable',
};
export const EMOTION_INFLUENCE_LABELS: Record<EmotionInfluence, string> = {
  yes: 'Yes',
  no: 'No',
  unsure: 'Unsure',
};

// Everything in the journal: trades written in the app and trades imported
// from Notion (PRODUCT.md decision 16). `notionTradeId` is set for imported
// trades and is how a later import recognises them; null means written in
// the app.
export type JournalEntry = Trade & {
  source: 'journal';
  direction: Direction | null;
  session: Session | null;
  emotions: string; // what was felt, in the trader's words; '' = not recorded
  reflection: string;
  htfQuality: HtfQuality | null;
  htfNote: string; // why the HTF decision was (not) well-justified
  emotionInfluence: EmotionInfluence | null;
  emotionNote: string;
  htfDol: string[]; // draws on liquidity; [] = none recorded
  entryType: string | null;
  followedHtfBias: boolean | null;
  model: boolean | null; // "a model trade"; from Notion's checkbox
  // The Playbook setup used (decision 25), with the triggers and confirmations
  // that were there, as labels; null / [] = not tagged.
  playbookSetupId: string | null;
  triggers: string[];
  confirmations: string[];
  // Ids of the trade's screenshots (decision 29), in the order added; the
  // images are files, see screenshotStore.ts.
  screenshots: string[];
  // The trading account (decision 33) and, optionally, the result in its
  // currency; the result itself is always resultR. null = amount not recorded.
  accountId: string;
  amount: number | null;
  notionTradeId: string | null;
};

// Imported and older entries have no screenshots.
export const NO_SCREENSHOTS = { screenshots: [] as string[] } as const;

// Defaults for imported and older entries: not tagged with a Playbook setup.
export const NO_PLAYBOOK_TAGS = {
  playbookSetupId: null,
  triggers: [] as string[],
  confirmations: [] as string[],
} as const;

// Defaults for the manual assessments, for imported and older entries.
export const NOT_ASSESSED = {
  htfQuality: null,
  htfNote: '',
  emotionInfluence: null,
  emotionNote: '',
} as const;

// Turns an imported Notion trade into a journal entry. The entry id is
// derived from the Notion Trade ID, so it stays the same across imports.
// Imported trades go to the account the import was made for, with no amount.
export function entryFromImported(
  trade: ImportedTrade,
  notionTradeId: string,
  accountId: string,
): JournalEntry {
  return {
    ...trade,
    ...NOT_ASSESSED,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    accountId,
    amount: null,
    id: `notion-${notionTradeId}`,
    source: 'journal',
    notionTradeId,
  };
}
// What the trade form holds while editing: text fields stay text until saved.
export type TradeDraft = {
  pair: string;
  date: string;
  result: string;
  direction: Direction | null;
  session: Session | null;
  processWin: boolean | null;
  htfQuality: HtfQuality | null;
  htfNote: string;
  setups: string[];
  keyLevel: string;
  htfDol: string[];
  entryType: string; // '' = not recorded
  followedHtfBias: boolean | null;
  model: boolean | null;
  smt: boolean | null;
  mistakes: string[] | null; // null = not recorded, [] = no mistake ("None")
  emotions: string;
  emotionInfluence: EmotionInfluence | null;
  emotionNote: string;
  reflection: string;
  playbookSetupId: string | null;
  triggers: string[];
  confirmations: string[];
  screenshots: string[];
  accountId: string;
  amount: string; // in the account's currency; '' = not recorded
};

// Choosing another Playbook setup (or none) clears the triggers and
// confirmations, which belonged to the setup chosen before. Choosing the same
// setup keeps them, also labels no longer on that setup.
export function chooseSetup(draft: TradeDraft, setupId: string | null): TradeDraft {
  if (setupId === draft.playbookSetupId) return draft;
  return { ...draft, playbookSetupId: setupId, triggers: [], confirmations: [] };
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function entryFromDraft(
  draft: TradeDraft,
  id: string,
  previous?: JournalEntry,
): JournalEntry {
  if (!draft.pair.trim()) throw new Error('Enter a pair or instrument.');
  if (!validDate(draft.date)) throw new Error('Enter a real date in YYYY-MM-DD format.');
  const resultText = draft.result.trim();
  if (resultText && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(resultText)) {
    throw new Error('Enter a number for R, or leave it blank for unknown.');
  }
  const resultR = resultText ? Number(resultText) : null;
  if (resultR !== null && !Number.isFinite(resultR))
    throw new Error('Result must be a finite number.');
  if (!draft.accountId) throw new Error('Choose an account.');
  const amount = readAmount(draft.amount);
  return {
    id,
    source: 'journal',
    date: draft.date,
    pair: draft.pair.trim().toUpperCase(),
    resultR,
    plannedRR: previous?.plannedRR ?? null,
    smt: draft.smt,
    keyLevel: draft.keyLevel.trim() || null,
    setups: cleanList(draft.setups),
    mistakeTypes: draft.mistakes === null ? null : cleanList(draft.mistakes),
    htfDol: cleanList(draft.htfDol),
    entryType: draft.entryType.trim() || null,
    followedHtfBias: draft.followedHtfBias,
    model: draft.model,
    processWin: draft.processWin,
    direction: draft.direction,
    session: draft.session,
    emotions: draft.emotions.trim(),
    reflection: draft.reflection.trim(),
    htfQuality: draft.htfQuality,
    // An explanation only makes sense next to an assessment.
    htfNote: draft.htfQuality === null ? '' : draft.htfNote.trim(),
    emotionInfluence: draft.emotionInfluence,
    emotionNote: draft.emotionInfluence === null ? '' : draft.emotionNote.trim(),
    // Triggers and confirmations belong to a setup; without one they are dropped.
    playbookSetupId: draft.playbookSetupId,
    triggers: draft.playbookSetupId === null ? [] : cleanList(draft.triggers),
    confirmations: draft.playbookSetupId === null ? [] : cleanList(draft.confirmations),
    screenshots: cleanScreenshots(draft.screenshots),
    accountId: draft.accountId,
    amount,
    notionTradeId: previous?.notionTradeId ?? null,
  };
}

// The optional amount: blank = not recorded; a comma counts as a decimal
// point ("12,50"), since many traders write it that way.
function readAmount(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean)) {
    throw new Error('Enter the amount as a number, or leave it blank.');
  }
  const amount = Number(clean);
  if (!Number.isFinite(amount)) throw new Error('The amount must be a finite number.');
  return amount;
}

function cleanScreenshots(ids: string[]): string[] {
  const unique = [...new Set(ids)];
  if (!unique.every(isScreenshotId)) throw new Error('A screenshot could not be saved.');
  if (unique.length > MAX_SCREENSHOTS) {
    throw new Error(`A trade can have at most ${MAX_SCREENSHOTS} screenshots.`);
  }
  return unique;
}

// Trimmed, without empty or repeated values, in the order chosen.
function cleanList(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}

// The form's starting values: an existing entry, or an empty new trade.
// A new trade starts in `accountId` (see defaultAccountId in accounts.ts).
export function draftFromEntry(
  entry: JournalEntry | undefined,
  today: string,
  accountId: string,
): TradeDraft {
  return {
    pair: entry?.pair ?? '',
    date: entry?.date ?? today,
    result: entry?.resultR?.toString() ?? '',
    direction: entry?.direction ?? null,
    session: entry?.session ?? null,
    processWin: entry?.processWin ?? null,
    htfQuality: entry?.htfQuality ?? null,
    htfNote: entry?.htfNote ?? '',
    setups: entry?.setups ?? [],
    keyLevel: entry?.keyLevel ?? '',
    htfDol: entry?.htfDol ?? [],
    entryType: entry?.entryType ?? '',
    followedHtfBias: entry?.followedHtfBias ?? null,
    model: entry?.model ?? null,
    smt: entry?.smt ?? null,
    mistakes: entry?.mistakeTypes ?? null,
    emotions: entry?.emotions ?? '',
    emotionInfluence: entry?.emotionInfluence ?? null,
    emotionNote: entry?.emotionNote ?? '',
    reflection: entry?.reflection ?? '',
    playbookSetupId: entry?.playbookSetupId ?? null,
    triggers: entry?.triggers ?? [],
    confirmations: entry?.confirmations ?? [],
    screenshots: entry?.screenshots ?? [],
    accountId: entry?.accountId ?? accountId,
    amount: entry?.amount?.toString() ?? '',
  };
}
