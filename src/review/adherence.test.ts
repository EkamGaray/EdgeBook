import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import {
  adherenceOf,
  ruleOnDate,
  setAdherence,
  summarizeAdherence,
  type RuleAdherence,
} from './adherence';
import type { ImprovementRule } from './weekly';

// Synthetic data only.
const rule: ImprovementRule = {
  id: 'R1',
  sourceReviewId: 'W1',
  focus: 'FOMO / Chase',
  trigger: 'price leaves without me',
  action: 'wait for the next confirmation',
  successMeasure: 'no entries without confirmation',
  startDate: '2026-11-02',
  endDate: '2026-11-08',
  createdAt: '2026-11-01T18:00:00.000Z',
};

function entry(id: string, date: string): JournalEntry {
  return {
    id,
    date,
    pair: 'EURUSD',
    resultR: null,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: null,
    mistakeTypes: null,
    source: 'journal',
    direction: null,
    session: null,
    emotions: '',
    reflection: '',
    notionTradeId: null,
    ...NOT_ASSESSED,
    ...NO_TRADE_LOG_EXTRAS,
    ...NO_PLAYBOOK_TAGS,
    ...NO_SCREENSHOTS,
    accountId: 'funded',
    amount: null,
  };
}

const at = '2026-11-05T10:00:00.000Z';

describe('ruleOnDate', () => {
  it('finds the rule whose week contains the date, Monday and Sunday included', () => {
    expect(ruleOnDate([rule], '2026-11-02')?.id).toBe('R1');
    expect(ruleOnDate([rule], '2026-11-08')?.id).toBe('R1');
    expect(ruleOnDate([rule], '2026-11-09')).toBeNull();
    expect(ruleOnDate([rule], '2026-11-01')).toBeNull();
  });
});

describe('setAdherence', () => {
  it('records, changes and clears one answer per trade and rule', () => {
    let records: RuleAdherence[] = [];
    records = setAdherence(records, 'R1', 'a', 'followed', at);
    records = setAdherence(records, 'R1', 'a', 'broke', at);
    expect(records).toEqual([{ ruleId: 'R1', entryId: 'a', status: 'broke', assessedAt: at }]);
    expect(adherenceOf(records, 'R1', 'a')).toBe('broke');
    records = setAdherence(records, 'R1', 'a', null, at);
    expect(records).toEqual([]);
    expect(adherenceOf(records, 'R1', 'a')).toBeNull();
  });
});

describe('summarizeAdherence', () => {
  const entries = [
    entry('a', '2026-11-02'),
    entry('b', '2026-11-03'),
    entry('c', '2026-11-04'),
    entry('d', '2026-11-05'),
    entry('e', '2026-11-06'),
    entry('outside', '2026-11-10'),
  ];

  it('rates only assessed, applicable trades: followed ÷ (followed + broke)', () => {
    const records = [
      { ruleId: 'R1', entryId: 'a', status: 'followed' as const, assessedAt: at },
      { ruleId: 'R1', entryId: 'b', status: 'followed' as const, assessedAt: at },
      { ruleId: 'R1', entryId: 'c', status: 'broke' as const, assessedAt: at },
      { ruleId: 'R1', entryId: 'd', status: 'notApplicable' as const, assessedAt: at },
      { ruleId: 'R1', entryId: 'outside', status: 'broke' as const, assessedAt: at },
    ];
    expect(summarizeAdherence(rule, entries, records)).toEqual({
      followed: 2,
      broke: 1,
      notApplicable: 1,
      notAssessed: 1,
      rate: 2 / 3,
    });
  });

  it('has no rate instead of 0% when nothing applicable was assessed', () => {
    const records = [
      { ruleId: 'R1', entryId: 'a', status: 'notApplicable' as const, assessedAt: at },
    ];
    expect(summarizeAdherence(rule, entries, records)).toMatchObject({
      notApplicable: 1,
      notAssessed: 4,
      rate: null,
    });
    expect(summarizeAdherence(rule, [], [])).toMatchObject({ rate: null, notAssessed: 0 });
  });

  it('ignores answers given for another rule', () => {
    const records = [{ ruleId: 'R0', entryId: 'a', status: 'broke' as const, assessedAt: at }];
    expect(summarizeAdherence(rule, entries, records)).toMatchObject({ broke: 0, notAssessed: 5 });
  });
});
