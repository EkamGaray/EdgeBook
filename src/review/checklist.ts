// The Playbook steps on Home (PRODUCT.md decisions 18 and 19): the trader's
// own items, grouped by timeframe and ticked off without typing. Monthly
// steps reset on the 1st, weekly steps on Monday, daily and context steps
// every day. Every period's ticks are kept for later comparisons. Chart
// steps (monthly, weekly, daily) are ticked per pair; context steps (news,
// alerts) once a day for all pairs (decision 24).
import { monthStartOf, samePair } from './daily';
import { weekStartOf } from '../stats/dates';

export type PlaybookGroup = 'monthly' | 'weekly' | 'daily' | 'context';

export const PLAYBOOK_GROUPS: { group: PlaybookGroup; label: string; resets: string }[] = [
  { group: 'monthly', label: 'Monthly', resets: 'on the 1st' },
  { group: 'weekly', label: 'Weekly', resets: 'on Monday' },
  { group: 'daily', label: 'Daily', resets: 'every day' },
  { group: 'context', label: 'Context', resets: 'every day' },
];

export type ChecklistItem = { id: string; label: string; group: PlaybookGroup };

// Which items were ticked in one period, keyed by the period's first day
// ("YYYY-MM-DD": the 1st, a Monday, or the day itself) and the pair they were
// ticked for; null for the shared context steps.
export type ChecklistDay = { date: string; pair: string | null; checked: string[] };

// Chart steps belong to a pair; context steps are shared by all pairs.
export function isSharedGroup(group: PlaybookGroup): boolean {
  return group === 'context';
}

// The pair an item's tick is stored under when ticked on `pair`'s card.
export function tickPair(item: ChecklistItem, pair: string | null): string | null {
  return isSharedGroup(item.group) ? null : pair;
}

export const MAX_ITEM_LENGTH = 80;

// Starting steps, taken from the trader's Notion Playbook; all editable.
export const DEFAULT_CHECKLIST: ChecklistItem[] = [
  { id: 'pb-month-seasonal', label: 'Seasonal tendency', group: 'monthly' },
  { id: 'pb-month-quarter', label: 'Quarterly shift', group: 'monthly' },
  { id: 'pb-month-position', label: 'Premium / discount', group: 'monthly' },
  { id: 'pb-week-structure', label: 'Market structure', group: 'weekly' },
  { id: 'pb-week-liquidity', label: 'Major liquidity (highs / lows)', group: 'weekly' },
  { id: 'pb-week-range', label: 'Dealing range', group: 'weekly' },
  { id: 'pb-week-position', label: 'Premium / discount', group: 'weekly' },
  { id: 'pb-day-range', label: 'Current dealing range', group: 'daily' },
  { id: 'pb-day-levels', label: 'Key levels', group: 'daily' },
  { id: 'pb-day-dol', label: 'Draw on liquidity', group: 'daily' },
  { id: 'pb-day-position', label: 'Premium / discount', group: 'daily' },
  { id: 'pb-day-structure', label: 'Market structure', group: 'daily' },
  { id: 'pb-ctx-four-day', label: '4-day rule checked', group: 'context' },
  { id: 'pb-ctx-news', label: 'Weekly profile / news checked', group: 'context' },
  { id: 'pb-ctx-asia', label: 'Asia already expanded?', group: 'context' },
  { id: 'pb-ctx-alerts', label: 'Expansion area marked, alerts set', group: 'context' },
];

// The four starting items of saved data version 6, before the Playbook
// groups. Only data that still has exactly these (same IDs, same labels, same
// order) gets the Playbook steps instead; renamed items are the trader's own.
export const VERSION_6_DEFAULTS: { id: string; label: string }[] = [
  { id: 'default-weekly-dol', label: 'Weekly DOL marked' },
  { id: 'default-daily-bias', label: 'Daily bias written down' },
  { id: 'default-key-level', label: 'Key level for today' },
  { id: 'default-rule', label: 'Checked my rule' },
];

