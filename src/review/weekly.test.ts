import { setHtfBias } from './daily';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import { isCalendarDate, weekEndOf, weekStartOf } from '../stats/dates';
import {
  buildReview,
  completedWeekStarts,
  currentRule,
  entriesInWeek,
  lastCompletedWeekStart,
  recentMistakes,
  reviewWeekProblem,
  ruleForWeek,
  ruleStatus,
  summarizeWeek,
  type ImprovementRule,
  type ReviewDraft,
} from './weekly';

// Synthetic journal entries only.
function entry(fields: Partial<JournalEntry>): JournalEntry {
  return {
    id: 'E',
    date: '2026-10-28',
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
    ...fields,
  };
}

const rule = (fields: Partial<ImprovementRule>): ImprovementRule => ({
  id: 'R1',
  sourceReviewId: 'W1',
  focus: 'FOMO / Chase',
  trigger: 'a move left without me',
  action: 'wait for the next valid setup',
  successMeasure: 'no entries without 15M confirmation',
  startDate: '2026-11-02',
  endDate: '2026-11-08',
  createdAt: '2026-11-01T18:00:00.000Z',
  ...fields,
});

describe('weeks', () => {
  it.each([
    ['2026-11-02', '2026-11-02'], // Monday
    ['2026-11-04', '2026-11-02'], // Wednesday
    ['2026-11-08', '2026-11-02'], // Sunday
    ['2026-03-29', '2026-03-23'], // daylight-saving change in Europe
    ['2027-01-01', '2026-12-28'], // across a year boundary
  ])('%s is in the week starting %s', (date, monday) => {
    expect(weekStartOf(date)).toBe(monday);
  });

  it('the last completed week ends the Sunday before this week', () => {
    expect(lastCompletedWeekStart('2026-11-04')).toBe('2026-10-26');
    expect(lastCompletedWeekStart('2026-11-02')).toBe('2026-10-26');
    expect(weekEndOf('2026-10-26')).toBe('2026-11-01');
    expect(completedWeekStarts('2026-11-04', 3)).toEqual([
      '2026-10-26',
      '2026-10-19',
      '2026-10-12',
    ]);
  });

  it('includes Monday and Sunday trades in their week', () => {
    const trades = ['2026-10-25', '2026-10-26', '2026-11-01', '2026-11-02'].map((date) =>
      entry({ id: date, date }),
    );
    expect(entriesInWeek(trades, '2026-10-26').map((t) => t.id)).toEqual([
      '2026-10-26',
      '2026-11-01',
    ]);
  });
});

describe('summarizeWeek', () => {
  it('keeps outcome, process and the manual assessments separate', () => {
    const summary = summarizeWeek([
      entry({ resultR: 3, processWin: false, htfQuality: 'questionable' }),
      entry({ resultR: -1, processWin: true, htfQuality: 'well-justified' }),
      entry({ resultR: 0, emotionInfluence: 'yes', mistakeTypes: ['FOMO / Chase'] }),
      entry({ resultR: null, emotionInfluence: 'no', mistakeTypes: [] }),
    ]);
    expect(summary).toMatchObject({
      trades: 4,
      withResult: 3,
      netR: 2,
      wins: 1,
      losses: 1,
      breakevens: 1,
      processWins: 1,
      processAssessed: 2,
      mistakesRecorded: 2,
      mistakeCounts: [{ type: 'FOMO / Chase', count: 1 }],
      htfQuestionable: 1,
      htfAssessed: 2,
      emotionAffected: 1,
      emotionAssessed: 2,
    });
  });

  it('has no net R for a week without trades', () => {
    expect(summarizeWeek([])).toMatchObject({ trades: 0, netR: null, averageR: null });
  });
});

describe('recentMistakes', () => {
  it('looks at the reviewed week and the three weeks before it', () => {
    const trades = [
      entry({ date: '2026-09-28', mistakeTypes: ['Risk'] }), // 5 weeks back: left out
      entry({ date: '2026-10-05', mistakeTypes: ['HTF / Bias'] }),
      entry({ date: '2026-10-27', mistakeTypes: ['HTF / Bias'] }),
    ];
    expect(recentMistakes(trades, '2026-10-26')).toEqual({
      recorded: 2,
      counts: [{ type: 'HTF / Bias', count: 2 }],
    });
  });
});

describe('rules', () => {
  it('are upcoming, active, then completed', () => {
    expect(ruleStatus(rule({}), '2026-11-01')).toBe('upcoming');
    expect(ruleStatus(rule({}), '2026-11-02')).toBe('active');
    expect(ruleStatus(rule({}), '2026-11-08')).toBe('active');
    expect(ruleStatus(rule({}), '2026-11-09')).toBe('completed');
  });

  it('show the active rule, otherwise the next upcoming one', () => {
    const earlier = rule({ id: 'old', startDate: '2026-10-26', endDate: '2026-11-01' });
    const next = rule({ id: 'next', startDate: '2026-11-09', endDate: '2026-11-15' });
    expect(currentRule([earlier, rule({}), next], '2026-11-04')?.id).toBe('R1');
    expect(currentRule([earlier, next], '2026-11-04')?.id).toBe('next');
    expect(currentRule([earlier], '2026-11-04')).toBeNull();
  });

  it('can be found by the week they applied to', () => {
    expect(ruleForWeek([rule({})], '2026-11-02')?.id).toBe('R1');
    expect(ruleForWeek([rule({})], '2026-10-26')).toBeNull();
  });
});

