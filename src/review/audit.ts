// The richer weekly review (PRODUCT.md decision 21), from the trader's Notion
// Weekly Review: the weekly candle (shape and the days its high and low
// formed), a discipline audit of the trader's own Yes/No questions — answers
// the journal can give are pre-filled for the trader to confirm — and an
// automatic summary of the week next to the usual numbers.
import type { JournalEntry } from '../data/journal';
import { cleanLabel } from './checklist';
import {
  htfBiasFor,
  keptNoTrades,
  tradeFit,
  type DailyPlan,
  type HtfBias,
  type HtfDirection,
} from './daily';
import { addDays } from '../stats/dates';

export type CandleShape =
  | 'bullishExpansion'
  | 'bearishExpansion'
  | 'bullishRejection'
  | 'bearishRejection'
  | 'range'
  | 'twoSided';

export const CANDLE_LABELS: Record<CandleShape, string> = {
  bullishExpansion: 'Bullish expansion',
  bearishExpansion: 'Bearish expansion',
  bullishRejection: 'Bullish rejection',
  bearishRejection: 'Bearish rejection',
  range: 'Range / doji',
  twoSided: 'Two-sided expansion',
};

// The direction a candle shape stands for, to compare with the week's bias.
const CANDLE_DIRECTION: Record<CandleShape, HtfDirection> = {
  bullishExpansion: 'bullish',
  bullishRejection: 'bullish',
  bearishExpansion: 'bearish',
  bearishRejection: 'bearish',
  range: 'range',
  twoSided: 'range',
};

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri';
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
};

// Did the week's bias (HTF ladder) match the candle that formed?
export type Prediction = 'predicted' | 'missed' | 'unknown';

export function predictionOf(bias: HtfDirection | null, candle: CandleShape | null): Prediction {
  if (bias === null || candle === null) return 'unknown';
  return CANDLE_DIRECTION[candle] === bias ? 'predicted' : 'missed';
}

// Answers the journal can give. Each question can use one, or none.
export type PrefillKind = 'followedModel' | 'journaledEverySession';

export type AuditQuestion = {
  id: string;
  label: string;
  goodAnswer: boolean; // "Moved my SL?" is good when No
  prefill: PrefillKind | null;
};

// Starting questions, from the trader's Notion Weekly Review; all editable.
export const DEFAULT_AUDIT_QUESTIONS: AuditQuestion[] = [
  { id: 'audit-model', label: 'Followed my model?', goodAnswer: true, prefill: 'followedModel' },
  { id: 'audit-max-loss', label: 'Respected max loss?', goodAnswer: true, prefill: null },
  {
    id: 'audit-journaled',
    label: 'Journaled every session?',
    goodAnswer: true,
    prefill: 'journaledEverySession',
  },
  { id: 'audit-overleverage', label: 'Overleveraged?', goodAnswer: false, prefill: null },
  { id: 'audit-too-many', label: 'More trades than permitted?', goodAnswer: false, prefill: null },
  { id: 'audit-boredom', label: 'Trades out of boredom?', goodAnswer: false, prefill: null },
  { id: 'audit-moved-sl', label: 'Moved my SL?', goodAnswer: false, prefill: null },
  { id: 'audit-early-close', label: 'Closed a trade before TP?', goodAnswer: false, prefill: null },
];

// What the journal says for one question; null when it can't tell.
export function prefillAnswer(kind: PrefillKind | null, week: JournalEntry[]): boolean | null {
  if (kind === null || week.length === 0) return null;
  if (kind === 'followedModel') {
    // A question about every trade of the week: one "not a model trade"
    // answers No, all model trades answer Yes, anything else stays open.
    if (week.some((t) => t.model === false)) return false;
    return week.every((t) => t.model === true) ? true : null;
  }
  return week.every((t) => t.reflection.trim() !== '' && t.processWin !== null);
}

// One audit answer as saved with the review: the question as it read then,
// so the history stays the same when a question is renamed or removed.
export type AuditAnswer = {
  questionId: string;
  label: string;
  goodAnswer: boolean;
  answer: boolean | null;
  fromJournal: boolean; // the answer is the journal's pre-fill, unchanged
};

// The form's answers: true / false, or null for "not answered". A question
// missing from `chosen` takes the journal's pre-fill.
export function buildAudit(
  questions: AuditQuestion[],
  chosen: Record<string, boolean | null>,
  week: JournalEntry[],
): AuditAnswer[] {
  return questions.map((q) => {
    const prefill = prefillAnswer(q.prefill, week);
    const answer = q.id in chosen ? chosen[q.id] : prefill;
    return {
      questionId: q.id,
      label: q.label,
      goodAnswer: q.goodAnswer,
      answer,
      fromJournal: !(q.id in chosen) && prefill !== null,
    };
  });
}

// Answers that went against the question's good answer ("discipline breaks").
export function auditBreaks(audit: AuditAnswer[]): number {
  return audit.filter((a) => a.answer !== null && a.answer !== a.goodAnswer).length;
}

// One pair's weekly candle as the trader marked it (decision 24: per pair).
export type WeekCandle = {
  pair: string;
  candle: CandleShape | null;
  highDay: Weekday | null;
  lowDay: Weekday | null;
};

// A saved candle with that pair's week bias, as it stood at review time.
export type PairWeek = WeekCandle & { weekBias: HtfDirection | null };

export function emptyCandle(pair: string): WeekCandle {
  return { pair, candle: null, highDay: null, lowDay: null };
}

// Adds each pair's week bias; pairs the trader marked nothing for are left out.
export function pairWeeks(
  candles: WeekCandle[],
  weekStart: string,
  htfBiases: HtfBias[],
): PairWeek[] {
  return candles
    .filter((c) => c.candle !== null || c.highDay !== null || c.lowDay !== null)
    .map((c) => ({ ...c, weekBias: htfBiasFor(htfBiases, 'week', weekStart, c.pair) }));
}

// What the HTF ladder adds to the week (Monday–Sunday): trades against the
// bias of their own pair, and pair-days planned as "No trade" that stayed
// without a trade on that pair.
export function weekContext(
  week: JournalEntry[],
  weekStart: string,
  plans: DailyPlan[],
): { againstBias: number; keptNoTradeDays: number } {
  const weekEnd = addDays(weekStart, 6);
  const weekPlans = plans.filter((p) => p.date >= weekStart && p.date <= weekEnd);
  return {
    againstBias: week.filter((t) => tradeFit(weekPlans, t) === 'against').length,
    keptNoTradeDays: keptNoTrades(weekPlans, week).length,
  };
}

// Editing the trader's own audit questions (Settings).
export function addQuestion(
  questions: AuditQuestion[],
  label: string,
  id: string,
  goodAnswer: boolean,
): AuditQuestion[] {
  return [...questions, { id, label: cleanLabel(label, 'question'), goodAnswer, prefill: null }];
}

// A new wording is a new question: its link to a journal calculation is
// removed, so "Followed my model?" renamed to anything else starts unanswered.
export function renameQuestion(questions: AuditQuestion[], id: string, label: string) {
  const clean = cleanLabel(label, 'question');
  return questions.map((q) =>
    q.id === id && q.label !== clean ? { ...q, label: clean, prefill: null } : q,
  );
}

export function setGoodAnswer(questions: AuditQuestion[], id: string, goodAnswer: boolean) {
  return questions.map((q) => (q.id === id ? { ...q, goodAnswer } : q));
}

export function removeQuestion(questions: AuditQuestion[], id: string): AuditQuestion[] {
  return questions.filter((q) => q.id !== id);
}
