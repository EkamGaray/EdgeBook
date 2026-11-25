import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import { buildReview } from './weekly';
import { todos } from './todo';

// Synthetic journal entries only.
function entry(fields: Partial<JournalEntry>): JournalEntry {
  return {
    id: 'E',
    date: '2026-11-04',
    pair: 'EURUSD',
    resultR: 1,
    plannedRR: null,
    smt: null,
    setups: [],
    keyLevel: null,
    processWin: true,
    mistakeTypes: null,
    source: 'journal',
    direction: null,
    session: null,
    emotions: '',
    reflection: 'Waited for confirmation.',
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

const today = '2026-11-05';
const recentBackup = '2026-11-01T12:00:00.000Z';

describe('todos', () => {
  it('asks for last week’s review first, then unfinished recent trades, newest first', () => {
    const list = todos(
      [
        entry({ id: 'a', date: '2026-11-03', reflection: '' }),
        entry({ id: 'b', date: '2026-11-04', processWin: null }),
        entry({ id: 'c', date: '2026-11-04' }), // complete
        entry({ id: 'd', date: '2026-10-29', reflection: '' }), // older than 7 days
        entry({ id: 'e', date: '2026-11-06', reflection: '' }), // dated in the future
      ],
      [],
      today,
      recentBackup,
    );
    expect(
      list.map((t) =>
        t.kind === 'finishTrade' ? t.entry.id : t.kind === 'review' ? t.weekStart : t.kind,
      ),
    ).toEqual(['2026-10-26', 'b', 'a']);
    expect(list[1]).toMatchObject({ missing: ['process'] });
    expect(list[2]).toMatchObject({ missing: ['reflection'] });
  });

  it('leaves out the review once last week is reviewed, and caps the list', () => {
    const { review } = buildReview(
      {
        weekStart: '2026-10-26',
        previousRuleLearning: '',
        focus: 'Patience',
        trigger: 'the DOL is unclear',
        action: 'wait',
        successMeasure: 'bias noted',
        lesson: '',
        candles: [],
        auditAnswers: {},
      },
      {
        entries: [],
        rules: [],
        reviews: [],
        adherence: [],
        reviewId: 'r',
        ruleId: 'u',
        now: '2026-11-02T08:00:00.000Z',
        today,
        auditQuestions: [],
        dailyPlans: [],
        htfBiases: [],
      },
    );
    const many = ['01', '02', '03', '04'].map((d, i) =>
      entry({ id: `t${i}`, date: `2026-11-${d}`, reflection: '' }),
    );
    const list = todos(many, [review], today, recentBackup);
    expect(list).toHaveLength(3);
    expect(list.every((t) => t.kind === 'finishTrade')).toBe(true);
  });

  it('asks for a backup after the review when none was made in 30 days', () => {
    const trades = [entry({ id: 'a', date: '2026-11-04' })];
    expect(todos(trades, [], today, null)[1]).toEqual({ kind: 'backup', daysSince: null });
    expect(todos(trades, [], today, '2026-10-01T12:00:00.000Z')[1]).toEqual({
      kind: 'backup',
      daysSince: 35,
    });
    expect(todos(trades, [], today, recentBackup).some((t) => t.kind === 'backup')).toBe(false);
    expect(todos([], [], today, null).some((t) => t.kind === 'backup')).toBe(false);
  });
});
