// "All accounts" or one account, for the Journal and Insights (PRODUCT.md
// decision 33). Hidden with a single account, where it would filter nothing.
import type { TradingAccount } from '../data/accounts';
import { TagPicker } from './PlaybookParts';

const ALL = '__all__'; // never an account id (those are "funded", "main", "account-…")

export function AccountFilter({
  accounts,
  value,
  onChange,
}: {
  accounts: readonly TradingAccount[];
  value: string | null; // null = all accounts
  onChange: (accountId: string | null) => void;
}) {
  if (accounts.length < 2) return null;
  return (
    <TagPicker
      label="Account"
      options={[ALL, ...accounts.map((a) => a.id)]}
      selected={[value ?? ALL]}
      onChange={(values) => {
        if (values[0]) onChange(values[0] === ALL ? null : values[0]);
      }}
      display={(id) =>
        id === ALL ? 'All accounts' : (accounts.find((a) => a.id === id)?.name ?? id)
      }
    />
  );
}

// The filter's choice, dropped when that account no longer exists.
export function existingAccount(
  accounts: readonly TradingAccount[],
  accountId: string | null,
): string | null {
  return accounts.some((a) => a.id === accountId) ? accountId : null;
}
