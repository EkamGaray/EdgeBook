// One Playbook setup (PRODUCT.md decision 25), opened from the Playbook tab
// with its id, e.g. /playbook-setup?id=setup-4h-crt: the execution steps in
// order, a picture of the order, and results per trigger from tagged trades.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { OrderPicture, Step, Tags } from '../components/PlaybookParts';
import { Button, Card, Screen } from '../components/ui';
import { Bar } from '../components/visuals';
import { useTrades } from '../data/TradesContext';
import { resultsByTrigger, setupById, tradesWithSetup } from '../review/playbook';
import { colors, formatR, radius, resultColor, spacing, text } from '../theme';

export default function PlaybookSetupScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { playbook, journal } = useTrades();
  const setup = setupById(playbook, id ?? null);
  if (!setup) {
    return (
      <Screen>
        <Text style={text.heading}>This setup is no longer in your Playbook.</Text>
        <Button title="Back to Playbook" onPress={() => router.replace('/playbook')} />
      </Screen>
    );
  }
  const triggers = resultsByTrigger(journal, setup);
  const largest = Math.max(...triggers.map((t) => Math.abs(t.netR ?? 0)), 1);
  const setupTrades = tradesWithSetup(journal, setup.id).length;
  const triggerTagged = triggers.some((t) => t.trades > 0);

  const editSetup = () => router.push({ pathname: '/playbook-edit', params: { setup: setup.id } });

  return (
    <Screen>
      {/* Edit at the top of the screen, in the header (2026-11-12). */}
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${setup.name}`}
              onPress={editSetup}
              style={styles.editButton}
            >
              <Pencil size={18} strokeWidth={2} color={colors.onAccent} />
            </Pressable>
          ),
        }}
      />
      <Text style={text.display}>{setup.name}</Text>
      {setup.summary ? <Text style={text.secondary}>{setup.summary}</Text> : null}

      <Card style={styles.card}>
        <Step number={1} title="Timeframes">
          <Tags values={setup.timeframes} empty="No timeframes yet." />
        </Step>
        <Step number={2} title="Entry trigger">
          <Text style={text.caption}>At least one of these</Text>
          <Tags values={setup.triggers} empty="No triggers yet." />
        </Step>
        <Step number={3} title="Confirmation">
          <Tags values={setup.confirmations} empty="No confirmations yet." />
        </Step>
        <Step number={4} title="Order placement">
          <OrderPicture entry={setup.entry} stop={setup.stop} targetR={setup.targetR} />
        </Step>
        <Step number={5} title="Trade management" last>
          {setup.management.length === 0 ? (
            <Text style={text.caption}>No management rules yet.</Text>
          ) : (
            setup.management.map((line) => (
              <Text key={line} style={text.body}>
                · {line}
              </Text>
            ))
          )}
        </Step>
      </Card>

      <Card style={styles.card}>
        <Text style={text.label}>RESULTS BY TRIGGER</Text>
        {setupTrades === 0 ? (
          <Text style={text.secondary}>
            No trades with this setup yet. Choose it in Add trade, with the triggers you saw.
          </Text>
        ) : !triggerTagged ? (
          <Text style={text.secondary}>
            {setupTrades} {setupTrades === 1 ? 'trade uses' : 'trades use'} this setup, but none has
            a trigger recorded. Tick the triggers you saw when you add or edit a trade.
          </Text>
        ) : (
          <>
            {triggers.map((t) => (
              <View key={t.trigger} style={styles.trigger}>
                <View style={styles.rowBetween}>
                  <Text style={[text.body, styles.grow]}>{t.trigger}</Text>
                  <Text style={text.caption}>
                    {t.trades} {t.trades === 1 ? 'trade' : 'trades'} ·{' '}
                    <Text style={{ color: resultColor(t.netR) }}>{formatR(t.netR)}</Text>
                  </Text>
                </View>
                <Bar
                  fraction={Math.abs(t.netR ?? 0) / largest}
                  color={(t.netR ?? 0) < 0 ? colors.negative : colors.accent}
                />
              </View>
            ))}
            <Text style={text.caption}>
              A trade with two triggers counts for both, so compare the rows; don’t add them up.
            </Text>
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  grow: { flex: 1, minWidth: 0 },
  trigger: { gap: spacing.xs },
  // DESIGN.md: touch targets are at least 44×44.
  editButton: {
    width: 44,
    height: 44,
    marginRight: spacing.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
});
