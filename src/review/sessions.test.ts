import {
  FIRST_DEFAULT_KEY_TIMES,
  DEFAULT_SESSIONS,
  formatClock,
  formatDuration,
  isClock,
  marketClosed,
  nextMarketOpen,
  newYorkTime,
  nextKeyTime,
  offsetFromNewYork,
  parseClock,
  toLocalClock,
  windowState,
} from './sessions';

const [asia, london, newYork, londonClose] = DEFAULT_SESSIONS;
const at = (clock: string) => parseClock(clock);

describe('clock text', () => {
  it('reads and writes HH:MM and refuses nonsense', () => {
    expect(parseClock('9:05')).toBe(545);
    expect(formatClock(545)).toBe('09:05');
    expect(formatClock(-30)).toBe('23:30');
    expect(isClock('24:00')).toBe(false);
    expect(isClock('9.30')).toBe(false);
    expect(() => parseClock('noon')).toThrow('HH:MM');
  });

  it('formats durations', () => {
    expect(formatDuration(130)).toBe('2h 10m');
    expect(formatDuration(18)).toBe('18m');
    expect(formatDuration(120)).toBe('2h');
  });
});

describe('windowState', () => {
  it('knows an open session and the time left', () => {
    expect(windowState(london, at('03:00'))).toEqual({ open: true, minutesLeft: 120 });
  });

  it('counts down to the next start, also across midnight', () => {
    expect(windowState(newYork, at('03:00'))).toEqual({ open: false, minutesUntil: 240 });
    expect(windowState(london, at('06:00'))).toEqual({ open: false, minutesUntil: 1200 });
  });

  it('hands over from NY open to London close at 10:00', () => {
    expect(windowState(newYork, at('10:00')).open).toBe(false);
    expect(windowState(londonClose, at('10:00'))).toEqual({ open: true, minutesLeft: 120 });
  });

  it('handles a session that ends at midnight', () => {
    expect(windowState(asia, at('23:30'))).toEqual({ open: true, minutesLeft: 30 });
    expect(windowState(asia, at('00:00'))).toEqual({ open: false, minutesUntil: 1200 });
  });
});

describe('nextKeyTime', () => {
  it('shows the macro that is on, else the next one', () => {
    expect(nextKeyTime(FIRST_DEFAULT_KEY_TIMES, at('09:55'))?.window.start).toBe('09:50');
    const next = nextKeyTime(FIRST_DEFAULT_KEY_TIMES, at('09:20'));
    expect(next).toMatchObject({ window: { start: '09:50' }, state: { minutesUntil: 30 } });
    expect(nextKeyTime(FIRST_DEFAULT_KEY_TIMES, at('12:00'))?.window.start).toBe('02:33'); // tomorrow
    expect(nextKeyTime([], at('12:00'))).toBeNull();
  });
});

describe('time zones and the weekend', () => {
  it('works out the device offset from New York', () => {
    expect(offsetFromNewYork(at('15:00'), at('09:00'))).toBe(360); // Amsterdam, winter
    expect(offsetFromNewYork(at('01:00'), at('19:00'))).toBe(360); // past midnight
    expect(offsetFromNewYork(at('06:00'), at('09:00'))).toBe(-180); // Los Angeles
    expect(toLocalClock('02:00', 360)).toBe('08:00');
    expect(toLocalClock('20:00', 360)).toBe('02:00');
  });

  it('closes the market from Friday 17:00 to Sunday 17:00 New York time', () => {
    expect(marketClosed(5, at('16:59'))).toBe(false);
    expect(marketClosed(5, at('17:00'))).toBe(true);
    expect(marketClosed(6, at('12:00'))).toBe(true);
    expect(marketClosed(0, at('16:59'))).toBe(true);
    expect(marketClosed(0, at('17:00'))).toBe(false);
    expect(marketClosed(3, at('03:00'))).toBe(false);
  });
});

describe('newYorkTime', () => {
  it('reads New York minutes and weekday from a moment in time', () => {
    // 2026-11-11 14:00 UTC is 09:00 in New York (EST, UTC−5), a Wednesday.
    const ny = newYorkTime(new Date('2026-11-11T14:00:00Z'));
    expect(ny).toMatchObject({ minutes: 540, weekday: 3 });
    // Summer time: 2026-07-01 13:00 UTC is 09:00 in New York (EDT, UTC−4).
    expect(newYorkTime(new Date('2026-07-01T13:00:00Z'))).toMatchObject({ minutes: 540 });
  });
});

describe('nextMarketOpen', () => {
  it.each([
    // US summer time starts on Sun 8 March 2026: reopening is 17:00 EDT = 21:00 UTC.
    ['2026-03-06T22:00:00Z', '2026-03-08T21:00:00.000Z'],
    // US winter time starts on Sun 1 November 2026: 17:00 EST = 22:00 UTC.
    ['2026-10-30T22:00:00Z', '2026-11-01T22:00:00.000Z'],
    // A normal weekend, from Saturday.
    ['2026-11-14T12:00:00Z', '2026-11-15T22:00:00.000Z'],
    // Sunday morning in New York: later the same day.
    ['2026-11-15T14:00:00Z', '2026-11-15T22:00:00.000Z'],
  ])('from %s it reopens at %s', (now, open) => {
    expect(nextMarketOpen(new Date(now))?.toISOString()).toBe(open);
  });

  it('gives an instant that can be shown on another day in a far zone', () => {
    // Sunday 17:00 New York is Monday 07:00 in Tokyo.
    const open = nextMarketOpen(new Date('2026-11-13T22:00:00Z'))!;
    const tokyo = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Tokyo',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(open);
    expect(tokyo).toBe('Monday 07:00');
  });
});
