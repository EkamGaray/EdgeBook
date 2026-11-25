// The session clock on Home (PRODUCT.md decision 26): which trading session
// is open, when the next one starts, and the next key time (macro). Times are
// set in New York time, like the trader's ICT model, and shown in the
// device's own time, so summer and winter time are handled by the clock.
// Plain functions of minutes; the screen reads the clock.

export const MINUTES_PER_DAY = 24 * 60;
export const NEW_YORK = 'America/New_York';

// A window in New York time, "HH:MM". An end at or before the start runs
// past midnight (Asia 20:00–00:00).
export type TimeWindow = { name: string; start: string; end: string };

// ICT kill zones (the trader's choice, 2026-11-12): Asia, London open,
// New York open and London close.
export const DEFAULT_SESSIONS: TimeWindow[] = [
  { name: 'Asia', start: '20:00', end: '00:00' },
  { name: 'London open', start: '02:00', end: '05:00' },
  { name: 'NY open', start: '07:00', end: '10:00' },
  { name: 'London close', start: '10:00', end: '12:00' },
];

// The first starting sessions (2026-11-11), replaced by DEFAULT_SESSIONS when
// the trader never changed them.
export const FIRST_DEFAULT_SESSIONS: TimeWindow[] = [
  { name: 'Asia', start: '20:00', end: '00:00' },
  { name: 'London', start: '02:00', end: '05:00' },
  { name: 'New York', start: '07:00', end: '10:00' },
];

// True when a saved list is exactly an earlier starting list.
export function isUntouched(windows: TimeWindow[], first: TimeWindow[]): boolean {
  return (
    windows.length === first.length &&
    windows.every(
      (w, i) => w.name === first[i].name && w.start === first[i].start && w.end === first[i].end,
    )
  );
}

// Key times start empty: the trader adds their own (macros, news, …) in the
// Playbook editor (2026-11-12).
export const DEFAULT_KEY_TIMES: TimeWindow[] = [];

// The ICT macros that were the first starting key times (2026-11-11);
// removed again when the trader never changed them.
export const FIRST_DEFAULT_KEY_TIMES: TimeWindow[] = [
  { name: 'London macro', start: '02:33', end: '03:00' },
  { name: 'London macro', start: '04:03', end: '04:30' },
  { name: 'NY macro', start: '08:50', end: '09:10' },
  { name: 'NY macro', start: '09:50', end: '10:10' },
  { name: 'NY macro', start: '10:50', end: '11:10' },
];

// "09:05" → 545. Throws a message the editor can show.
export function parseClock(text: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  const hours = match ? Number(match[1]) : NaN;
  const minutes = match ? Number(match[2]) : NaN;
  if (!match || hours > 23 || minutes > 59) {
    throw new Error(`Enter times as HH:MM, e.g. 09:50 (not "${text.trim()}").`);
  }
  return hours * 60 + minutes;
}

export function isClock(text: string): boolean {
  try {
    parseClock(text);
    return true;
  } catch {
    return false;
  }
}

// 545 → "09:05" (wraps around the day).
export function formatClock(minutes: number): string {
  const m = wrap(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

// 130 → "2h 10m", 18 → "18m".
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function wrap(minutes: number): number {
  return ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

function lengthOf(window: TimeWindow): number {
  const length = wrap(parseClock(window.end) - parseClock(window.start));
  return length === 0 ? MINUTES_PER_DAY : length;
}

// Where a window stands at `now` (minutes since midnight, New York time).
export type WindowState =
  { open: true; minutesLeft: number } | { open: false; minutesUntil: number };

export function windowState(window: TimeWindow, now: number): WindowState {
  const sinceStart = wrap(now - parseClock(window.start));
  const length = lengthOf(window);
  return sinceStart < length
    ? { open: true, minutesLeft: length - sinceStart }
    : { open: false, minutesUntil: MINUTES_PER_DAY - sinceStart };
}

// The key time that is on now, or else the next one to start.
export function nextKeyTime(
  keyTimes: TimeWindow[],
  now: number,
): { window: TimeWindow; state: WindowState } | null {
  const states = keyTimes.map((window) => ({ window, state: windowState(window, now) }));
  const open = states.find((s) => s.state.open);
  if (open) return open;
  const waiting = states.filter(
    (s): s is { window: TimeWindow; state: { open: false; minutesUntil: number } } => !s.state.open,
  );
  waiting.sort((a, b) => a.state.minutesUntil - b.state.minutesUntil);
  return waiting[0] ?? null;
}

// The forex week: closed from Friday 17:00 to Sunday 17:00 New York time.
// `weekday` is 0 for Sunday … 6 for Saturday.
export const MARKET_OPENS = 17 * 60;

export function marketClosed(weekday: number, now: number): boolean {
  return (
    weekday === 6 || (weekday === 5 && now >= MARKET_OPENS) || (weekday === 0 && now < MARKET_OPENS)
  );
}

// The device's minutes ahead of New York (e.g. +360 in Amsterdam in winter),
// from both clocks' minutes of the day; always between −12 and +12 hours.
export function offsetFromNewYork(localMinutes: number, newYorkMinutes: number): number {
  const difference = wrap(localMinutes - newYorkMinutes);
  return difference > MINUTES_PER_DAY / 2 ? difference - MINUTES_PER_DAY : difference;
}

// A New York "HH:MM" as the device's own time.
export function toLocalClock(newYorkClock: string, offset: number): string {
  return formatClock(parseClock(newYorkClock) + offset);
}

// The time in New York and the device's offset from it, read from a Date.
// null when the device cannot convert time zones (then the clock is hidden).
export function newYorkTime(
  date: Date,
): { minutes: number; weekday: number; offset: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: NEW_YORK,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
    }).formatToParts(date);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const minutes = Number(part('hour')) * 60 + Number(part('minute'));
    const weekday = WEEKDAYS.indexOf(part('weekday'));
    if (!Number.isFinite(minutes) || weekday === -1) return null;
    const local = date.getHours() * 60 + date.getMinutes();
    return { minutes, weekday, offset: offsetFromNewYork(local, minutes) };
  } catch {
    return null;
  }
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The moment the forex market reopens after `now`: the next Sunday 17:00 in
// New York. Worked out as a real instant, so a summer- or winter-time change
// over the weekend (in New York or on the device) gives the right local time
// and weekday. null when the device cannot convert time zones.
export function nextMarketOpen(now: Date): Date | null {
  const ny = newYorkTime(now);
  if (!ny) return null;
  const daysAhead = (7 - ny.weekday) % 7; // Sunday → 0, Friday → 2, Saturday → 1
  let guess = new Date(
    now.getTime() + (daysAhead * MINUTES_PER_DAY + MARKET_OPENS - ny.minutes) * 60_000,
  );
  // A clock change in between moves New York's 17:00 by an hour; correct for it.
  const atGuess = newYorkTime(guess);
  if (!atGuess) return null;
  guess = new Date(guess.getTime() + (MARKET_OPENS - atGuess.minutes) * 60_000);
  guess.setSeconds(0, 0);
  return guess;
}
