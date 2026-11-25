import { parseCsv, toRecords } from './csv';

// One trade as the app understands it. `null` always means "unknown / not
// recorded", never "no": a comparison must be able to tell the two apart.
export type Trade = {
  id: string;
  date: string; // YYYY-MM-DD, the trader's own calendar date
  pair: string | null;
  resultR: number | null; // e.g. +3R -> 3, -1R -> -1
  plannedRR: number | null; // e.g. 1:3 -> 3
  smt: boolean | null;
  setups: string[];
  keyLevel: string | null;
  processWin: boolean | null;
  mistakeTypes: string[] | null; // null = not recorded, [] = no mistake
};

export type SkipReason = 'empty row' | 'not a Funded trade' | 'no valid date';

export type SkippedRow = {
  rowNumber: number; // line in the CSV file, header is line 1
  tradeId: string;
  reason: SkipReason;
};

export type Direction = 'long' | 'short';
// The trader's own session names (e.g. "London", "NY"); null = not recorded.
export type Session = string;

// An imported trade carries extra journal fields when the export has them:
// direction, session, emotions, the written reflection, and the Trade Log's
// HTF DOL, entry type, "Followed HTF bias?" and "Model?" (PRODUCT.md decision 20).
export type ImportedTrade = Trade & {
  direction: Direction | null;
  session: Session | null;
  emotions: string;
  reflection: string;
  htfDol: string[]; // draws on liquidity; [] = none recorded
  entryType: string | null;
  followedHtfBias: boolean | null;
  model: boolean | null;
};

// Empty Trade Log extras, for trades written before these fields existed.
export const NO_TRADE_LOG_EXTRAS = {
  htfDol: [] as string[],
  entryType: null,
  followedHtfBias: null,
  model: null,
} as const;

export type ImportResult = {
  trades: ImportedTrade[];
  skipped: SkippedRow[];
};

// Notion column names, all in one place. Renaming a column in Notion means
// changing it here only.
export const COLUMNS = {
  id: 'Trade ID',
  account: 'Account',
  date: 'Date',
  pair: 'Pair',
  result: 'Result',
  rr: 'RR',
  smt: 'SMT?',
  setup: 'Setup',
  keyLevel: 'Keylevel',
  processWin: 'Process Win',
  mistakeType: 'Mistake Type',
} as const;

// Read when present, but not required: older exports may lack them.
export const OPTIONAL_COLUMNS = {
  direction: 'Direction',
  session: 'Session',
  emotions: 'Emotions',
  reflection: 'Reflection',
  htfDol: 'HTF DOL',
  entryType: 'Entry Type',
  followedHtfBias: 'Followed HTF bias?',
  // A Notion checkbox: always Yes or No, so an unticked box reads as "No".
  model: 'Model?',
} as const;

// The SMT checkbox has only been filled in since this date (PRODUCT.md,
// decision 4). Before it, an unchecked box doesn't mean "no SMT".
export const SMT_RECORDED_FROM = '2026-09-28';

