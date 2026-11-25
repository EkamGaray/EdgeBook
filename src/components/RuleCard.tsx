// One improvement rule, as shown on Home ("this week's focus") and in Review.
import { StyleSheet, Text, View } from 'react-native';

import { Card } from './ui';
import { AdherenceDots } from './visuals';

import type { AdherenceSummary } from '../review/adherence';
import type { ImprovementRule, RuleStatus } from '../review/weekly';
import { colors, formatWeekRange, spacing, text } from '../theme';

const STATUS_LABELS: Record<RuleStatus, string> = {
  active: "THIS WEEK'S FOCUS",
  upcoming: 'UPCOMING FOCUS',
  completed: 'PAST FOCUS',
};

export function RuleCard({
  rule,
  status,
  adherence,
}: {
  rule: ImprovementRule;
  status: RuleStatus;
  adherence?: AdherenceSummary;
}) {
  const showAdherence = adherence && status !== 'upcoming';
  return (
    <Card glow={status === 'active'} style={styles.card}>
      <Text style={[text.label, status === 'active' && styles.activeLabel]}>
        {STATUS_LABELS[status]} · {formatWeekRange(rule.startDate, rule.endDate)}
      </Text>
      <Text style={text.editorial}>{rule.focus}</Text>
      <Text style={text.secondary}>
        When {rule.trigger}, I will {rule.action}.
      </Text>
      <Text style={text.caption}>Check: {rule.successMeasure}</Text>
      {showAdherence ? (
        <View style={styles.adherence}>
          <AdherenceDots adherence={adherence} />
          <Text style={text.caption}>{shortAdherence(adherence)}</Text>
        </View>
      ) : null}
    </Card>
  );
}

// "2 of 3 followed", or a nudge when nothing has been assessed yet.
function shortAdherence(a: AdherenceSummary): string {
  const assessed = a.followed + a.broke;
  if (assessed === 0) return 'Answer "Did this trade follow the rule?" when you journal a trade.';
  return `${a.followed} of ${assessed} followed`;
}

// "Followed on 2 of 3 assessed trades · 1 not applicable · 1 not assessed"
export function describeAdherence(a: AdherenceSummary): string {
  const assessed = a.followed + a.broke;
  const head =
    assessed === 0
      ? 'Not enough assessed trades yet'
      : `Followed on ${a.followed} of ${assessed} assessed ${assessed === 1 ? 'trade' : 'trades'}`;
  const extras = [
    a.notApplicable > 0 ? `${a.notApplicable} not applicable` : null,
    a.notAssessed > 0 ? `${a.notAssessed} not assessed` : null,
  ].filter(Boolean);
  return [head, ...extras].join(' · ');
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  activeLabel: { color: colors.text },
  adherence: { gap: spacing.sm, marginTop: spacing.xs },
});
