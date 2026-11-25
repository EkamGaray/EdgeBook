import { DEFAULT_AUDIT_QUESTIONS } from '../review/audit';
import { DEFAULT_CHECKLIST } from '../review/checklist';
import { DEFAULT_PLAYBOOK } from '../review/playbook';
import { DEFAULT_SESSIONS } from '../review/sessions';
import { EARLIER_USER_SETUP } from './appSetup';
import {
  applySetup,
  chooseSessions,
  currentChoices,
  gettingStarted,
  isUntouchedExampleRoutine,
  isUntouchedExampleRules,
  isUntouchedExampleSetup,
  showGettingStarted,
  startingChoices,
} from './onboarding';
import { EMPTY_APP_DATA, type AppData } from './storage';

const fresh = EMPTY_APP_DATA; // a new device

describe('first time through the steps', () => {
  it('keeps the example: the ICT Playbook, routine, questions and extra fields', () => {
    const data = applySetup(fresh, startingChoices('example'));
    expect(data.setup).toMatchObject({
      completed: true,
      start: 'example',
      extraFields: true,
      exampleLabels: true,
      gettingStartedHidden: false,
    });
    expect(data.playbook.setups).toEqual(DEFAULT_PLAYBOOK.setups);
    expect(data.checklistItems).toEqual(DEFAULT_CHECKLIST);
    expect(data.auditQuestions).toEqual(DEFAULT_AUDIT_QUESTIONS);
    expect(data.playbook.sessions).toEqual(DEFAULT_SESSIONS);
    expect(data.watchedPairs).toEqual(['EURUSD', 'GBPUSD']);
    expect(data.fieldOptions.pair).toEqual(['EURUSD', 'GBPUSD']);
  });

  it('starts empty: no setups, rules, routine, questions, sessions or extra fields', () => {
    const data = applySetup(fresh, startingChoices('empty'));
    expect(data.setup).toMatchObject({ start: 'empty', extraFields: false, exampleLabels: false });
    expect(data.playbook).toMatchObject({
      setups: [],
      rules: [],
      risk: [],
      sessions: [],
      keyTimes: [],
      limits: { maxTrades: null, dailyStopR: null },
    });
    expect(data.checklistItems).toEqual([]);
    expect(data.auditQuestions).toEqual([]);
    expect(data.watchedPairs).toEqual([]);
  });

  it('uses what was picked in the steps', () => {
    const choices = {
      ...startingChoices('empty'),
      instruments: ['btcusd', 'NAS100'],
      sessions: ['NY open', 'NY PM'],
      keepExamplePlaybook: true,
    };
    const data = applySetup(fresh, choices);
    expect(data.watchedPairs).toEqual(['BTCUSD', 'NAS100']);
    expect(data.playbook.sessions.map((s) => s.name)).toEqual(['NY open', 'NY PM']);
    expect(data.playbook.setups).toEqual(DEFAULT_PLAYBOOK.setups); // kept the example Playbook
    expect(data.setup.extraFields).toBe(false); // still an empty start
  });
});

describe('going through the steps again', () => {
  const mine: AppData = {
    ...EMPTY_APP_DATA,
    setup: EARLIER_USER_SETUP,
    watchedPairs: ['EURUSD'],
    fieldOptions: { ...EMPTY_APP_DATA.fieldOptions, pair: ['EURUSD', 'USDJPY'] },
    playbook: {
      ...DEFAULT_PLAYBOOK,
      rules: [{ text: 'My own rule', kind: 'do' }],
      sessions: [...DEFAULT_SESSIONS, { name: 'My session', start: '12:00', end: '13:00' }],
    },
  };

  it('ticks what the app has now', () => {
    expect(currentChoices(mine)).toMatchObject({
      instruments: ['EURUSD'],
      sessions: DEFAULT_SESSIONS.map((s) => s.name),
    });
  });

  it('changes only instruments and sessions, keeping the Playbook and own sessions', () => {
    const choices = {
      ...currentChoices(mine),
      instruments: ['EURUSD', 'XAUUSD'],
      sessions: ['London open'],
      keepExamplePlaybook: false, // ignored when going through again
    };
    const data = applySetup(mine, choices);
    expect(data.watchedPairs).toEqual(['EURUSD', 'XAUUSD']);
    expect(data.fieldOptions.pair).toEqual(['EURUSD', 'USDJPY', 'XAUUSD']);
    expect(data.playbook.sessions.map((s) => s.name)).toEqual(['London open', 'My session']);
    expect(data.playbook.rules).toEqual([{ text: 'My own rule', kind: 'do' }]);
    expect(data.setup).toEqual(EARLIER_USER_SETUP);
  });
});