export function importTrades(csvText: string): ImportResult {
  // Every zip file starts with the letters "PK" (from PKZIP).
  if (csvText.startsWith('PK')) {
    throw new Error(
      'This is a zip file. Unzip the Notion export first and choose the "_all.csv" file inside.',
    );
  }
  const records = toRecords(parseCsv(csvText));
  checkColumns(records[0]);

  const trades: ImportedTrade[] = [];
  const skipped: SkippedRow[] = [];

  records.forEach((record, index) => {
    const rowNumber = index + 2; // +1 for the header, +1 to count from 1
    const tradeId = record[COLUMNS.id].trim();
    const skip = (reason: SkipReason) => skipped.push({ rowNumber, tradeId, reason });

    if (Object.values(record).every((value) => value.trim() === '')) {
      return skip('empty row');
    }
    // PRODUCT.md, decision 3: only Funded trades count.
    if (record[COLUMNS.account].trim() !== 'Funded') {
      return skip('not a Funded trade');
    }
    const date = parseNotionDate(record[COLUMNS.date]);
    if (date === null) {
      return skip('no valid date');
    }

    trades.push({
      id: tradeId,
      date,
      pair: emptyToNull(record[COLUMNS.pair]),
      resultR: parseResultR(record[COLUMNS.result]),
      plannedRR: parseRR(record[COLUMNS.rr]),
      smt: date >= SMT_RECORDED_FROM ? parseYesNo(record[COLUMNS.smt]) : null,
      setups: splitMultiSelect(record[COLUMNS.setup]),
      keyLevel: emptyToNull(record[COLUMNS.keyLevel]),
      processWin: parseYesNo(record[COLUMNS.processWin]),
      mistakeTypes: parseMistakeTypes(record[COLUMNS.mistakeType]),
      direction: parseDirection(record[OPTIONAL_COLUMNS.direction] ?? ''),
      session: emptyToNull(record[OPTIONAL_COLUMNS.session] ?? ''), // "-" = no session
      emotions: (record[OPTIONAL_COLUMNS.emotions] ?? '').trim(),
      reflection: (record[OPTIONAL_COLUMNS.reflection] ?? '').trim(),
      htfDol: splitMultiSelect(record[OPTIONAL_COLUMNS.htfDol] ?? '').filter((d) => d !== '-'),
      entryType: emptyToNull(record[OPTIONAL_COLUMNS.entryType] ?? ''),
      followedHtfBias: parseYesNo(record[OPTIONAL_COLUMNS.followedHtfBias] ?? ''),
      model: parseYesNo(record[OPTIONAL_COLUMNS.model] ?? ''),
    });
  });

  return { trades, skipped };
}

function parseDirection(value: string): Direction | null {
  const text = value.trim();
  if (text === 'Long') return 'long';
  if (text === 'Short') return 'short';
  return null;
}

function checkColumns(firstRecord: Record<string, string> | undefined) {
  if (!firstRecord) {
    return; // no data rows: nothing to check, nothing to import
  }
  const missing = Object.values(COLUMNS).filter((name) => !(name in firstRecord));
  if (missing.length > 0) {
    throw new Error(
      `Column(s) not found: ${missing.join(', ')}. Use the "_all.csv" file from the Notion export.`,
    );
  }
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// "April 7, 2026 7:45 (GMT+2)" or "April 7, 2026" -> "2026-04-07".
// The time and time zone are dropped: the review works per calendar day.
// Impossible dates such as "February 31, 2026" are rejected.
export function parseNotionDate(value: string): string | null {
  const match = value.trim().match(/^([A-Za-z]+) (\d{1,2}), (\d{4})/);
  if (!match) {
    return null;
  }
  const [, monthName, day, year] = match;
  const month = MONTHS.indexOf(monthName) + 1;
  if (month === 0 || Number(day) < 1 || Number(day) > daysInMonth(Number(year), month)) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

// Day 0 of the next month is the last day of this month, so this handles
// leap years too (February 2028 has 29 days).
function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// "+3R" -> 3, "-1R" -> -1, "0R" -> 0, "+1.25R" -> 1.25. Anything else,
// such as a dollar amount, is unknown.
export function parseResultR(value: string): number | null {
  const match = value.replace(/\s/g, '').match(/^([+-]?\d+(?:\.\d+)?)R$/i);
  return match ? Number(match[1]) : null;
}

// "1:3" -> 3, "1:3R" -> 3, "1:7.4" -> 7.4, "-" or "" -> unknown.
export function parseRR(value: string): number | null {
  const match = value.replace(/\s/g, '').match(/^1:(\d+(?:\.\d+)?)R?$/i);
  return match ? Number(match[1]) : null;
}

function parseYesNo(value: string): boolean | null {
  const text = value.trim();
  if (text === 'Yes') return true;
  if (text === 'No') return false;
  return null;
}

// Notion writes a multi-select as "15M OB, 4H CRT, SMT DXY".
function splitMultiSelect(value: string): string[] {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

// Empty means "not recorded" (null). Only the explicit option "None" means
// "no mistake" ([]). PRODUCT.md, decision 4.
function parseMistakeTypes(value: string): string[] | null {
  const types = splitMultiSelect(value);
  if (types.length === 0) {
    return null;
  }
  return types.filter((type) => type !== 'None');
}

// Notion uses "-" as a "nothing" option in some selects (e.g. Keylevel).
function emptyToNull(value: string): string | null {
  const text = value.trim();
  return text === '' || text === '-' ? null : text;
}
