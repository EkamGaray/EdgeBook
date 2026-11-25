// The first-start flow (PRODUCT.md decision 31): start from the example (the
// trader's ICT setup, editable) or empty, then three short steps: what you
// trade, when you trade, and your Playbook. The same
// steps 1–2 can be gone through again later from Settings; that changes only
// these choices, never trades. Plain functions; the screen is app/onboarding.tsx.
import { DEFAULT_AUDIT_QUESTIONS } from '../review/audit';
import { DEFAULT_CHECKLIST } from '../review/checklist';
import { addWatchedPair, samePair } from '../review/daily';
import { DEFAULT_PLAYBOOK, type Playbook } from '../review/playbook';
import { DEFAULT_SESSIONS, type TimeWindow } from '../review/sessions';
import type { StartChoice } from './appSetup';
import type { AppData } from './storage';

// Suggestions per market for step 1; the trader can type any other.
export const MARKETS: { market: string; instruments: string[] }[] = [
  { market: 'Forex', instruments: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD'] },
  { market: 'Gold', instruments: ['XAUUSD'] },
  { market: 'Indices', instruments: ['NAS100', 'US30', 'SPX500', 'GER40'] },
  { market: 'Crypto', instruments: ['BTCUSD', 'ETHUSD'] },
];

// Session choices for step 2 (New York time, shown in the trader's own time).
export const SESSION_CHOICES: TimeWindow[] = [
  ...DEFAULT_SESSIONS,
  { name: 'NY PM', start: '13:30', end: '16:00' },
];

const EXAMPLE_INSTRUMENTS = ['EURUSD', 'GBPUSD'];

export type SetupChoices = {
  start: StartChoice;
  instruments: string[];
  sessions: string[]; // names from SESSION_CHOICES
  keepExamplePlaybook: boolean;
};

// What the steps start with for each choice on the welcome screen.
export function startingChoices(start: StartChoice): SetupChoices {
  return start === 'example'
    ? {
        start,
        instruments: EXAMPLE_INSTRUMENTS,
        sessions: DEFAULT_SESSIONS.map((s) => s.name),
        keepExamplePlaybook: true,
      }
    : {
        start,
        instruments: [],
        sessions: [],
        keepExamplePlaybook: false,
      };
}

// Going through the steps again: what the app has now is ticked.
export function currentChoices(data: AppData): SetupChoices {
  return {
    start: data.setup.start,
    instruments: data.watchedPairs,
    sessions: data.playbook.sessions
      .filter((s) => SESSION_CHOICES.some((c) => c.name === s.name))
      .map((s) => s.name),
    keepExamplePlaybook: true,
  };
}

const EMPTY_PLAYBOOK_CONTENT: Pick<Playbook, 'setups' | 'rules' | 'risk' | 'limits' | 'keyTimes'> =
  {
    setups: [],
    rules: [],
    risk: [],
    limits: { maxTrades: null, dailyStopR: null },
    keyTimes: [],
  };

// Applies the steps. The first time (the saved setup is not completed yet),
// the start choice also decides the Playbook, routine, review questions and
// extra trade fields; afterwards the steps change only instruments and sessions.
export function applySetup(data: AppData, choices: SetupChoices): AppData {
  // Decided by the saved data, never by the caller: once the app was set up,
  // these steps can no longer replace the Playbook, routine or questions.
  const firstTime = !data.setup.completed;
  const instruments = choices.instruments.reduce<string[]>(
    (list, pair) => addWatchedPair(list, pair),
    [],
  );
  const sessions = chooseSessions(data.playbook.sessions, choices.sessions);
  const pairOptions = [
    ...data.fieldOptions.pair,
    ...instruments.filter((p) => !data.fieldOptions.pair.some((o) => samePair(o, p))),
  ];
  const updated: AppData = {
    ...data,
    watchedPairs: instruments,
    fieldOptions: { ...data.fieldOptions, pair: pairOptions },
    playbook: { ...data.playbook, sessions },
    setup: { ...data.setup, completed: true },
  };
  if (!firstTime) return updated;
  const example = choices.start === 'example';
  return {
    ...updated,
    playbook: choices.keepExamplePlaybook
      ? { ...DEFAULT_PLAYBOOK, sessions: updated.playbook.sessions }
      : { ...updated.playbook, ...EMPTY_PLAYBOOK_CONTENT },
    checklistItems: choices.keepExamplePlaybook ? DEFAULT_CHECKLIST : [],
    auditQuestions: example ? DEFAULT_AUDIT_QUESTIONS : [],
    setup: {
      ...updated.setup,
      start: choices.start,
      extraFields: example,
      exampleLabels: choices.keepExamplePlaybook,
      gettingStartedHidden: false,
    },
  };
}

// The sessions after step 2. Saved sessions keep their place and their times
// (also a known session whose hours the trader edited); an unticked known
// session goes; a newly ticked one is added with its starting times; the
// trader's own sessions always stay.
export function chooseSessions(saved: TimeWindow[], chosen: string[]): TimeWindow[] {
  const isKnown = (name: string) => SESSION_CHOICES.some((c) => c.name === name);
  const kept = saved.filter((s) => !isKnown(s.name) || chosen.includes(s.name));
  const added = SESSION_CHOICES.filter(
    (c) => chosen.includes(c.name) && !saved.some((s) => s.name === c.name),
  );
  return [...kept, ...added];
}

// The short list on Home for a new user; done items are ticked.
export type StartStep = { id: string; label: string; done: boolean };

export function gettingStarted(data: AppData): StartStep[] {
  return [
    { id: 'setup', label: 'Set up the app', done: data.setup.completed },
    { id: 'bias', label: 'Pick today’s bias for a pair', done: data.dailyPlans.length > 0 },
    { id: 'trade', label: 'Add your first trade', done: data.journal.length > 0 },
    { id: 'review', label: 'Do your first weekly review', done: data.reviews.length > 0 },
  ];
}

export function showGettingStarted(data: AppData): boolean {
  return (
    data.setup.completed &&
    !data.setup.gettingStartedHidden &&
    gettingStarted(data).some((step) => !step.done)
  );
}

// "EXAMPLE" labels show only for a new user who kept the example, and only on
// items still exactly as the example made them.
export function isUntouchedExampleSetup(data: AppData, setupId: string): boolean {
  const example = DEFAULT_PLAYBOOK.setups.find((s) => s.id === setupId);
  const current = data.playbook.setups.find((s) => s.id === setupId);
  return (
    data.setup.exampleLabels &&
    example !== undefined &&
    JSON.stringify(example) === JSON.stringify(current)
  );
}

export function isUntouchedExampleRoutine(data: AppData): boolean {
  return (
    data.setup.exampleLabels &&
    JSON.stringify(data.checklistItems) === JSON.stringify(DEFAULT_CHECKLIST)
  );
}

export function isUntouchedExampleRules(data: AppData): boolean {
  return (
    data.setup.exampleLabels &&
    JSON.stringify(data.playbook.rules) === JSON.stringify(DEFAULT_PLAYBOOK.rules)
  );
}
