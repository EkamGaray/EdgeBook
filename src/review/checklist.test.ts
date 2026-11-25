import {
  DEFAULT_CHECKLIST,
  MAX_ITEM_LENGTH,
  addItem,
  checklistProgress,
  isChecked,
  itemsIn,
  moveItem,
  periodKey,
  removeItem,
  renameItem,
  toggleItem,
  type ChecklistItem,
} from './checklist';

const items = DEFAULT_CHECKLIST;
const monthly = itemsIn(items, 'monthly')[0];
const weekly = itemsIn(items, 'weekly')[0];
const daily = itemsIn(items, 'daily')[0];
const context = itemsIn(items, 'context')[0];

describe('periods', () => {
  it('keys ticks by the 1st, the Monday or the day itself', () => {
    expect(periodKey('monthly', '2026-11-18')).toBe('2026-11-01');
    expect(periodKey('weekly', '2026-11-18')).toBe('2026-11-16');
    expect(periodKey('daily', '2026-11-18')).toBe('2026-11-18');
    expect(periodKey('context', '2026-11-18')).toBe('2026-11-18');
  });

  it('keeps monthly ticks all month, weekly ticks all week and daily ticks for one day', () => {
    let days = toggleItem([], monthly, '2026-11-03', 'EURUSD');
    days = toggleItem(days, weekly, '2026-11-03', 'EURUSD');
    days = toggleItem(days, daily, '2026-11-03', 'EURUSD');
    const on = (i: ChecklistItem, date: string) => isChecked(days, i, date, 'EURUSD');
    expect([monthly, weekly, daily].map((i) => on(i, '2026-11-04'))).toEqual([true, true, false]);
    expect([monthly, weekly].map((i) => on(i, '2026-11-09'))).toEqual([true, false]);
    expect(on(monthly, '2026-12-01')).toBe(false);
    expect(on(daily, '2026-11-03')).toBe(true); // history kept
  });

  it('unticks on a second tap and drops an empty period', () => {
    const once = toggleItem([], daily, '2026-11-05', 'EURUSD');
    expect(toggleItem(once, daily, '2026-11-05', 'eur/usd')).toEqual([]);
  });

  it('counts only items still on the list', () => {
    let days = toggleItem([], daily, '2026-11-05', 'EURUSD');
    days = toggleItem(days, weekly, '2026-11-05', 'EURUSD');
    const total = items.length;
    expect(checklistProgress(items, days, '2026-11-05', 'EURUSD')).toEqual({ done: 2, total });
    expect(checklistProgress(removeItem(items, daily.id), days, '2026-11-05', 'EURUSD')).toEqual({
      done: 1,
      total: total - 1,
    });
  });
});

describe('pairs', () => {
  it('ticks chart steps per pair and context steps once for all pairs', () => {
    let days = toggleItem([], daily, '2026-11-05', 'EURUSD');
    days = toggleItem(days, context, '2026-11-05', 'EURUSD');
    expect(isChecked(days, daily, '2026-11-05', 'EURUSD')).toBe(true);
    expect(isChecked(days, daily, '2026-11-05', 'GBPUSD')).toBe(false);
    expect(isChecked(days, context, '2026-11-05', 'GBPUSD')).toBe(true);
    expect(isChecked(days, context, '2026-11-05', null)).toBe(true);
    expect(days.find((d) => d.checked.includes(context.id))?.pair).toBeNull();
  });
});

describe('editing steps', () => {
  it('adds to a group and renames with trimmed labels', () => {
    const added = addItem(items, '  Red folder news  ', 'x', 'context');
    expect(added.at(-1)).toEqual({ id: 'x', label: 'Red folder news', group: 'context' });
    expect(renameItem(added, 'x', 'News calendar').at(-1)?.label).toBe('News calendar');
  });

  it('refuses empty and too long labels', () => {
    expect(() => addItem(items, '   ', 'x', 'daily')).toThrow(/needs a name/);
    expect(() => renameItem(items, daily.id, 'a'.repeat(MAX_ITEM_LENGTH + 1))).toThrow(/under/);
  });

  it('moves within its own group and stops at the group’s ends', () => {
    const list: ChecklistItem[] = [
      { id: 'w1', label: 'W1', group: 'weekly' },
      { id: 'd1', label: 'D1', group: 'daily' },
      { id: 'w2', label: 'W2', group: 'weekly' },
    ];
    expect(moveItem(list, 'w2', -1).map((i) => i.id)).toEqual(['w2', 'd1', 'w1']);
    expect(moveItem(list, 'w1', -1)).toBe(list);
    expect(moveItem(list, 'd1', 1)).toBe(list);
  });
});
