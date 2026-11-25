// The weekly improvement cycle (DESIGN.md D1–D4): look back at one Monday–
// Sunday week, choose one focus, and set one rule for the next week. Plain
// functions without React, so every rule here is covered by tests.
import type { JournalEntry } from '../data/journal';
import { isWin, summarize } from '../stats/compare';
import { addDays, isCalendarDate, weekEndOf, weekStartOf } from '../stats/dates';
import { mistakePatterns, processWinRate } from '../stats/performance';
import { summarizeAdherence, type AdherenceSummary, type RuleAdherence } from './adherence';
import {
  buildAudit,
  pairWeeks,
  weekContext,
  type AuditAnswer,
  type AuditQuestion,
  type PairWeek,
  type WeekCandle,
} from './audit';
import type { DailyPlan, HtfBias } from './daily';

// One specific, checkable rule for one week (DESIGN.md D2 step 4).
export type ImprovementRule = {
  id: string;
  sourceReviewId: string;
  focus: string; // the mistake or improvement area it addresses
  trigger: string; // "When …"
  action: string; // "I will …"
  successMeasure: string; // how following it is checked
  startDate: string; // Monday of the week it applies to
  endDate: string; // Sunday of that week
  createdAt: string; // ISO timestamp
};

export type RuleStatus = 'upcoming' | 'active' | 'completed';

// The numbers of a reviewed week, kept as they were at review time so the
// history stays the same even if trades are edited later.
export type WeekSummary = {
  trades: number;
  withResult: number;
  netR: number | null;
  averageR: number | null;
  wins: number;
  losses: number;
  breakevens: number;
  processWins: number;
  processAssessed: number;
  mistakesRecorded: number;
  mistakeCounts: { type: string; count: number }[];
  htfQuestionable: number;
  htfAssessed: number;
  emotionAffected: number;
  emotionAssessed: number;
};

export type WeeklyReview = {
  id: string;
  weekStart: string;
  weekEnd: string;
  completedAt: string; // ISO timestamp
  summary: WeekSummary;
  previousRuleId: string | null; // the rule that applied to the reviewed week
  // How often that rule was followed, as it stood at review time.
  previousRuleAdherence: AdherenceSummary | null;
  previousRuleLearning: string; // "Did I follow it? What did I learn?"
  focus: string;
  lesson: string;
  nextRuleId: string;
  // Decision 21: the weekly candle, the discipline audit and what the HTF
  // ladder adds, as they stood at review time (null / [] for older reviews).
  // Decision 24: one candle per pair, with that pair's week bias.
  candles: PairWeek[];
  audit: AuditAnswer[];
  againstBias: number | null;
  keptNoTradeDays: number | null;
};

// Defaults for reviews saved before decision 21.
export const NO_AUDIT = {
  candles: [] as PairWeek[],
  audit: [] as AuditAnswer[],
  againstBias: null,
  keptNoTradeDays: null,
} as const;

// What the review form produces; turned into a review and a rule by buildReview.
export type ReviewDraft = {
  weekStart: string;
  previousRuleLearning: string;
  focus: string;
  trigger: string;
  action: string;
  successMeasure: string;
  lesson: string;
  candles: WeekCandle[]; // one per watched pair
  auditAnswers: Record<string, boolean | null>; // only what the trader changed
};

// How many earlier weeks the review shows as context for recurring mistakes.
export const CONTEXT_WEEKS = 4;

// How many finished weeks can still be reviewed; older ones are left alone.
export const REVIEWABLE_WEEKS = 4;

// The most recent Monday–Sunday week that has fully ended.
export function lastCompletedWeekStart(today: string): string {
  return addDays(weekStartOf(today), -7);
}

// The last `count` completed weeks, newest first.
export function completedWeekStarts(today: string, count: number): string[] {
  const latest = lastCompletedWeekStart(today);
  return Array.from({ length: count }, (_, i) => addDays(latest, -7 * i));
}

// Why a week can't be reviewed today, or null when it can: it must be one of
// the last REVIEWABLE_WEEKS finished Monday–Sunday weeks. `today` is the
// trader's own calendar date (localToday), not a UTC timestamp.
export function reviewWeekProblem(weekStart: string, today: string): string | null {
  if (!isCalendarDate(weekStart)) return 'This link does not point to a valid week.';
  if (weekStart !== weekStartOf(weekStart)) {
    return 'A review covers a whole week, starting on a Monday.';
  }
  if (weekEndOf(weekStart) >= today)
    return 'This week has not finished yet. Review it from Monday.';
  if (!completedWeekStarts(today, REVIEWABLE_WEEKS).includes(weekStart)) {
    return `Only the last ${REVIEWABLE_WEEKS} finished weeks can be reviewed.`;
  }
  return null;
}

export function entriesInWeek(entries: JournalEntry[], weekStart: string): JournalEntry[] {
  const weekEnd = weekEndOf(weekStart);
  return entries.filter((entry) => entry.date >= weekStart && entry.date <= weekEnd);
}

