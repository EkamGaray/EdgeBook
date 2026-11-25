import type { JournalEntry } from '../data/journal';
import { type Trade } from '../import/trades';
import { isWin, summarize, type GroupStats } from './compare';
import { mistakePatterns } from './performance';

type InsightTrade = Trade &
  Partial<
    Pick<
      JournalEntry,
      'session' | 'direction' | 'htfQuality' | 'followedHtfBias' | 'model' | 'entryType' | 'htfDol'
    >
  >;
export type FieldDefinition<T extends Trade = InsightTrade> = {
  label: string;
  groups: (trade: T) => readonly string[];
  initialGroups?: readonly string[];
  note?: string;
  // What to do when no trade has this field yet (shown instead of one big
  // "Unknown" group).
  missingHint?: string;
  // One of the extra (ICT) trade fields, shown only when Add trade asks them
  // (decision 31).
  extra?: true;
};
const UNKNOWN = 'Unknown';
export const SMT_UNKNOWN = 'SMT unknown';
const ASK_IN_JOURNAL = 'Fill it in when you add or edit a trade.';
// Only for the fields "Fill missing context from CSV" can fill (src/data/merge.ts).
const ASK_OR_RECOVER =
  'Fill it in when you add or edit a trade, or use "Fill missing context from CSV" in Settings if your Notion export has the column.';
const groupOf = (value: string | null | undefined): string[] => [value?.trim() || UNKNOWN];
// Yes / No questions: unknown stays its own group, never "No".
const yesNoGroup = (value: boolean | null | undefined): string[] => [
  value === true ? 'Yes' : value === false ? 'No' : UNKNOWN,
];

export const COMPARISON_FIELDS: readonly FieldDefinition[] = [
  {
    label: 'SMT',
    extra: true,
    initialGroups: ['SMT', 'No SMT', SMT_UNKNOWN],
    groups: (t) => [t.smt === null ? SMT_UNKNOWN : t.smt ? 'SMT' : 'No SMT'],
    missingHint: ASK_IN_JOURNAL,
    note: 'SMT logging started on 28 September 2026. Earlier imported trades start as unknown. Explicit journal answers are respected; missing answers never count as No.',
  },
  { label: 'Pair', groups: (t) => groupOf(t.pair), missingHint: ASK_IN_JOURNAL },
  { label: 'Session', groups: (t) => groupOf(t.session), missingHint: ASK_OR_RECOVER },
  {
    label: 'Direction',
    groups: (t) =>
      groupOf(t.direction === 'long' ? 'Long' : t.direction === 'short' ? 'Short' : null),
    missingHint: 'Choose Long or Short when you journal or edit a trade.',
  },
  {
    // The old free Setup list (decision 30): only older and imported trades have it.
    label: 'Setup (older trades)',
    groups: (t) => t.setups,
    note: 'Setup groups overlap: a trade with two setups counts in both. Do not add group counts or results together.',
    missingHint:
      'Only older and imported trades have this. For new trades, see your Playbook setup and its results per trigger on the Playbook tab.',
  },
  {
    label: 'Key level',
    extra: true,
    groups: (t) => groupOf(t.keyLevel),
    missingHint: ASK_IN_JOURNAL,
  },
  // Decision 23: the Trade Log fields, so process and results can be compared.
  {
    label: 'Followed HTF bias',
    extra: true,
    initialGroups: ['Yes', 'No'],
    groups: (t) => yesNoGroup(t.followedHtfBias),
    missingHint: ASK_OR_RECOVER,
  },
  {
    label: 'Model trade',
    extra: true,
    initialGroups: ['Yes', 'No'],
    groups: (t) => yesNoGroup(t.model),
    missingHint: ASK_OR_RECOVER,
  },
  {
    label: 'Entry type',
    extra: true,
    groups: (t) => groupOf(t.entryType),
    missingHint: ASK_OR_RECOVER,
  },
  {
    label: 'HTF DOL',
    extra: true,
    groups: (t) => t.htfDol ?? [],
    note: 'HTF DOL groups overlap: a trade with two draws on liquidity counts in both.',
    missingHint: ASK_OR_RECOVER,
  },
];

