// The trading-day calendar on Home: the last few Monday–Friday weeks, one
// cell per day with that day's net R. Weekends are left out because the
// trader trades forex sessions on weekdays (a weekend trade still counts in
// every other statistic).
import type { Trade } from '../import/trades';
import { addDays, weekStartOf } from './dates';

export const CALENDAR_WEEKS = 4;
const TRADING_DAYS = 5; // Monday to Friday

// trades = trades that day; netR = sum of known results, null when none of
// that day's trades has a result, there were no trades, or the day is still
// ahead (future days never count as green or red).
export type CalendarDay = { date: string; trades: number; netR: number | null; future: boolean };

export function tradingCalendar(
  trades: Trade[],
  today: string,
  weeks: number = CALENDAR_WEEKS,
): CalendarDay[][] {
  const firstMonday = addDays(weekStartOf(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: TRADING_DAYS }, (_, day) => {
      const date = addDays(firstMonday, week * 7 + day);
      const future = date > today;
      // A day that hasn't come yet stays empty, even if a trade is dated on it.
      const that = future ? [] : trades.filter((t) => t.date === date);
      const results = that.flatMap((t) => (t.resultR === null ? [] : [t.resultR]));
      return {
        date,
        trades: that.length,
        netR: results.length ? results.reduce((sum, r) => sum + r, 0) : null,
        future,
      };
    }),
  );
}

// Days with a positive / negative net R, for the "9 green · 5 red days" line.
export function countDays(calendar: CalendarDay[][]): { green: number; red: number } {
  const days = calendar.flat();
  return {
    green: days.filter((d) => d.netR !== null && d.netR > 0).length,
    red: days.filter((d) => d.netR !== null && d.netR < 0).length,
  };
}

// The current Monday–Sunday week up to today: every trade counts, weekends
// included, future-dated ones not. netR is null when no trade has a result.
export function weekToDate(
  trades: Trade[],
  today: string,
): { trades: number; netR: number | null } {
  const from = weekStartOf(today);
  const inWeek = trades.filter((t) => t.date >= from && t.date <= today);
  const results = inWeek.flatMap((t) => (t.resultR === null ? [] : [t.resultR]));
  return {
    trades: inWeek.length,
    netR: results.length ? results.reduce((sum, r) => sum + r, 0) : null,
  };
}
