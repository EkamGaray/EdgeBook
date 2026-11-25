// Journal (DESIGN.md screen B, visual direction E): search, filter and every
// trade as a compact row with its result; tap a row for the details.
import { router } from 'expo-router';
import { ChevronDown, ChevronUp, Plus, Search } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AccountFilter, existingAccount } from '../../components/AccountFilter';
import { SavedDataNotice } from '../../components/SavedDataNotice';
import { SMALL_THUMB_SIZE, ScreenshotStrip, Thumb } from '../../components/Screenshots';
import { SegmentedControl } from '../../components/SegmentedControl';
import { Button, Card, Screen } from '../../components/ui';
import { ResultPill } from '../../components/visuals';
import { useTrades } from '../../data/TradesContext';
import { EMOTION_INFLUENCE_LABELS, type JournalEntry } from '../../data/journal';
import { formatAmount, inAccount, type TradingAccount } from '../../data/accounts';
import { ADHERENCE_LABELS, adherenceOf, ruleOnDate } from '../../review/adherence';
import { colors, fonts, formatDay, radius, spacing, text } from '../../theme';

// Trades without a result appear under "All" (no separate filter, 2026-11-12).
type Filter = 'all' | 'wins' | 'losses';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'wins', label: 'Wins' },
  { value: 'losses', label: 'Losses' },
];

function matchesFilter(trade: JournalEntry, filter: Filter): boolean {
  const r = trade.resultR;
  if (filter === 'wins') return r !== null && r > 0;
  if (filter === 'losses') return r !== null && r < 0;
  return true;
}

function matchesSearch(trade: JournalEntry, query: string): boolean {
  const haystack = `${trade.pair ?? ''} ${trade.date} ${trade.setups.join(' ')} ${trade.reflection}`;
  return haystack.toLowerCase().includes(query.toLowerCase());
}

export default function TradesScreen() {
  const { trades, blocked, busy, accounts } = useTrades();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const accountId = existingAccount(accounts, chosenAccount);
  const visible = inAccount(trades, accountId)
    .filter((t) => matchesSearch(t, query) && matchesFilter(t, filter))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Screen>
      <SavedDataNotice />
      <View style={styles.toolbar}>
        <View style={styles.search}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search journal"
            placeholder="Search pair, date, setup or note"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            style={styles.input}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add trade"
          disabled={blocked || busy}
          onPress={() => router.push('/trade-entry')}
          style={styles.add}
        >
          <Plus size={22} strokeWidth={2.2} color={colors.onAccent} />
        </Pressable>
      </View>
      <AccountFilter accounts={accounts} value={accountId} onChange={setChosenAccount} />
      <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} />
      <Text style={text.label}>
        {visible.length} OF {trades.length} TRADES
      </Text>
      {visible.length === 0 ? (
        <Card style={styles.card}>
          <Text style={text.editorial}>
            {trades.length ? 'No matching trades.' : 'A fresh page.'}
          </Text>
          <Text style={text.secondary}>
            {trades.length
              ? 'Try another filter or search.'
              : 'Add your first trade with the + button, or import a CSV in Settings.'}
          </Text>
        </Card>
      ) : (
        visible.map((trade, index) => (
          <Entry key={`${trade.id}-${index}`} entry={trade} accounts={accounts} />
        ))
      )}
    </Screen>
  );
}

function processLabel(processWin: boolean | null): string {
  if (processWin === null) return 'Plan ?';
  return processWin ? 'Plan ✓' : 'Plan ✗';
}

