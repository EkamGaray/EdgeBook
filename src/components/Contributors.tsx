// The 80/20 lists of the monthly review (PRODUCT.md decision 22): each line
// with its net R as a pill, a bar relative to the largest line, and how many
// trades it rests on. Groups overlap, so nothing is added up.
import { StyleSheet, Text, View } from 'react-native';

import { contributorLabel, type Contributor } from '../review/monthly';
import { sampleSize } from '../stats/performance';
import { colors, spacing, text } from '../theme';
import { Bar, ResultPill } from './visuals';

export function ContributorList({ items, empty }: { items: Contributor[]; empty: string }) {
  if (items.length === 0) return <Text style={text.secondary}>{empty}</Text>;
  const largest = Math.max(...items.map((c) => Math.abs(c.netR)));
  return (
    <View>
      {items.map((c, index) => {
        const size = sampleSize(c.trades);
        return (
          <View key={`${c.dimension}-${c.value}`} style={[styles.row, index > 0 && styles.divider]}>
            <View style={styles.head}>
              <Text style={[text.heading, styles.grow]} numberOfLines={2}>
                {contributorLabel(c)}
              </Text>
              <ResultPill r={c.netR} />
            </View>
            <Bar
              fraction={largest ? Math.abs(c.netR) / largest : 0}
              color={c.netR < 0 ? colors.negative : colors.accent}
            />
            <Text style={text.caption}>
              {c.trades} {c.trades === 1 ? 'trade' : 'trades'}
              {size !== 'usable' && (
                <Text style={styles.caution}>
                  {' · '}
                  {size === 'too few' ? 'too few to be sure' : `${size} sample`}
                </Text>
              )}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, minWidth: 0 },
  caution: { color: colors.caution },
});