describe('getting started and example labels', () => {
  it('lists the first steps, ticks what is done and hides itself when all are done', () => {
    const data = applySetup(fresh, startingChoices('empty'));
    expect(gettingStarted(data).map((s) => [s.id, s.done])).toEqual([
      ['setup', true],
      ['bias', false],
      ['trade', false],
      ['review', false],
    ]);
    expect(showGettingStarted(data)).toBe(true);
    expect(
      showGettingStarted({ ...data, setup: { ...data.setup, gettingStartedHidden: true } }),
    ).toBe(false);
    expect(showGettingStarted({ ...data, setup: EARLIER_USER_SETUP })).toBe(false);
  });

  it('labels only untouched example items, and only for a new example start', () => {
    const data = applySetup(fresh, startingChoices('example'));
    const id = DEFAULT_PLAYBOOK.setups[0].id;
    expect(isUntouchedExampleSetup(data, id)).toBe(true);
    expect(isUntouchedExampleRules(data)).toBe(true);
    expect(isUntouchedExampleRoutine(data)).toBe(true);
    expect(isUntouchedExampleRoutine({ ...data, checklistItems: [] })).toBe(false);
    const edited: AppData = {
      ...data,
      playbook: {
        ...data.playbook,
        setups: [{ ...data.playbook.setups[0], name: 'My CRT' }],
        rules: [],
      },
    };
    expect(isUntouchedExampleSetup(edited, id)).toBe(false);
    expect(isUntouchedExampleRules(edited)).toBe(false);
    expect(isUntouchedExampleSetup({ ...data, setup: EARLIER_USER_SETUP }, id)).toBe(false);
  });
});

describe('a set-up app can never be reset by the first-time steps', () => {
  const mine: AppData = {
    ...EMPTY_APP_DATA,
    setup: EARLIER_USER_SETUP,
    playbook: { ...DEFAULT_PLAYBOOK, rules: [{ text: 'My own rule', kind: 'do' }] },
    checklistItems: [{ id: 'own', label: 'My step', group: 'daily' }],
    auditQuestions: [],
  };

  it.each(['example', 'empty'] as const)(
    'keeps the Playbook, routine and questions when "%s" first-time choices arrive',
    (start) => {
      const data = applySetup(mine, { ...startingChoices(start), keepExamplePlaybook: false });
      expect(data.playbook.rules).toEqual(mine.playbook.rules);
      expect(data.playbook.setups).toEqual(mine.playbook.setups);
      expect(data.checklistItems).toEqual(mine.checklistItems);
      expect(data.auditQuestions).toEqual(mine.auditQuestions);
      expect(data.setup).toEqual(EARLIER_USER_SETUP);
    },
  );
});

describe('sessions on a second visit', () => {
  const editedLondon = { name: 'London open', start: '01:30', end: '04:30' };
  const own = { name: 'My session', start: '12:00', end: '13:00' };
  const saved = [own, editedLondon, DEFAULT_SESSIONS[2]];

  it('keeps edited hours, own sessions and the order when nothing changes', () => {
    expect(chooseSessions(saved, ['London open', 'NY open'])).toEqual(saved);
  });

  it('removes an unticked known session and adds a newly ticked one with its starting times', () => {
    expect(chooseSessions(saved, ['London open', 'Asia'])).toEqual([
      own,
      editedLondon,
      DEFAULT_SESSIONS[0],
    ]);
  });
});
