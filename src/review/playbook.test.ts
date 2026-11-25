import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import {
  DEFAULT_PLAYBOOK,
  emptySetup,
  hasUsableSetups,
  parseTargetR,
  removeSetup,
  resultsByTrigger,
  saveDayPlan,
  saveRulesAndRisk,
  saveSetup,
  setupById,
  setupResults,
} from './playbook';

// Synthetic journal entries only.
function entry(fields: Partial<JournalEntry>): JournalEntry {
  return {
    id: 'E',
    date: '2026-11-02',
    pair: 'EURUSD',
    resultR: 1,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    source: 'journal',
    direction: 'long',
    session: null,
    emotions: '',
    reflection: '',
    ...NOT_ASSESSED,
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    accountId: 'funded',
    amount: null,
    notionTradeId: null,
    ...fields,
  };
}

const setup = DEFAULT_PLAYBOOK.setups[0];
const tagged = (fields: Partial<JournalEntry>) => entry({ playbookSetupId: setup.id, ...fields });

describe('setup results', () => {
  const trades = [
    tagged({ resultR: 3, processWin: true, triggers: ['4H CRT formed', 'SMT divergence'] }),
    tagged({ resultR: -1, processWin: false, triggers: ['SMT divergence'] }),
    tagged({ resultR: null, processWin: null, triggers: ['Old trigger'] }),
    entry({ resultR: 5, triggers: [] }), // not tagged
  ];

  it('counts tagged trades, plan kept of assessed trades, and average R of known results', () => {
    expect(setupResults(trades, setup.id)).toEqual({ trades: 3, planKept: 0.5, averageR: 1 });
    expect(setupResults([], setup.id)).toEqual({ trades: 0, planKept: null, averageR: null });
  });

  it('ranks triggers by net R, keeps used triggers that left the setup, unknown last', () => {
    expect(resultsByTrigger(trades, setup)).toEqual([
      { trigger: '4H CRT formed', trades: 1, netR: 3 },
      { trigger: 'SMT divergence', trades: 2, netR: 2 },
      { trigger: 'Old trigger', trades: 1, netR: null },
      { trigger: 'Key level reaction', trades: 0, netR: null },
      { trigger: 'Liquidity purge', trades: 0, netR: null },
    ]);
  });
});

describe('editing the Playbook', () => {
  it('adds a cleaned setup and refuses an empty or duplicate name', () => {
    const added = saveSetup(DEFAULT_PLAYBOOK, {
      ...emptySetup('s2'),
      name: '  Daily  sweep ',
      triggers: ['Purge', ' purge ', ''],
      targetR: 2,
    });
    expect(setupById(added, 's2')).toMatchObject({ name: 'Daily sweep', triggers: ['Purge'] });
    expect(() => saveSetup(DEFAULT_PLAYBOOK, emptySetup('s3'))).toThrow('name');
    expect(() =>
      saveSetup(DEFAULT_PLAYBOOK, { ...emptySetup('s3'), name: '4h crt → 15m ob' }),
    ).toThrow('already');
  });

  it('replaces an existing setup in place and removes one', () => {
    const renamed = saveSetup(DEFAULT_PLAYBOOK, { ...setup, name: 'CRT model' });
    expect(renamed.setups).toHaveLength(1);
    expect(renamed.setups[0].name).toBe('CRT model');
    expect(removeSetup(renamed, setup.id).setups).toEqual([]);
  });

  it('reads the target as R and refuses nonsense', () => {
    expect(parseTargetR(' 3R ')).toBe(3);
    expect(parseTargetR('2.5')).toBe(2.5);
    expect(parseTargetR('')).toBeNull();
    expect(() => parseTargetR('-1')).toThrow();
    expect(() => parseTargetR('three')).toThrow();
  });

  it('drops empty rules and risk lines and refuses a too-long rule', () => {
    const saved = saveRulesAndRisk(
      DEFAULT_PLAYBOOK,
      [
        { text: ' Max two trades a day ', kind: 'do' },
        { text: ' ', kind: 'dont' },
      ],
      [{ value: '', label: '' }],
    );
    expect(saved.rules).toEqual([{ text: 'Max two trades a day', kind: 'do' }]);
    expect(saved.risk).toEqual([]);
    expect(() =>
      saveRulesAndRisk(DEFAULT_PLAYBOOK, [{ text: 'x'.repeat(121), kind: 'do' }], []),
    ).toThrow('too long');
  });
});

describe('hasUsableSetups', () => {
  it('accepts the starting Playbook and refuses setups that cannot be told apart', () => {
    expect(hasUsableSetups(DEFAULT_PLAYBOOK.setups)).toBe(true);
    expect(hasUsableSetups([])).toBe(true);
    expect(hasUsableSetups([setup, { ...setup, name: 'Other' }])).toBe(false);
    expect(hasUsableSetups([{ ...setup, targetR: Infinity }])).toBe(false);
  });
});

describe('saveDayPlan', () => {
  it('cleans times, drops empty rows and refuses bad ones', () => {
    const saved = saveDayPlan(
      DEFAULT_PLAYBOOK,
      { maxTrades: 3, dailyStopR: 1 },
      [
        { name: ' London ', start: '2:00', end: '05:00' },
        { name: '', start: '', end: '' },
      ],
      [],
    );
    expect(saved.limits).toEqual({ maxTrades: 3, dailyStopR: 1 });
    expect(saved.sessions).toEqual([{ name: 'London', start: '02:00', end: '05:00' }]);
    expect(saved.keyTimes).toEqual([]);
    const bad = (start: string, end: string, name = 'X') =>
      saveDayPlan(DEFAULT_PLAYBOOK, DEFAULT_PLAYBOOK.limits, [{ name, start, end }], []);
    expect(() => bad('25:00', '05:00')).toThrow('HH:MM');
    expect(() => bad('02:00', '2:00')).toThrow('same time');
    expect(() => bad('02:00', '05:00', '')).toThrow('name');
  });
});
