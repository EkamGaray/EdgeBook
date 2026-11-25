// The Playbook tab (PRODUCT.md decision 25): the trader's setups (how each
// is executed), the rules for every trade and the risk per trade. Filled
// from the Execution part of the trader's Notion Playbook and editable. The
// directional bias and context steps stay on Home (decisions 19 and 24).
// Trades are tagged with a setup, its triggers and confirmations, so each
// setup shows its own results.
import type { JournalEntry } from '../data/journal';
import { summarize } from '../stats/compare';
import { processWinRate } from '../stats/performance';
import { DEFAULT_LIMITS, type DailyLimits } from './limits';
import {
  DEFAULT_KEY_TIMES,
  DEFAULT_SESSIONS,
  isClock,
  parseClock,
  type TimeWindow,
} from './sessions';

export type PlaybookSetup = {
  id: string;
  name: string; // "4H CRT → 15M OB"
  summary: string; // one line under the name; '' = none
  timeframes: string[];
  triggers: string[]; // at least one of these starts a trade
  confirmations: string[];
  entry: string; // where the order goes, e.g. "OB open"
  stop: string;
  targetR: number | null; // fixed target in R; null = not fixed
  management: string[];
};

// "do" rules are shown with ✓ ("Always have TP at 3R"), "dont" with ✕.
export type RuleKind = 'do' | 'dont';
export type PlaybookRule = { text: string; kind: RuleKind };
export type RiskLine = { value: string; label: string }; // "0.5%", "Prop firm · fixed"

export type Playbook = {
  setups: PlaybookSetup[];
  rules: PlaybookRule[];
  risk: RiskLine[];
  // Decision 26: Home's daily limits and session clock.
  limits: DailyLimits;
  sessions: TimeWindow[];
  keyTimes: TimeWindow[];
};

// What decision 26 added; older Playbooks get these starting values.
export const DEFAULT_DAY_PLAN = {
  limits: DEFAULT_LIMITS,
  sessions: DEFAULT_SESSIONS,
  keyTimes: DEFAULT_KEY_TIMES,
};

export const MAX_NAME_LENGTH = 40;
export const MAX_LINE_LENGTH = 120;
export const MAX_TARGET_R = 50;

// From the trader's Notion Playbook (Execution); all editable.
export const DEFAULT_PLAYBOOK: Playbook = {
  setups: [
    {
      id: 'setup-4h-crt',
      name: '4H CRT → 15M OB',
      summary: 'Context on the 4H, entry on a 15M order block, fixed 3R target.',
      timeframes: ['4H · context', '15M · entry'],
      triggers: ['4H CRT formed', 'Key level reaction', 'Liquidity purge', 'SMT divergence'],
      confirmations: ['Order block forms', 'Key time or macro'],
      entry: 'OB open',
      stop: 'OB low / high',
      targetR: 3,
      management: [
        'Never move SL',
        'TP stays at 3R',
        'No scaling in or out',
        'No emotional management',
      ],
    },
  ],
  rules: [
    { text: 'Never move the stop loss', kind: 'dont' },
    { text: 'Always have TP at 3R', kind: 'do' },
    { text: 'Never scale in or out', kind: 'dont' },
    { text: 'No emotional management', kind: 'dont' },
  ],
  risk: [
    { value: '0.5%', label: 'Prop firm · fixed' },
    { value: '1–2%', label: 'Personal account · max' },
  ],
  ...DEFAULT_DAY_PLAN,
};

export function setupById(playbook: Playbook, id: string | null): PlaybookSetup | null {
  return playbook.setups.find((s) => s.id === id) ?? null;
}

export function tradesWithSetup(entries: JournalEntry[], setupId: string): JournalEntry[] {
  return entries.filter((e) => e.playbookSetupId === setupId);
}

// The numbers at the top of a setup: trades, how often the plan was kept
// (of the trades where that was assessed) and the average R per trade.
export type SetupResults = {
  trades: number;
  planKept: number | null; // 0..1
  averageR: number | null;
};

export function setupResults(entries: JournalEntry[], setupId: string): SetupResults {
  const trades = tradesWithSetup(entries, setupId);
  return {
    trades: trades.length,
    planKept: processWinRate(trades).rate,
    averageR: summarize('', trades).averageR,
  };
}

export type TriggerResult = { trigger: string; trades: number; netR: number | null };

// Net R per trigger for a setup's trades. A trade with two triggers counts
// for both, so the rows are compared, never added up. Triggers no longer on
// the setup still show when trades used them. Best first; no result last.
export function resultsByTrigger(entries: JournalEntry[], setup: PlaybookSetup): TriggerResult[] {
  const trades = tradesWithSetup(entries, setup.id);
  const used = trades.flatMap((t) => t.triggers);
  const names = [...new Set([...setup.triggers, ...used])];
  return names
    .map((trigger) => {
      const withIt = trades.filter((t) => t.triggers.includes(trigger));
      const results = withIt.flatMap((t) => (t.resultR === null ? [] : [t.resultR]));
      return {
        trigger,
        trades: withIt.length,
        netR: results.length ? round(results.reduce((sum, r) => sum + r, 0)) : null,
      };
    })
    .sort(
      (a, b) =>
        (b.netR ?? -Infinity) - (a.netR ?? -Infinity) ||
        b.trades - a.trades ||
        a.trigger.localeCompare(b.trigger),
    );
}

// Editing (the Playbook editor). Each function checks its input and throws
// a message the screen can show.
export function emptySetup(id: string): PlaybookSetup {
  return {
    id,
    name: '',
    summary: '',
    timeframes: [],
    triggers: [],
    confirmations: [],
    entry: '',
    stop: '',
    targetR: null,
    management: [],
  };
}

