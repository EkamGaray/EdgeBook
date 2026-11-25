// Trading accounts (PRODUCT.md decision 33): the trader's own named accounts,
// such as a funded account and a live one. Every trade belongs to one; its
// result is always in R, with the amount in the account's currency as an
// optional extra. Plain functions; the screens are settings.tsx and
// trade-entry.tsx.

export const CURRENCIES = ['USD', 'EUR', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];

const CURRENCY_SYMBOLS: Record<Currency, string> = { USD: '$', EUR: '€', GBP: '£' };

export type TradingAccount = { id: string; name: string; currency: Currency };

// Data from before accounts existed: every trade was on the funded account
// (only Funded trades were imported, decision 3).
export const EARLIER_FUNDED_ACCOUNT: TradingAccount = {
  id: 'funded',
  name: 'Funded',
  currency: 'USD',
};

// A new device starts with one account the trader can rename.
export const NEW_DEVICE_ACCOUNT: TradingAccount = {
  id: 'main',
  name: 'My account',
  currency: 'USD',
};

export const MAX_ACCOUNT_NAME = 40;

// A trimmed, usable name that no other account has (case-insensitive).
export function cleanAccountName(
  accounts: readonly TradingAccount[],
  name: string,
  exceptId?: string,
): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('Enter a name for the account.');
  if (clean.length > MAX_ACCOUNT_NAME) {
    throw new Error(`Keep the name under ${MAX_ACCOUNT_NAME + 1} characters.`);
  }
  const taken = accounts.some(
    (a) => a.id !== exceptId && a.name.toLowerCase() === clean.toLowerCase(),
  );
  if (taken) throw new Error('You already have an account with this name.');
  return clean;
}

// A new, practically unique id from the time and a random number (like
// newScreenshotId); the name can change, the id never does.
export function newAccountId(now: number, random: number): string {
  const salt = Math.floor(random * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
  return `account-${now.toString(36)}-${salt}`;
}

export function addAccount(
  accounts: readonly TradingAccount[],
  name: string,
  currency: Currency,
  id: string,
): TradingAccount[] {
  if (accounts.some((a) => a.id === id)) throw new Error('This account already exists.');
  return [...accounts, { id, name: cleanAccountName(accounts, name), currency }];
}

export function renameAccount(
  accounts: readonly TradingAccount[],
  id: string,
  name: string,
): TradingAccount[] {
  const clean = cleanAccountName(accounts, name, id);
  return accounts.map((a) => (a.id === id ? { ...a, name: clean } : a));
}

export function setAccountCurrency(
  accounts: readonly TradingAccount[],
  id: string,
  currency: Currency,
): TradingAccount[] {
  return accounts.map((a) => (a.id === id ? { ...a, currency } : a));
}

type AccountRecord = { id: string; accountId: string };
// Where trades are kept: the journal, and imported trades waiting for the
// trader's "keep both" or "skip" (each with a copy of the trade it resembles).
export type AccountRecords = {
  journal: readonly AccountRecord[];
  pendingDuplicates: readonly { imported: AccountRecord; existing: AccountRecord }[];
};

// What uses an account: trades in the journal, and waiting duplicates whose
// imported trade or kept copy points to it (a copy can still name an account
// its trade has since been moved away from).
export type AccountUse = { trades: number; waiting: number };

export function accountUse(records: AccountRecords, accountId: string): AccountUse {
  const inJournal = new Set(
    records.journal.filter((e) => e.accountId === accountId).map((e) => e.id),
  );
  const waiting = records.pendingDuplicates.filter(
    (d) =>
      d.imported.accountId === accountId ||
      (d.existing.accountId === accountId && !inJournal.has(d.existing.id)),
  ).length;
  return { trades: inJournal.size, waiting };
}

// Why an account cannot be removed, or null when it can: the last account
// stays (every trade needs one) and an account anything still points to
// stays, so saved data never names an account that is gone. Renaming is
// always possible.
export function whyNotRemovable(
  accounts: readonly TradingAccount[],
  id: string,
  use: AccountUse,
): string | null {
  if (accounts.length <= 1) return 'You need at least one account.';
  if (use.trades > 0) {
    return `${use.trades} ${use.trades === 1 ? 'trade is' : 'trades are'} in this account, so it stays. You can rename it.`;
  }
  if (use.waiting > 0) {
    return 'Imported trades waiting for your choice below use this account. Answer them first, then you can remove it.';
  }
  return accounts.some((a) => a.id === id) ? null : 'This account no longer exists.';
}

export function removeAccount(
  accounts: readonly TradingAccount[],
  id: string,
  use: AccountUse,
): TradingAccount[] {
  const problem = whyNotRemovable(accounts, id, use);
  if (problem) throw new Error(problem);
  return accounts.filter((a) => a.id !== id);
}

// The account a new trade starts in: the one used for the latest trade
// (traders usually log several trades on the same account), else the first.
// Trades on the same day: the one added last wins (new trades are appended
// to the journal, so a later position means added later).
export function defaultAccountId(
  accounts: readonly TradingAccount[],
  journal: readonly { accountId: string; date: string }[],
): string {
  let latest: { accountId: string; date: string } | null = null;
  for (const entry of journal) {
    if (!accounts.some((a) => a.id === entry.accountId)) continue;
    if (latest === null || entry.date >= latest.date) latest = entry;
  }
  return latest?.accountId ?? accounts[0].id;
}

// The trades of one account, or all trades for null ("All accounts").
export function inAccount<E extends { accountId: string }>(
  entries: readonly E[],
  accountId: string | null,
): E[] {
  return accountId === null ? [...entries] : entries.filter((e) => e.accountId === accountId);
}

// "+$120", "−€45.50", "£0".
export function formatAmount(amount: number, currency: Currency): string {
  const sign = amount > 0 ? '+' : amount < 0 ? '−' : '';
  const digits = Math.abs(amount).toFixed(2).replace(/\.00$/, '');
  return `${sign}${CURRENCY_SYMBOLS[currency]}${digits}`;
}

export function currencySymbol(currency: Currency): string {
  return CURRENCY_SYMBOLS[currency];
}

// Saved accounts: at least one, unique ids and names, known currencies.
export function isAccountList(value: unknown): value is TradingAccount[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  const valid = value.every(
    (a) =>
      typeof a === 'object' &&
      a !== null &&
      typeof a.id === 'string' &&
      a.id !== '' &&
      typeof a.name === 'string' &&
      a.name.trim() !== '' &&
      CURRENCIES.includes(a.currency),
  );
  if (!valid) return false;
  const ids = new Set(value.map((a: TradingAccount) => a.id));
  const names = new Set(value.map((a: TradingAccount) => a.name.toLowerCase()));
  return ids.size === value.length && names.size === value.length;
}
