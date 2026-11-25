import {
  EARLIER_FUNDED_ACCOUNT,
  NEW_DEVICE_ACCOUNT,
  accountUse,
  addAccount,
  defaultAccountId,
  formatAmount,
  inAccount,
  isAccountList,
  newAccountId,
  removeAccount,
  renameAccount,
  setAccountCurrency,
  whyNotRemovable,
  type TradingAccount,
} from './accounts';

const funded = EARLIER_FUNDED_ACCOUNT;
const live: TradingAccount = { id: 'live', name: 'Personal', currency: 'EUR' };

describe('adding and renaming accounts', () => {
  it('adds an account with a tidy name and its currency', () => {
    expect(addAccount([funded], '  FTMO   100k ', 'USD', 'a1')).toEqual([
      funded,
      { id: 'a1', name: 'FTMO 100k', currency: 'USD' },
    ]);
  });

  it('refuses an empty, too long or already used name (case-insensitive)', () => {
    expect(() => addAccount([funded], '  ', 'USD', 'a1')).toThrow(/name/);
    expect(() => addAccount([funded], 'x'.repeat(41), 'USD', 'a1')).toThrow(/characters/);
    expect(() => addAccount([funded], 'funded', 'USD', 'a1')).toThrow(/already/);
    expect(() => addAccount([funded], 'New', 'USD', 'funded')).toThrow(/exists/);
  });

  it('renames an account, also to a different spelling of its own name', () => {
    expect(renameAccount([funded, live], 'funded', 'FTMO 100k')[0].name).toBe('FTMO 100k');
    expect(renameAccount([funded], 'funded', 'FUNDED')[0].name).toBe('FUNDED');
    expect(() => renameAccount([funded, live], 'funded', 'personal')).toThrow(/already/);
  });

  it('changes only the chosen account’s currency', () => {
    expect(setAccountCurrency([funded, live], 'funded', 'GBP')).toEqual([
      { ...funded, currency: 'GBP' },
      live,
    ]);
  });

  it('makes ids from the time and a random number', () => {
    expect(newAccountId(0, 0)).toBe('account-0-000000');
    expect(newAccountId(1_700_000_000_000, 0.5)).not.toBe(newAccountId(1_700_000_000_000, 0.6));
  });
});

describe('removing accounts', () => {
  const unused = { trades: 0, waiting: 0 };

  it('removes an empty account', () => {
    expect(removeAccount([funded, live], 'live', unused)).toEqual([funded]);
  });

  it('keeps the last account and an account with trades, saying why', () => {
    expect(whyNotRemovable([funded], 'funded', unused)).toMatch(/at least one/);
    expect(whyNotRemovable([funded, live], 'live', { trades: 3, waiting: 0 })).toMatch(
      /3 trades are in this account/,
    );
    expect(whyNotRemovable([funded, live], 'live', { trades: 1, waiting: 0 })).toMatch(
      /1 trade is/,
    );
    expect(() => removeAccount([funded, live], 'live', { trades: 2, waiting: 0 })).toThrow(
      /rename/,
    );
  });

  it('keeps an account that only waiting imported trades use', () => {
    expect(whyNotRemovable([funded, live], 'funded', { trades: 0, waiting: 1 })).toMatch(
      /Answer them first/,
    );
  });
});

describe('what uses an account', () => {
  const trade = (id: string, accountId: string) => ({ id, accountId });

  it('counts trades in the journal', () => {
    const records = { journal: [trade('a', 'funded'), trade('b', 'live')], pendingDuplicates: [] };
    expect(accountUse(records, 'funded')).toEqual({ trades: 1, waiting: 0 });
  });

  it('counts a waiting imported trade as the only use', () => {
    const records = {
      journal: [trade('a', 'live')],
      pendingDuplicates: [{ imported: trade('notion-1', 'funded'), existing: trade('a', 'live') }],
    };
    expect(accountUse(records, 'funded')).toEqual({ trades: 0, waiting: 1 });
    expect(accountUse(records, 'live')).toEqual({ trades: 1, waiting: 0 }); // not counted twice
  });

  it('counts the kept copy of a trade that has since moved to another account', () => {
    const records = {
      journal: [trade('a', 'live')], // moved from Funded to Personal after the import
      pendingDuplicates: [{ imported: trade('notion-1', 'live'), existing: trade('a', 'funded') }],
    };
    expect(accountUse(records, 'funded')).toEqual({ trades: 0, waiting: 1 });
  });
});

describe('choosing and filtering', () => {
  const journal = [
    { accountId: 'funded', date: '2026-11-01' },
    { accountId: 'live', date: '2026-11-03' },
    { accountId: 'funded', date: '2026-11-02' },
  ];

  it('starts a new trade in the account of the latest trade, else the first', () => {
    expect(defaultAccountId([funded, live], journal)).toBe('live');
    expect(defaultAccountId([funded, live], [])).toBe('funded');
    expect(defaultAccountId([funded], [{ accountId: 'gone', date: '2026-11-09' }])).toBe('funded');
  });

  it('on the same day, starts in the account of the trade added last', () => {
    const sameDay = [
      { accountId: 'live', date: '2026-11-19' },
      { accountId: 'funded', date: '2026-11-19' },
    ];
    expect(defaultAccountId([funded, live], sameDay)).toBe('funded');
    expect(defaultAccountId([funded, live], [...sameDay].reverse())).toBe('live');
    // an older trade added later does not win over a newer date
    expect(
      defaultAccountId([funded, live], [...sameDay, { accountId: 'live', date: '2026-11-01' }]),
    ).toBe('funded');
  });

  it('filters by account, or keeps all for null', () => {
    expect(inAccount(journal, 'funded')).toHaveLength(2);
    expect(inAccount(journal, null)).toHaveLength(3);
  });
});

it('formats an amount with its sign and currency', () => {
  expect(formatAmount(120, 'USD')).toBe('+$120');
  expect(formatAmount(-45.5, 'EUR')).toBe('−€45.50');
  expect(formatAmount(0, 'GBP')).toBe('£0');
});

describe('saved accounts', () => {
  it('accepts at least one account with unique ids and names', () => {
    expect(isAccountList([NEW_DEVICE_ACCOUNT])).toBe(true);
    expect(isAccountList([funded, live])).toBe(true);
  });

  it('refuses an empty list, duplicates, blank names and unknown currencies', () => {
    expect(isAccountList([])).toBe(false);
    expect(isAccountList([funded, { ...live, id: 'funded' }])).toBe(false);
    expect(isAccountList([funded, { ...live, name: 'FUNDED' }])).toBe(false);
    expect(isAccountList([{ ...funded, name: ' ' }])).toBe(false);
    expect(isAccountList([{ ...funded, currency: 'BTC' }])).toBe(false);
    expect(isAccountList('Funded')).toBe(false);
  });
});
