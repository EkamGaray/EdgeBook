import { NO_PLAYBOOK_TAGS, NO_SCREENSHOTS, NOT_ASSESSED, type JournalEntry } from '../data/journal';
import { NO_TRADE_LOG_EXTRAS } from '../import/trades';
import {
  DEFAULT_AUDIT_QUESTIONS,
  addQuestion,
  auditBreaks,
  buildAudit,
  predictionOf,
  prefillAnswer,
  removeQuestion,
  renameQuestion,
  setGoodAnswer,
  emptyCandle,
  pairWeeks,
  weekContext,
} from './audit';
import { setDailyBias, setHtfBias } from './daily';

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
    processWin: true,
    mistakeTypes: null,
    source: 'journal',
    direction: 'long',
    session: null,
    emotions: '',
    reflection: 'Waited.',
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

const now = '2026-11-09T08:00:00.000Z';

describe('weekly candle', () => {
  it.each([
    ['bullish', 'bullishExpansion', 'predicted'],
    ['bullish', 'bullishRejection', 'predicted'],
    ['bullish', 'bearishExpansion', 'missed'],
    ['range', 'twoSided', 'predicted'],
    [null, 'range', 'unknown'],
    ['bearish', null, 'unknown'],
  ] as const)('week bias %s, candle %s → %s', (bias, candle, result) => {
    expect(predictionOf(bias, candle)).toBe(result);
  });
});

describe('pre-filling from the journal', () => {
  it.each([
    ['all model trades', [true, true], true],
    ['one Yes, rest unknown', [true, null, null], null],
    ['one No, rest unknown', [false, null], false],
    ['one No among Yes', [true, false], false],
    ['all unknown', [null, null], null],
    ['no trades', [], null],
  ] as const)('answers "followed my model" for every trade: %s', (_, models, result) => {
    expect(
      prefillAnswer(
        'followedModel',
        models.map((model) => entry({ model })),
      ),
    ).toBe(result);
  });

  it('saves an untouched partial pre-fill as unanswered', () => {
    const model = DEFAULT_AUDIT_QUESTIONS.find((q) => q.id === 'audit-model')!;
    const [answer] = buildAudit([model], {}, [entry({ model: true }), entry({ model: null })]);
    expect(answer).toMatchObject({ answer: null, fromJournal: false });
  });

  it('answers "journaled every session" from reflections and process answers', () => {
    expect(prefillAnswer('journaledEverySession', [entry({})])).toBe(true);
    expect(prefillAnswer('journaledEverySession', [entry({ reflection: ' ' })])).toBe(false);
    expect(prefillAnswer('journaledEverySession', [entry({ processWin: null })])).toBe(false);
    expect(prefillAnswer('journaledEverySession', [])).toBeNull();
    expect(prefillAnswer(null, [entry({})])).toBeNull();
  });
});

describe('buildAudit', () => {
  it('uses the pre-fill unless the trader chose, and keeps the question as it read', () => {
    const week = [entry({ model: true })];
    const audit = buildAudit(
      DEFAULT_AUDIT_QUESTIONS.slice(0, 3),
      { 'audit-journaled': false },
      week,
    );
    expect(audit).toEqual([
      {
        questionId: 'audit-model',
        label: 'Followed my model?',
        goodAnswer: true,
        answer: true,
        fromJournal: true,
      },
      {
        questionId: 'audit-max-loss',
        label: 'Respected max loss?',
        goodAnswer: true,
        answer: null,
        fromJournal: false,
      },
      {
        questionId: 'audit-journaled',
        label: 'Journaled every session?',
        goodAnswer: true,
        answer: false,
        fromJournal: false,
      },
    ]);
    expect(auditBreaks(audit)).toBe(1);
  });

  it('counts a Yes to a "should be No" question as a break', () => {
    const moved = DEFAULT_AUDIT_QUESTIONS.find((q) => q.id === 'audit-moved-sl')!;
    expect(auditBreaks(buildAudit([moved], { [moved.id]: true }, []))).toBe(1);
    expect(auditBreaks(buildAudit([moved], { [moved.id]: false }, []))).toBe(0);
  });
});

describe('weekContext', () => {
  it('counts trades against the bias of their own pair and kept no-trade days', () => {
    let plans = setDailyBias([], '2026-11-02', 'EURUSD', 'shortsOnly', now);
    plans = setDailyBias(plans, '2026-11-02', 'GBPUSD', 'longsOnly', now);
    plans = setDailyBias(plans, '2026-11-03', 'EURUSD', 'noTrade', now);
    plans = setDailyBias(plans, '2026-11-04', 'EURUSD', 'noTrade', now);
    plans = setDailyBias(plans, '2026-11-09', 'EURUSD', 'noTrade', now); // next week
    const week = [
      entry({ date: '2026-11-02', pair: 'EURUSD', direction: 'long' }),
      entry({ date: '2026-11-02', pair: 'GBPUSD', direction: 'long' }),
      entry({ date: '2026-11-04', pair: 'EURUSD' }),
    ];
    expect(weekContext(week, '2026-11-02', plans)).toEqual({
      againstBias: 2, // a EURUSD long on a shorts-only day, a trade on a no-trade day
      keptNoTradeDays: 1,
    });
  });
});

describe('pairWeeks', () => {
  it('adds each pair’s week bias and leaves out untouched pairs', () => {
    const htf = setHtfBias([], 'week', '2026-11-02', 'GBPUSD', 'bearish', now);
    const candles = [
      emptyCandle('EURUSD'),
      { ...emptyCandle('GBPUSD'), candle: 'bearishExpansion' as const, highDay: 'mon' as const },
    ];
    expect(pairWeeks(candles, '2026-11-02', htf)).toEqual([
      {
        pair: 'GBPUSD',
        candle: 'bearishExpansion',
        highDay: 'mon',
        lowDay: null,
        weekBias: 'bearish',
      },
    ]);
  });
});

describe('renaming an automatic question', () => {
  it.each(['audit-model', 'audit-journaled'])('unlinks %s from the journal', (id) => {
    const renamed = renameQuestion(DEFAULT_AUDIT_QUESTIONS, id, 'Moved my stop?');
    const question = renamed.find((q) => q.id === id)!;
    expect(question).toMatchObject({ label: 'Moved my stop?', prefill: null });
    const [answer] = buildAudit([question], {}, [entry({ model: true })]);
    expect(answer).toMatchObject({ answer: null, fromJournal: false });
  });

  it('keeps the link when the wording does not change', () => {
    const same = renameQuestion(DEFAULT_AUDIT_QUESTIONS, 'audit-model', ' Followed my model? ');
    expect(same.find((q) => q.id === 'audit-model')?.prefill).toBe('followedModel');
  });
});

describe('editing audit questions', () => {
  it('adds, renames, flips the good answer and removes', () => {
    let qs = addQuestion([], '  Took revenge trades? ', 'q', false);
    expect(qs).toEqual([
      { id: 'q', label: 'Took revenge trades?', goodAnswer: false, prefill: null },
    ]);
    qs = renameQuestion(qs, 'q', 'Revenge trades?');
    qs = setGoodAnswer(qs, 'q', true);
    expect(qs[0]).toMatchObject({ label: 'Revenge trades?', goodAnswer: true });
    expect(removeQuestion(qs, 'q')).toEqual([]);
    expect(() => addQuestion([], ' ', 'x', true)).toThrow();
  });
});
