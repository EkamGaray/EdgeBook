// The trader's accounts in Settings (PRODUCT.md decision 33): add, rename,
// choose the currency of the optional amount, and remove an empty account.
// The rules are in src/data/accounts.ts.
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  CURRENCIES,
  MAX_ACCOUNT_NAME,
  accountUse,
  inAccount,
  whyNotRemovable,
  type Currency,
  type TradingAccount,
} from '../data/accounts';
import { useTrades } from '../data/TradesContext';
import { colors, radius, spacing, text } from '../theme';
import { SegmentedControl } from './SegmentedControl';
import { Button, Card } from './ui';

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c, label: c }));

export function AccountsCard() {
  const { accounts, journal, pendingDuplicates, busy, blocked, createAccount } = useTrades();
  const records = { journal, pendingDuplicates };
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [problem, setProblem] = useState<string | null>(null);

  async function add() {
    const refused = await createAccount(name, currency);
    setProblem(refused);
    if (!refused) setName('');
  }

  return (
    <Card style={styles.card}>
      <Text style={text.body}>
        Every trade belongs to an account. Results are always in R; the amount in money is optional.
      </Text>
      {accounts.map((account) => (
        <AccountRow
          key={account.id}
          account={account}
          trades={inAccount(journal, account.id).length}
          waiting={accountUse(records, account.id).waiting}
          canRemove={whyNotRemovable(accounts, account.id, accountUse(records, account.id))}
          disabled={busy || blocked}
        />
      ))}
      <View style={styles.divider} />
      <Text style={text.label}>NEW ACCOUNT</Text>
      {/* Wrapped in a View so the card's background never paints over it on the web. */}
      <View>
        <TextInput
          accessibilityLabel="Name of the new account"
          value={name}
          onChangeText={(v) => {
            setName(v);
            setProblem(null);
          }}
          onSubmitEditing={() => void add()}
          placeholder="e.g. FTMO 100k or Personal"
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_ACCOUNT_NAME}
          style={styles.input}
        />
      </View>
      <SegmentedControl options={CURRENCY_OPTIONS} value={currency} onChange={setCurrency} />
      <Button
        title="Add account"
        variant="secondary"
        disabled={busy || blocked}
        onPress={() => void add()}
      />
      {problem && (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
    </Card>
  );
}

function AccountRow({
  account,
  trades,
  waiting,
  canRemove,
  disabled,
}: {
  account: TradingAccount;
  trades: number;
  waiting: number; // imported trades waiting for "keep both" / "skip" that use it
  canRemove: string | null; // why it cannot be removed, or null
  disabled: boolean;
}) {
  const { changeAccountName, changeAccountCurrency, deleteAccount } = useTrades();
  const [name, setName] = useState(account.name);
  const [problem, setProblem] = useState<string | null>(null);
  // Saves when the field loses focus, so typing doesn't save every letter.
  async function rename() {
    if (name === account.name) return;
    const refused = await changeAccountName(account.id, name);
    setProblem(refused);
    if (refused) setName(account.name);
  }
  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel={`Account name: ${account.name}`}
        value={name}
        onChangeText={setName}
        onBlur={() => void rename()}
        onSubmitEditing={() => void rename()}
        maxLength={MAX_ACCOUNT_NAME}
        editable={!disabled}
        style={styles.input}
      />
      <SegmentedControl
        options={CURRENCY_OPTIONS}
        value={account.currency}
        onChange={(c) => void changeAccountCurrency(account.id, c).then(setProblem)}
      />
      <Text style={text.caption}>
        {trades} {trades === 1 ? 'trade' : 'trades'}
        {waiting > 0
          ? ` · used by ${waiting} imported ${waiting === 1 ? 'trade' : 'trades'} waiting for your choice below`
          : ''}
      </Text>
      {canRemove === null ? (
        <Button
          title={`Remove ${account.name}`}
          variant="secondary"
          disabled={disabled}
          onPress={() => void deleteAccount(account.id).then(setProblem)}
        />
      ) : null}
      {problem && (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { gap: spacing.sm, paddingTop: spacing.sm },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  input: {
    ...text.body,
    backgroundColor: colors.chip,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  problem: { ...text.caption, color: colors.negative },
});
