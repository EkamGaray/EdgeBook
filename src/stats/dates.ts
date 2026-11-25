// Calendar-date helpers. Dates are "YYYY-MM-DD" strings: the trader's own
// calendar day, with no time or time zone, so a trade never shifts to another
// day. The arithmetic runs in UTC only to avoid daylight-saving surprises.

// True for a real calendar date written as "YYYY-MM-DD" (2026-02-30 is not one).
export function isCalendarDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return result.toISOString().slice(0, 10);
}

// Same day of the month, n months earlier; clamped to the month's last day
// (2026-03-31 minus 1 month is 2026-02-28).
export function subtractMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 - months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

// The Monday of the week a date falls in (weeks run Monday–Sunday, DESIGN.md D2).
export function weekStartOf(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
}

export function weekEndOf(weekStart: string): string {
  return addDays(weekStart, 6);
}

// The device's own calendar date as "YYYY-MM-DD".
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

// Whole days from one date to a later one (negative when `to` is earlier).
export function daysBetween(from: string, to: string): number {
  const toTime = (date: string) => {
    const [year, month, day] = date.split('-').map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toTime(to) - toTime(from)) / 86_400_000);
}