describe('buildReview', () => {
  const draft: ReviewDraft = {
    weekStart: '2026-11-02',
    previousRuleLearning: ' Followed it twice, broke it once ',
    focus: 'HTF / Bias',
    trigger: 'the weekly DOL is unclear',
    action: 'not trade until the daily structure confirms a direction',
    successMeasure: 'no trades marked "questionable" HTF',
    lesson: ' Patience paid ',
    candles: [],
    auditAnswers: {},
  };
  const context = {
    entries: [
      entry({ date: '2026-11-03', resultR: -1 }),
      entry({ date: '2026-11-10', resultR: 3 }),
    ],
    rules: [rule({})],
    reviews: [],
    adherence: [],
    reviewId: 'W2',
    ruleId: 'R2',
    now: '2026-11-09T19:00:00.000Z',
    today: '2026-11-09',
    auditQuestions: [],
    dailyPlans: [],
    htfBiases: [],
  };

  it('sets one rule for the week after the reviewed week and links it', () => {
    const { review, rule: next } = buildReview(draft, context);
    expect(next).toMatchObject({
      id: 'R2',
      sourceReviewId: 'W2',
      focus: 'HTF / Bias',
      startDate: '2026-11-09',
      endDate: '2026-11-15',
    });
    expect(review).toMatchObject({
      id: 'W2',
      weekStart: '2026-11-02',
      weekEnd: '2026-11-08',
      previousRuleId: 'R1',
      previousRuleLearning: 'Followed it twice, broke it once',
      lesson: 'Patience paid',
      nextRuleId: 'R2',
    });
    expect(review.summary).toMatchObject({ trades: 1, netR: -1 });
  });

  it('saves each marked pair’s candle with that pair’s week bias', () => {
    const htfBiases = setHtfBias([], 'week', '2026-11-02', 'GBPUSD', 'bearish', context.now);
    const candles = [
      { pair: 'EURUSD', candle: null, highDay: null, lowDay: null },
      {
        pair: 'GBPUSD',
        candle: 'bearishExpansion' as const,
        highDay: 'mon' as const,
        lowDay: null,
      },
    ];
    const { review } = buildReview({ ...draft, candles }, { ...context, htfBiases });
    expect(review.candles).toEqual([{ ...candles[1], weekBias: 'bearish' }]);
  });

  it('drops a learning note when no rule applied to the week', () => {
    const { review } = buildReview(draft, { ...context, rules: [] });
    expect(review).toMatchObject({
      previousRuleId: null,
      previousRuleAdherence: null,
      previousRuleLearning: '',
    });
  });

  it('keeps a snapshot of how often the previous rule was followed', () => {
    const adherence = [
      { ruleId: 'R1', entryId: 'E', status: 'broke' as const, assessedAt: context.now },
    ];
    const { review } = buildReview(draft, { ...context, adherence });
    expect(review.previousRuleAdherence).toEqual({
      followed: 0,
      broke: 1,
      notApplicable: 0,
      notAssessed: 0,
      rate: 0,
    });
  });

  it.each([
    [{ focus: ' ' }, /focus/],
    [{ trigger: '' }, /When/],
    [{ action: '' }, /I will/],
    [{ successMeasure: '' }, /know you followed/],
    [{ weekStart: '2026-11-03' }, /Monday/],
  ])('refuses an incomplete rule: %p', (change, message) => {
    expect(() => buildReview({ ...draft, ...change }, context)).toThrow(message);
  });

  it('refuses a week outside the review window', () => {
    expect(() => buildReview(draft, { ...context, today: '2026-12-07' })).toThrow(/last 4/);
  });

  it('refuses a week that has not finished yet', () => {
    expect(() => buildReview(draft, { ...context, today: '2026-11-08' })).toThrow(/not finished/);
  });

  it('refuses a second review of the same week', () => {
    const { review } = buildReview(draft, context);
    expect(() => buildReview(draft, { ...context, reviews: [review] })).toThrow(/already/);
  });
});

describe('reviewWeekProblem', () => {
  // Wednesday 2026-11-04: finished weeks are Oct 26, Oct 19, Oct 12 and Oct 5.
  const today = '2026-11-04';

  it.each([
    ['2026-10-26', null],
    ['2026-10-05', null],
    ['2026-09-28', /last 4/],
    ['2026-11-02', /not finished/],
    ['2026-11-09', /not finished/],
    ['2026-10-27', /Monday/],
    ['2026-02-30', /valid week/],
    ['next-week', /valid week/],
  ])('week %s', (week, message) => {
    const problem = reviewWeekProblem(week, today);
    if (message === null) expect(problem).toBeNull();
    else expect(problem).toMatch(message);
  });

  it('opens a week only once its Sunday has passed', () => {
    expect(reviewWeekProblem('2026-11-02', '2026-11-08')).toMatch(/not finished/); // Sunday
    expect(reviewWeekProblem('2026-11-02', '2026-11-09')).toBeNull(); // Monday after
  });
});

describe('isCalendarDate', () => {
  it('accepts real dates only', () => {
    expect(isCalendarDate('2028-02-29')).toBe(true);
    expect(isCalendarDate('2026-02-29')).toBe(false);
    expect(isCalendarDate('2026-1-05')).toBe(false);
  });
});