export function isUntouchedVersion6List(items: { id: string; label: string }[]): boolean {
  return (
    items.length === VERSION_6_DEFAULTS.length &&
    items.every(
      (item, i) =>
        item.id === VERSION_6_DEFAULTS[i].id && item.label === VERSION_6_DEFAULTS[i].label,
    )
  );
}

// The first day of the period a group's ticks belong to.
export function periodKey(group: PlaybookGroup, date: string): string {
  if (group === 'monthly') return monthStartOf(date);
  if (group === 'weekly') return weekStartOf(date);
  return date;
}

function sameTickPair(a: string | null, b: string | null): boolean {
  return a === null || b === null ? a === b : samePair(a, b);
}

function isPeriod(day: ChecklistDay, key: string, pair: string | null): boolean {
  return day.date === key && sameTickPair(day.pair, pair);
}

export function checkedOn(days: ChecklistDay[], key: string, pair: string | null): string[] {
  return days.find((day) => isPeriod(day, key, pair))?.checked ?? [];
}

// Is the item ticked on `pair`'s card for the period that `date` falls in?
export function isChecked(
  days: ChecklistDay[],
  item: ChecklistItem,
  date: string,
  pair: string | null,
): boolean {
  return checkedOn(days, periodKey(item.group, date), tickPair(item, pair)).includes(item.id);
}

// Ticks or unticks one item on `pair`'s card for the period of `date`.
export function toggleItem(
  days: ChecklistDay[],
  item: ChecklistItem,
  date: string,
  pair: string | null,
): ChecklistDay[] {
  const key = periodKey(item.group, date);
  const owner = tickPair(item, pair);
  const current = checkedOn(days, key, owner);
  const checked = current.includes(item.id)
    ? current.filter((id) => id !== item.id)
    : [...current, item.id];
  const others = days.filter((day) => !isPeriod(day, key, owner));
  return checked.length ? [...others, { date: key, pair: owner, checked }] : others;
}

// Done = ticked items that are still on the list (a removed item no longer counts).
export function checklistProgress(
  items: ChecklistItem[],
  days: ChecklistDay[],
  date: string,
  pair: string | null,
): { done: number; total: number } {
  return {
    done: items.filter((item) => isChecked(days, item, date, pair)).length,
    total: items.length,
  };
}

export function itemsIn(items: ChecklistItem[], group: PlaybookGroup): ChecklistItem[] {
  return items.filter((item) => item.group === group);
}

// Trims the label and refuses an empty or overly long one, with a message
// the Settings screen can show.
export function cleanLabel(label: string, what = 'Playbook step'): string {
  const trimmed = label.trim();
  if (!trimmed) throw new Error(`A ${what} needs a name.`);
  if (trimmed.length > MAX_ITEM_LENGTH) {
    throw new Error(`Keep a ${what} under ${MAX_ITEM_LENGTH} characters.`);
  }
  return trimmed;
}

export function addItem(
  items: ChecklistItem[],
  label: string,
  id: string,
  group: PlaybookGroup,
): ChecklistItem[] {
  return [...items, { id, label: cleanLabel(label), group }];
}

export function renameItem(items: ChecklistItem[], id: string, label: string): ChecklistItem[] {
  const clean = cleanLabel(label);
  return items.map((item) => (item.id === id ? { ...item, label: clean } : item));
}

// Removing an item keeps old periods' ticks untouched (history stays as it was).
export function removeItem(items: ChecklistItem[], id: string): ChecklistItem[] {
  return items.filter((item) => item.id !== id);
}

// Moves an item one place up (-1) or down (+1) within its own group; at
// either end of the group nothing changes.
export function moveItem(items: ChecklistItem[], id: string, step: -1 | 1): ChecklistItem[] {
  const item = items.find((i) => i.id === id);
  if (!item) return items;
  const sameGroup = items
    .map((candidate, index) => ({ candidate, index }))
    .filter(({ candidate }) => candidate.group === item.group);
  const position = sameGroup.findIndex(({ candidate }) => candidate.id === id);
  const target = sameGroup[position + step];
  if (!target) return items;
  const next = [...items];
  const from = sameGroup[position].index;
  [next[from], next[target.index]] = [next[target.index], next[from]];
  return next;
}