function Entry({ entry, accounts }: { entry: JournalEntry; accounts: readonly TradingAccount[] }) {
  const [open, setOpen] = useState(false);
  const account = accounts.find((a) => a.id === entry.accountId);
  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Details for ${entry.pair ?? 'unknown pair'} on ${entry.date}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={styles.entryHeader}
      >
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{(entry.pair ?? '?').slice(0, 2).toUpperCase()}</Text>
        </View>
        <View style={styles.grow}>
          <Text style={text.heading} numberOfLines={1}>
            {entry.pair ?? 'Unknown pair'}
          </Text>
          <Text style={text.caption}>
            {formatDay(entry.date)}
            {entry.session ? ` · ${entry.session}` : ''}
            {accounts.length > 1 && account ? ` · ${account.name}` : ''}
          </Text>
        </View>
        {entry.screenshots.length > 0 && (
          <Thumb id={entry.screenshots[0]} size={SMALL_THUMB_SIZE} />
        )}
        <ResultPill r={entry.resultR} />
        {open ? (
          <ChevronUp size={18} color={colors.textMuted} />
        ) : (
          <ChevronDown size={18} color={colors.textMuted} />
        )}
      </Pressable>
      <View style={styles.chips}>
        <Chip label={processLabel(entry.processWin)} />
        {entry.direction ? <Chip label={entry.direction === 'long' ? 'Long' : 'Short'} /> : null}
        {entry.setups.slice(0, 2).map((setup) => (
          <Chip key={setup} label={setup} />
        ))}
        <Chip label={entry.notionTradeId === null ? 'App' : 'Notion'} />
      </View>
      {open && <ScreenshotStrip ids={entry.screenshots} />}
      {open && <Details entry={entry} account={account} />}
    </Card>
  );
}

function yesNo(value: boolean | null): string {
  if (value === null) return 'Unknown';
  return value ? 'Yes' : 'No';
}

function Chip({ label }: { label: string }) {
  return <Text style={styles.chip}>{label}</Text>;
}

// Label/value pairs instead of sentences; unknown values say so explicitly.
function Details({ entry, account }: { entry: JournalEntry; account?: TradingAccount }) {
  const { rules, adherence } = useTrades();
  const rule = ruleOnDate(rules, entry.date);
  const ruleAnswer = rule ? adherenceOf(adherence, rule.id, entry.id) : null;
  const rows: [string, string][] = [
    ['Date', entry.date],
    ['Account', account?.name ?? 'Unknown'],
    [
      'Amount',
      entry.amount === null || !account
        ? 'Not recorded'
        : formatAmount(entry.amount, account.currency),
    ],
    ...(rule
      ? [
          [
            `Rule · ${rule.focus}`,
            ruleAnswer === null ? 'Not assessed' : ADHERENCE_LABELS[ruleAnswer],
          ] as [string, string],
        ]
      : []),
    ['Setup', entry.setups.join(', ') || 'Not recorded'],
    ['Key level', entry.keyLevel ?? 'Not recorded'],
    ['HTF DOL', entry.htfDol.join(', ') || 'Not recorded'],
    ['Entry type', entry.entryType ?? 'Not recorded'],
    ['Followed HTF bias', yesNo(entry.followedHtfBias)],
    ['Model', yesNo(entry.model)],
    ['SMT', yesNo(entry.smt)],
    [
      'Mistakes',
      entry.mistakeTypes === null ? 'Not recorded' : entry.mistakeTypes.join(', ') || 'None',
    ],
    ['Emotions', entry.emotions || 'Not recorded'],
    [
      'Emotion affected it',
      entry.emotionInfluence === null
        ? 'Not assessed'
        : EMOTION_INFLUENCE_LABELS[entry.emotionInfluence],
    ],
  ];
  return (
    <View style={styles.details}>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.detailRow}>
          <Text style={[text.caption, styles.detailLabel]}>{label}</Text>
          <Text style={[text.body, styles.grow]}>{value}</Text>
        </View>
      ))}
      {entry.emotionNote ? <Note label="How (emotion)" value={entry.emotionNote} /> : null}
      <Note label="Reflection" value={entry.reflection || 'No reflection recorded.'} />
      <Button
        variant="secondary"
        title="Edit trade"
        onPress={() => router.push({ pathname: '/trade-entry', params: { id: entry.id } })}
      />
    </View>
  );
}

function Note({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.note}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <Text style={text.body}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
  },
  input: { ...text.body, flex: 1, minHeight: 48 },
  add: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.extrabold, fontSize: 12, color: colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    ...text.caption,
    fontFamily: fonts.semibold,
    color: colors.textSecondary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.chip,
    overflow: 'hidden',
  },
  details: {
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  detailRow: { flexDirection: 'row', gap: spacing.md },
  detailLabel: { width: 120 },
  note: { gap: spacing.xs, marginTop: spacing.xs },
});
