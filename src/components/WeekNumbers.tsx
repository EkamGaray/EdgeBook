// A week's numbers, as saved in a review's snapshot (WeekSummary). Used while
// reviewing a week and when opening a past review in the Review history.
import { StyleSheet, Text, View } from 'react-native';

import type { WeekSummary } from '../review/weekly';
import { formatR, resultColor, spacing, text } from '../theme';

export function WeekNumbers({ summary }: { summary: WeekSummary }) {
  if (summary.trades === 0) {
    return <Text style={text.secondary}>No trades this week.</Text>;
  }
  return (
    <View style={styles.numbers}>
      <Text style={text.body}>
        {summary.trades} {summary.trades === 1 ? 'trade' : 'trades'} ·{' '}
        <Text style={{ color: resultColor(summary.netR) }}>{formatR(summary.netR, 1)}</Text> net ·{' '}
        {summary.wins} W / {summary.losses} L / {summary.breakevens} BE
      </Text>
      <Text style={text.secondary}>
        Average {formatR(summary.averageR)} across {summary.withResult} with a result
      </Text>
      <Text style={text.secondary}>
        Followed the plan on {summary.processWins} of {summary.processAssessed} assessed trades
      </Text>
      {summary.mistakesRecorded > 0 && (
        <Text style={text.secondary}>
          Mistakes recorded on {summary.mistakesRecorded} trades
          {summary.mistakeCounts.length > 0
            ? `: ${summary.mistakeCounts.map((m) => `${m.type} ${m.count}`).join(', ')}`
            : ' (all None)'}
        </Text>
      )}
      {summary.htfAssessed > 0 && (
        <Text style={text.secondary}>
          HTF decision questionable on {summary.htfQuestionable} of {summary.htfAssessed} assessed
          trades
        </Text>
      )}
      {summary.emotionAssessed > 0 && (
        <Text style={text.secondary}>
          Emotion affected the decision on {summary.emotionAffected} of {summary.emotionAssessed}{' '}
          assessed trades
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  numbers: { gap: spacing.xs },
});
