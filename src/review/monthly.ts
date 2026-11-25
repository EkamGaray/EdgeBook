// The monthly review (PRODUCT.md decision 22), from the trader's Notion
// Monthly Review: an automatic 80/20 analysis of one finished calendar month
// — what made the most R, what cost the most avoidable R — and one INCREASE
// and one REDUCE for the next month, plus an optional paragraph.
import type { JournalEntry } from '../data/journal';
import { addDays } from '../stats/dates';
import { tradeFit, type DailyPlan } from './daily';

export const TOP_CONTRIBUTORS = 3;
// How many finished months can still be reviewed; older ones are left alone.
export const REVIEWABLE_MONTHS = 3;

// One line of the 80/20: e.g. { dimension: 'Setup', value: '4H CRT', netR: 9.2, trades: 6 }.
export type Contributor = { dimension: string; value: string; netR: number; trades: number };

export type MonthlyReview = {
  id: string;
  month: string; // "YYYY-MM"
  completedAt: string; // ISO timestamp
  trades: number;
  withResult: number;
  netR: number | null;
  positive: Contributor[]; // snapshot at review time
  negative: Contributor[];
  increase: string; // '' = none chosen
  reduce: string;
  paragraph: string;
};

export type MonthlyDraft = { month: string; increase: string; reduce: string; paragraph: string };

// "2026-11-18" -> "2026-11".
export function monthOf(date: string): string {
  return date.slice(0, 7);
}

// The month before "YYYY-MM".
export function previousMonth(month: string): string {
  return monthOf(addDays(`${month}-01`, -1));
}

// The month after "YYYY-MM".
export function nextMonth(month: string): string {
  const [year, m] = month.split('-').map(Number);
  return m === 12 ? `${year + 1}-01` : `${year}-${String(m + 1).padStart(2, '0')}`;
}

// The last `count` finished months, newest first ("today" is never in them).
export function completedMonths(today: string, count: number = REVIEWABLE_MONTHS): string[] {
  const months: string[] = [];
  let month = previousMonth(monthOf(today));
  for (let i = 0; i < count; i++) {
    months.push(month);
    month = previousMonth(month);
  }
  return months;
}

export function entriesInMonth(entries: JournalEntry[], month: string): JournalEntry[] {
  return entries.filter((entry) => monthOf(entry.date) === month);
}

export function monthlyReviewFor(reviews: MonthlyReview[], month: string): MonthlyReview | null {
  return reviews.find((review) => review.month === month) ?? null;
}

// The groups the 80/20 looks at, each giving the values of one trade.
const DIMENSIONS: { dimension: string; values: (t: JournalEntry) => (string | null)[] }[] = [
  { dimension: 'Setup', values: (t) => t.setups },
  { dimension: 'Session', values: (t) => [t.session] },
  { dimension: 'Pair', values: (t) => [t.pair] },
  { dimension: 'Key level', values: (t) => [t.keyLevel] },
  { dimension: 'Entry type', values: (t) => [t.entryType] },
];

// Net R per group from trades with a known result; a trade with two setups
// counts for both (groups overlap, so they are ranked, never added up).
function groupNetR(
  trades: JournalEntry[],
  dimension: string,
  values: (t: JournalEntry) => (string | null)[],
): Contributor[] {
  const groups = new Map<string, { netR: number; trades: number }>();
  for (const trade of trades) {
    if (trade.resultR === null) continue;
    for (const value of new Set(values(trade))) {
      if (!value) continue;
      const group = groups.get(value) ?? { netR: 0, trades: 0 };
      group.netR += trade.resultR;
      group.trades += 1;
      groups.set(value, group);
    }
  }
  return [...groups].map(([value, g]) => ({
    dimension,
    value,
    netR: round(g.netR),
    trades: g.trades,
  }));
}

// Most positive R across every dimension, largest first.
export function topPositive(trades: JournalEntry[]): Contributor[] {
  return DIMENSIONS.flatMap((d) => groupNetR(trades, d.dimension, d.values))
    .filter((c) => c.netR > 0)
    .sort((a, b) => b.netR - a.netR || b.trades - a.trades || a.value.localeCompare(b.value))
    .slice(0, TOP_CONTRIBUTORS);
}

export const AGAINST_BIAS = 'Trades against your daily bias';

// Most avoidable negative R: tagged mistakes, and trades against the day's
// bias of their own pair. Only groups with a negative net R; most negative first.
export function topNegative(trades: JournalEntry[], plans: DailyPlan[]): Contributor[] {
  const mistakes = groupNetR(trades, 'Mistake', (t) => t.mistakeTypes ?? []);
  const against = trades.filter((t) => t.resultR !== null && tradeFit(plans, t) === 'against');
  const againstGroup: Contributor[] = against.length
    ? [
        {
          dimension: 'Bias',
          value: AGAINST_BIAS,
          netR: round(against.reduce((sum, t) => sum + (t.resultR ?? 0), 0)),
          trades: against.length,
        },
      ]
    : [];
  return [...mistakes, ...againstGroup]
    .filter((c) => c.netR < 0)
    .sort((a, b) => a.netR - b.netR || b.trades - a.trades || a.value.localeCompare(b.value))
    .slice(0, TOP_CONTRIBUTORS);
}

// The month in numbers: all trades, those with a known result, net R
// (null when no trade has a result). Shared by the screen and the snapshot.
export function monthSummary(trades: JournalEntry[]): {
  trades: number;
  withResult: number;
  netR: number | null;
} {
  const results = trades.flatMap((t) => (t.resultR === null ? [] : [t.resultR]));
  return {
    trades: trades.length,
    withResult: results.length,
    netR: results.length ? round(results.reduce((sum, r) => sum + r, 0)) : null,
  };
}

// Why a month can't be reviewed today, or null when it can.
export function monthProblem(
  month: string,
  today: string,
  reviews: MonthlyReview[],
): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 'This link does not point to a valid month.';
  if (month >= monthOf(today)) return 'This month has not finished yet. Review it from the 1st.';
  if (!completedMonths(today).includes(month)) {
    return `Only the last ${REVIEWABLE_MONTHS} finished months can be reviewed.`;
  }
  if (monthlyReviewFor(reviews, month)) return 'This month has already been reviewed.';
  return null;
}

export function buildMonthlyReview(
  draft: MonthlyDraft,
  context: {
    entries: JournalEntry[];
    plans: DailyPlan[];
    reviews: MonthlyReview[];
    id: string;
    now: string;
    today: string;
  },
): MonthlyReview {
  const problem = monthProblem(draft.month, context.today, context.reviews);
  if (problem) throw new Error(problem);
  const trades = entriesInMonth(context.entries, draft.month);
  return {
    id: context.id,
    month: draft.month,
    completedAt: context.now,
    ...monthSummary(trades),
    positive: topPositive(trades),
    negative: topNegative(trades, context.plans),
    increase: draft.increase.trim(),
    reduce: draft.reduce.trim(),
    paragraph: draft.paragraph.trim(),
  };
}

// "Setup · 4H CRT"; the bias line reads on its own.
export function contributorLabel(c: Contributor): string {
  return c.value === AGAINST_BIAS ? c.value : `${c.dimension} · ${c.value}`;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