export function isValidTargetR(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= MAX_TARGET_R;
}

// Setups can be told apart: each has its own non-empty id and a name. The
// editor guarantees this; the saved-data reader refuses data without it.
export function hasUsableSetups(setups: PlaybookSetup[]): boolean {
  const ids = setups.map((s) => s.id);
  return (
    ids.every((id) => id.trim() !== '') &&
    new Set(ids).size === ids.length &&
    setups.every((s) => s.name.trim() !== '' && s.name.length <= MAX_NAME_LENGTH) &&
    setups.every((s) => s.targetR === null || isValidTargetR(s.targetR))
  );
}

// Text typed for the target ("3", "2.5", "" for none) as a number of R.
export function parseTargetR(text: string): number | null {
  const clean = text.trim().replace(/r$/i, '');
  if (clean === '') return null;
  const value = Number(clean);
  if (!isValidTargetR(value)) {
    throw new Error(
      `Enter the target as a number of R between 0 and ${MAX_TARGET_R}, or leave it empty.`,
    );
  }
  return value;
}

export function cleanSetup(setup: PlaybookSetup, others: PlaybookSetup[]): PlaybookSetup {
  const name = cleanLine(setup.name, 'The setup name', MAX_NAME_LENGTH);
  if (!name) throw new Error('Give the setup a name.');
  if (others.some((o) => o.id !== setup.id && o.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Another setup already has this name.');
  }
  return {
    ...setup,
    name,
    summary: cleanLine(setup.summary, 'The summary'),
    timeframes: cleanLines(setup.timeframes, 'A timeframe'),
    triggers: cleanLines(setup.triggers, 'A trigger'),
    confirmations: cleanLines(setup.confirmations, 'A confirmation'),
    entry: cleanLine(setup.entry, 'The entry'),
    stop: cleanLine(setup.stop, 'The stop loss'),
    management: cleanLines(setup.management, 'A management rule'),
  };
}

// Adds (new id) or replaces a setup, after cleanSetup.
export function saveSetup(playbook: Playbook, setup: PlaybookSetup): Playbook {
  const clean = cleanSetup(setup, playbook.setups);
  const exists = playbook.setups.some((s) => s.id === clean.id);
  return {
    ...playbook,
    setups: exists
      ? playbook.setups.map((s) => (s.id === clean.id ? clean : s))
      : [...playbook.setups, clean],
  };
}

// Trades keep their setup id; they show "Removed setup" afterwards.
export function removeSetup(playbook: Playbook, id: string): Playbook {
  return { ...playbook, setups: playbook.setups.filter((s) => s.id !== id) };
}

export function saveRulesAndRisk(
  playbook: Playbook,
  rules: PlaybookRule[],
  risk: RiskLine[],
): Playbook {
  return {
    ...playbook,
    rules: rules
      .map((r) => ({ ...r, text: cleanLine(r.text, 'A rule') }))
      .filter((r) => r.text !== ''),
    risk: risk
      .map((r) => ({
        value: cleanLine(r.value, 'A risk value', MAX_NAME_LENGTH),
        label: cleanLine(r.label, 'A risk label'),
      }))
      .filter((r) => r.value !== '' || r.label !== ''),
  };
}

// Saves the daily limits, sessions and key times (Playbook editor). Times
// must be HH:MM; rows left completely empty are dropped.
export function saveDayPlan(
  playbook: Playbook,
  limits: DailyLimits,
  sessions: TimeWindow[],
  keyTimes: TimeWindow[],
): Playbook {
  return {
    ...playbook,
    limits,
    sessions: cleanWindows(sessions, 'A session'),
    keyTimes: cleanWindows(keyTimes, 'A key time'),
  };
}

function cleanWindows(windows: TimeWindow[], what: string): TimeWindow[] {
  return windows
    .map((w) => ({
      name: cleanLine(w.name, `${what} name`, MAX_NAME_LENGTH),
      start: w.start.trim(),
      end: w.end.trim(),
    }))
    .filter((w) => w.name !== '' || w.start !== '' || w.end !== '')
    .map((w) => {
      if (!w.name) throw new Error(`${what} needs a name.`);
      const start = parseClock(w.start);
      const end = parseClock(w.end);
      if (start === end) throw new Error(`${w.name} starts and ends at the same time.`);
      return { name: w.name, start: formatTwoDigits(w.start), end: formatTwoDigits(w.end) };
    });
}

// "9:50" → "09:50", so every saved time looks the same.
function formatTwoDigits(clock: string): string {
  return clock.padStart(5, '0');
}

// A saved window: a name, times written as the editor saves them ("09:50")
// and a start and end that are not the same moment.
export function isValidWindow(w: TimeWindow): boolean {
  return (
    w.name.trim() !== '' &&
    SAVED_CLOCK.test(w.start) &&
    SAVED_CLOCK.test(w.end) &&
    isClock(w.start) &&
    isClock(w.end) &&
    parseClock(w.start) !== parseClock(w.end)
  );
}

const SAVED_CLOCK = /^\d{2}:\d{2}$/;

function cleanLine(text: string, what: string, max = MAX_LINE_LENGTH): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length > max) throw new Error(`${what} is too long (at most ${max} characters).`);
  return clean;
}

// Trimmed lines without empty ones or repeats, in the trader's order.
function cleanLines(lines: string[], what: string): string[] {
  const clean = lines.map((line) => cleanLine(line, what)).filter(Boolean);
  return clean.filter(
    (line, i) => clean.findIndex((l) => l.toLowerCase() === line.toLowerCase()) === i,
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