export function summarizeWeek(entries: JournalEntry[]): WeekSummary {
  const stats = summarize('week', entries);
  const results = entries.map((e) => e.resultR).filter((r): r is number => r !== null);
  const process = processWinRate(entries);
  const mistakes = mistakePatterns(entries);
  const htfAssessed = entries.filter((e) => e.htfQuality !== null);
  const emotionAssessed = entries.filter((e) => e.emotionInfluence !== null);
  return {
    trades: entries.length,
    withResult: stats.withResult,
    netR: results.length > 0 ? roundR(results.reduce((sum, r) => sum + r, 0)) : null,
    averageR: stats.averageR,
    wins: results.filter(isWin).length,
    losses: results.filter((r) => r < 0).length,
    breakevens: results.filter((r) => r === 0).length,
    processWins: process.wins,
    processAssessed: process.assessed,
    mistakesRecorded: mistakes.recorded,
    mistakeCounts: mistakes.counts,
    htfQuestionable: htfAssessed.filter((e) => e.htfQuality === 'questionable').length,
    htfAssessed: htfAssessed.length,
    emotionAffected: emotionAssessed.filter((e) => e.emotionInfluence === 'yes').length,
    emotionAssessed: emotionAssessed.length,
  };
}

// Mistake counts over the reviewed week and the weeks before it, so a pattern
// can be seen when one week has only a few trades (DESIGN.md D2 step 3).
export function recentMistakes(
  entries: JournalEntry[],
  weekStart: string,
  weeks: number = CONTEXT_WEEKS,
): ReturnType<typeof mistakePatterns> {
  const from = addDays(weekStart, -7 * (weeks - 1));
  const to = weekEndOf(weekStart);
  return mistakePatterns(entries.filter((e) => e.date >= from && e.date <= to));
}

export function ruleStatus(rule: ImprovementRule, today: string): RuleStatus {
  if (today < rule.startDate) return 'upcoming';
  if (today > rule.endDate) return 'completed';
  return 'active';
}

// The rule shown as "this week's focus": the active one, otherwise the next
// upcoming one. There is at most one per week because each review sets the
// rule for the week after the reviewed week.
export function currentRule(rules: ImprovementRule[], today: string): ImprovementRule | null {
  const active = rules.find((rule) => ruleStatus(rule, today) === 'active');
  if (active) return active;
  const upcoming = rules
    .filter((rule) => ruleStatus(rule, today) === 'upcoming')
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  return upcoming[0] ?? null;
}

// The rule that applied during a given week, if any.
export function ruleForWeek(rules: ImprovementRule[], weekStart: string): ImprovementRule | null {
  return rules.find((rule) => rule.startDate === weekStart) ?? null;
}

export function reviewForWeek(reviews: WeeklyReview[], weekStart: string): WeeklyReview | null {
  return reviews.find((review) => review.weekStart === weekStart) ?? null;
}

// Checks the form and builds the review plus the rule for the following week.
// Throws a message the form can show when something required is missing.
export function buildReview(
  draft: ReviewDraft,
  context: {
    entries: JournalEntry[];
    rules: ImprovementRule[];
    reviews: WeeklyReview[];
    adherence: RuleAdherence[];
    reviewId: string;
    ruleId: string;
    now: string; // ISO timestamp
    today: string; // the device's calendar date, "YYYY-MM-DD"
    auditQuestions: AuditQuestion[];
    dailyPlans: DailyPlan[];
    htfBiases: HtfBias[];
  },
): { review: WeeklyReview; rule: ImprovementRule } {
  const { weekStart } = draft;
  const weekProblem = reviewWeekProblem(weekStart, context.today);
  if (weekProblem) throw new Error(weekProblem);
  if (reviewForWeek(context.reviews, weekStart)) {
    throw new Error('This week has already been reviewed.');
  }
  const focus = draft.focus.trim();
  const trigger = draft.trigger.trim();
  const action = draft.action.trim();
  const successMeasure = draft.successMeasure.trim();
  if (!focus) throw new Error('Choose one mistake or area to focus on.');
  if (!trigger) throw new Error('Describe when the rule applies ("When …").');
  if (!action) throw new Error('Describe what you will do ("I will …").');
  if (!successMeasure) throw new Error('Describe how you will know you followed it.');

  const nextWeekStart = addDays(weekStart, 7);
  const previousRule = ruleForWeek(context.rules, weekStart);
  const week = entriesInWeek(context.entries, weekStart);
  const ladder = weekContext(week, weekStart, context.dailyPlans);
  const rule: ImprovementRule = {
    id: context.ruleId,
    sourceReviewId: context.reviewId,
    focus,
    trigger,
    action,
    successMeasure,
    startDate: nextWeekStart,
    endDate: weekEndOf(nextWeekStart),
    createdAt: context.now,
  };
  const review: WeeklyReview = {
    id: context.reviewId,
    weekStart,
    weekEnd: weekEndOf(weekStart),
    completedAt: context.now,
    summary: summarizeWeek(week),
    previousRuleId: previousRule?.id ?? null,
    previousRuleAdherence: previousRule
      ? summarizeAdherence(previousRule, context.entries, context.adherence)
      : null,
    previousRuleLearning: previousRule ? draft.previousRuleLearning.trim() : '',
    focus,
    lesson: draft.lesson.trim(),
    nextRuleId: rule.id,
    candles: pairWeeks(draft.candles, weekStart, context.htfBiases),
    audit: buildAudit(context.auditQuestions, draft.auditAnswers, week),
    againstBias: ladder.againstBias,
    keptNoTradeDays: ladder.keptNoTradeDays,
  };
  return { review, rule };
}

function roundR(value: number): number {
  return Math.round(value * 100) / 100;
}
