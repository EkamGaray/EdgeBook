// Rule adherence per trade (DESIGN.md D2 step 2, section 3b). For every trade
// taken while a rule applied, the trader records whether the trade followed
// the rule, broke it, or had nothing to do with it. No record means "not
// assessed": the app never assumes a trade followed or broke a rule.
import type { JournalEntry } from '../data/journal';
import type { ImprovementRule } from './weekly';

export type AdherenceStatus = 'followed' | 'broke' | 'notApplicable';

export const ADHERENCE_LABELS: Record<AdherenceStatus, string> = {
  followed: 'Followed',
  broke: 'Broke',
  notApplicable: 'Not applicable',
};

export type RuleAdherence = {
  ruleId: string;
  entryId: string;
  status: AdherenceStatus;
  assessedAt: string; // ISO timestamp
};

export type AdherenceSummary = {
  followed: number;
  broke: number;
  notApplicable: number;
  notAssessed: number;
  // Followed ÷ (Followed + Broke); null when no applicable trade was assessed,
  // so "nothing assessed" never shows up as 0%.
  rate: number | null;
};

// The rule whose week contains this date, if any (at most one per week).
export function ruleOnDate(rules: ImprovementRule[], date: string): ImprovementRule | null {
  return rules.find((rule) => date >= rule.startDate && date <= rule.endDate) ?? null;
}

export function adherenceOf(
  records: RuleAdherence[],
  ruleId: string,
  entryId: string,
): AdherenceStatus | null {
  return records.find((r) => r.ruleId === ruleId && r.entryId === entryId)?.status ?? null;
}

// Records, changes or (with null) clears the answer for one trade and rule.
export function setAdherence(
  records: RuleAdherence[],
  ruleId: string,
  entryId: string,
  status: AdherenceStatus | null,
  assessedAt: string,
): RuleAdherence[] {
  const others = records.filter((r) => !(r.ruleId === ruleId && r.entryId === entryId));
  return status === null ? others : [...others, { ruleId, entryId, status, assessedAt }];
}

// Counts over the trades taken while the rule applied. Answers for trades
// that were later moved to another date no longer count.
export function summarizeAdherence(
  rule: ImprovementRule,
  entries: JournalEntry[],
  records: RuleAdherence[],
): AdherenceSummary {
  const summary = { followed: 0, broke: 0, notApplicable: 0, notAssessed: 0 };
  for (const entry of entries) {
    if (entry.date < rule.startDate || entry.date > rule.endDate) continue;
    const status = adherenceOf(records, rule.id, entry.id);
    summary[status ?? 'notAssessed']++;
  }
  const assessed = summary.followed + summary.broke;
  return { ...summary, rate: assessed > 0 ? summary.followed / assessed : null };
}