// The comparisons Insights offers: without the extra trade fields, only the
// general ones (pair, session, direction, older setups).
export function comparisonFields(extraFields: boolean): readonly FieldDefinition[] {
  return extraFields ? COMPARISON_FIELDS : COMPARISON_FIELDS.filter((f) => !f.extra);
}

// True when trades exist but none has this field recorded: every trade is in
// the unknown group. The screen then explains how to fill it in instead of
// showing one big "Unknown" group.
export function nothingRecorded(groups: GroupStats[]): boolean {
  const withTrades = groups.filter((g) => g.trades > 0);
  return (
    withTrades.length > 0 && withTrades.every((g) => g.label === UNKNOWN || g.label === SMT_UNKNOWN)
  );
}

// A definition supplies the labels; this algorithm also supports multi-select fields.
// Deduplication counts each trade once per group, without changing stored data.
export function groupTrades<T extends Trade>(trades: T[], field: FieldDefinition<T>): GroupStats[] {
  const groups = new Map<string, T[]>((field.initialGroups ?? []).map((label) => [label, []]));
  for (const trade of trades) {
    const labels = [
      ...new Set(
        field
          .groups(trade)
          .map((label) => label.trim())
          .filter(Boolean),
      ),
    ];
    for (const label of labels.length ? labels : [UNKNOWN]) {
      const entries = groups.get(label) ?? [];
      entries.push(trade);
      groups.set(label, entries);
    }
  }
  const stats = [...groups].map(([label, entries]) => summarize(label, entries));
  if (field.initialGroups) {
    const initial = new Set(field.initialGroups);
    return [
      ...stats.filter((g) => initial.has(g.label)),
      ...rankGroups(stats.filter((g) => !initial.has(g.label))),
    ];
  }
  return rankGroups(stats);
}

function rankGroups(groups: GroupStats[]): GroupStats[] {
  return groups.sort(
    (a, b) =>
      Number(a.label === UNKNOWN) - Number(b.label === UNKNOWN) ||
      b.trades - a.trades ||
      a.label.localeCompare(b.label),
  );
}

function hasResult(t: Trade): t is Trade & { resultR: number } {
  return t.resultR !== null;
}

export function recurringMistakes(trades: Trade[]) {
  const { recorded, counts } = mistakePatterns(trades);
  return {
    recorded,
    notRecorded: trades.length - recorded,
    noMistake: trades.filter((t) => t.mistakeTypes?.length === 0).length,
    groups: counts.map(({ type, count }) => {
      const tagged = trades.filter((t) => t.mistakeTypes?.includes(type));
      const known = tagged.filter(hasResult);
      return {
        type,
        count,
        share: count / recorded,
        withResult: known.length,
        netR: known.length ? known.reduce((sum, t) => sum + t.resultR, 0) : null,
      };
    }),
  };
}

// The four boxes use strictly positive/negative results and assessed process only.
// The separate margins can overlap: an unassessed trade can also have no result.
export function processOutcome(trades: Trade[]) {
  const assessed = trades.filter(hasResult).filter((t) => t.processWin !== null && t.resultR !== 0);
  const boxes = [true, false].flatMap((good) =>
    [true, false].map((win) => ({
      label: `${good ? 'Good' : 'Poor'} process + ${win ? 'win' : 'loss'}`,
      count: assessed.filter((t) => t.processWin === good && isWin(t.resultR) === win).length,
    })),
  );
  return {
    boxes,
    notAssessed: trades.filter((t) => t.processWin === null).length,
    breakeven: trades.filter((t) => t.resultR === 0).length,
    unknownResult: trades.filter((t) => t.resultR === null).length,
  };
}
