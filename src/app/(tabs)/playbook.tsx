// The Playbook tab (PRODUCT.md decisions 25–27), in three pages so nothing
// needs a long scroll: Today (the routine: bias steps per pair, context
// shared), Setup (each setup with its results and the steps in order) and
// Rules (non-negotiables, risk and daily limits, sessions and key times).
// Editing opens /playbook-edit or Settings; a setup opens /playbook-setup.
import { router } from 'expo-router';
import { Check, ChevronRight, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StepNumber } from '../../components/PlaybookParts';
import { SegmentedControl } from '../../components/SegmentedControl';
import { SavedDataNotice } from '../../components/SavedDataNotice';
import { TodayRoutine } from '../../components/TodayRoutine';
import { Button, Card, Screen } from '../../components/ui';
import { useTrades } from '../../data/TradesContext';
import { isUntouchedExampleRules, isUntouchedExampleSetup } from '../../data/onboarding';
import { setupResults, type PlaybookSetup } from '../../review/playbook';
import {
  colors,
  fonts,
  formatPercent,
  formatR,
  radius,
  resultColor,
  spacing,
  text,
} from '../../theme';

type Page = 'today' | 'setup' | 'rules';
const PAGES: { value: Page; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'setup', label: 'Setup' },
  { value: 'rules', label: 'Rules' },
];

export default function PlaybookScreen() {
  const { playbook } = useTrades();
  const [page, setPage] = useState<Page>('today');
  const [only] = playbook.setups.length === 1 ? playbook.setups : [];
  return (
    <Screen>
      <SavedDataNotice />
      <SegmentedControl options={PAGES} value={page} onChange={setPage} />
      {page === 'today' && <TodayRoutine />}
      {page === 'setup' && (
        <>
          {playbook.setups.map((setup) => (
            <SetupCard key={setup.id} setup={setup} />
          ))}
          {playbook.setups.length === 0 ? (
            <EmptyPage
              title="No setups yet"
              text="Write down how you trade: when a setup is valid, your triggers, entry, stop and target. Tag trades with it to see which setup works."
              action="Add your first setup"
              onPress={() => router.push({ pathname: '/playbook-edit', params: { setup: 'new' } })}
            />
          ) : (
            <Routine only={only ?? null} onToday={() => setPage('today')} />
          )}
          {playbook.setups.length > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/playbook-edit', params: { setup: 'new' } })}
              style={styles.addSetup}
            >
              <Text style={styles.addSetupText}>+ Add another setup</Text>
            </Pressable>
          )}
        </>
      )}
      {page === 'rules' && (
        <>
          <Rules />
          <Risk />
          <Sessions />
        </>
      )}
    </Screen>
  );
}

// A setup at a glance, with its real results; tap for its page.
function SetupCard({ setup }: { setup: PlaybookSetup }) {
  const { journal, appData } = useTrades();
  const example = isUntouchedExampleSetup(appData, setup.id);
  const results = setupResults(journal, setup.id);
  const open = () => router.push({ pathname: '/playbook-setup', params: { id: setup.id } });
  // Edit and Open are separate buttons; a button may not contain another one.
  return (
    <Card glow style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.actions}>
          <Text style={text.label}>SETUP</Text>
          {example && <ExampleBadge />}
        </View>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${setup.name}`}
            onPress={() => router.push({ pathname: '/playbook-edit', params: { setup: setup.id } })}
            hitSlop={12}
          >
            <Text style={styles.editLink}>Edit</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${setup.name}`}
            onPress={open}
            hitSlop={12}
          >
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${setup.name} details`}
        onPress={open}
        style={styles.card}
      >
        <Text style={text.title}>{setup.name}</Text>
        {setup.summary ? <Text style={text.secondary}>{setup.summary}</Text> : null}
        <View style={styles.stats}>
          <Stat value={String(results.trades)} label="TRADES" />
          <Stat value={formatPercent(results.planKept)} label="PLAN KEPT" />
          <Stat
            value={formatR(results.averageR)}
            label="PER TRADE"
            color={resultColor(results.averageR)}
          />
        </View>
        {results.trades === 0 && (
          <Text style={text.caption}>Tag trades with this setup in Add trade to see results.</Text>
        )}
      </Pressable>
    </Card>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// "How you trade, in order": bias and context are ticked on the Today page;
// the execution steps open the setup (with one setup) or point to the setups above.
function Routine({ only, onToday }: { only: PlaybookSetup | null; onToday: () => void }) {
  const open = only
    ? () => router.push({ pathname: '/playbook-setup', params: { id: only.id } })
    : undefined;
  const steps = only
    ? [
        { title: 'Entry trigger', detail: list(only.triggers, 'No triggers yet') },
        { title: 'Confirmation', detail: list(only.confirmations, 'No confirmations yet') },
        {
          title: 'Order and management',
          detail: `Entry at ${only.entry || '?'}, SL at ${only.stop || '?'}${only.targetR ? `, TP ${only.targetR}R` : ''}`,
        },
      ]
    : [{ title: 'Execution', detail: 'Follow the steps of the setup you trade (above).' }];
  return (
    <Card style={styles.card}>
      <Text style={text.label}>HOW YOU TRADE, IN ORDER</Text>
      <RoutineRow
        number={1}
        title="Directional bias"
        detail="Monthly → Weekly → Daily → final bias"
        onToday={onToday}
      />
      <RoutineRow
        number={2}
        title="Context"
        detail="4-day rule, news, Asia, range, alerts"
        onToday={onToday}
      />
      {steps.map((step, i) => (
        <RoutineRow
          key={step.title}
          number={i + 3}
          title={step.title}
          detail={step.detail}
          onPress={open}
        />
      ))}
    </Card>
  );
}

function RoutineRow({
  number,
  title,
  detail,
  onToday,
  onPress,
}: {
  number: number;
  title: string;
  detail: string;
  onToday?: () => void; // ticked on the Today page: tapping goes there
  onPress?: () => void;
}) {
  const press = onToday ?? onPress;
  return (
    <Pressable
      accessibilityRole={press ? 'button' : undefined}
      onPress={press}
      disabled={!press}
      style={[styles.routineRow, number > 1 && styles.divider]}
    >
      <StepNumber value={number} dashed={onToday !== undefined} />
      <View style={styles.grow}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={text.caption}>{detail}</Text>
      </View>
      {onToday ? (
        <Text style={styles.pill}>ON TODAY</Text>
      ) : onPress ? (
        <ChevronRight size={18} color={colors.textMuted} />
      ) : null}
    </Pressable>
  );
}

function Rules() {
  const { playbook, appData } = useTrades();
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <View style={styles.actions}>
          <Text style={text.label}>NON-NEGOTIABLES</Text>
          {isUntouchedExampleRules(appData) && <ExampleBadge />}
        </View>
        <EditLink />
      </View>
      {playbook.rules.length === 0 && (
        <Text style={text.secondary}>
          No rules yet. Add the rules you never break, like “Never move the stop loss”.
        </Text>
      )}
      {playbook.rules.map((rule, i) => (
        <View key={`${rule.text}-${i}`} style={[styles.ruleRow, i > 0 && styles.divider]}>
          <View style={[styles.mark, rule.kind === 'do' ? styles.markDo : styles.markDont]}>
            {rule.kind === 'do' ? (
              <Check size={14} strokeWidth={3} color={colors.positive} />
            ) : (
              <X size={14} strokeWidth={3} color={colors.negative} />
            )}
          </View>
          <Text style={[text.body, styles.grow]}>{rule.text}</Text>
        </View>
      ))}
    </Card>
  );
}

function Risk() {
  const { playbook } = useTrades();
  const { maxTrades, dailyStopR } = playbook.limits;
  const limits = [
    maxTrades !== null && `Max ${maxTrades} ${maxTrades === 1 ? 'trade' : 'trades'} a day`,
    dailyStopR !== null && `stop at ${formatR(-dailyStopR)}`,
  ].filter(Boolean);
  if (playbook.risk.length === 0 && limits.length === 0) return null;
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>RISK AND DAILY LIMITS</Text>
        <EditLink />
      </View>
      {limits.length > 0 && <Text style={text.body}>{limits.join(' · ')}</Text>}
      <View style={styles.stats}>
        {playbook.risk.map((line, i) => (
          <View key={`${line.value}-${i}`} style={styles.riskTile}>
            <Text style={styles.riskValue}>{line.value}</Text>
            <Text style={text.caption}>{line.label}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

// Sessions and key times as saved (New York time); Home shows them in the
// device's own time.
function Sessions() {
  const { playbook } = useTrades();
  const { sessions, keyTimes } = playbook;
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>SESSIONS AND KEY TIMES · NY TIME</Text>
        <EditLink />
      </View>
      {sessions.length === 0 && keyTimes.length === 0 && (
        <Text style={text.secondary}>No sessions or key times yet.</Text>
      )}
      {[...sessions, ...keyTimes].map((w, i) => (
        <View key={`${w.name}-${w.start}-${i}`} style={[styles.timeRow, i > 0 && styles.divider]}>
          <Text style={[text.body, styles.grow]}>{w.name}</Text>
          <Text style={text.caption}>
            {w.start}–{w.end}
            {i >= sessions.length ? ' · key time' : ''}
          </Text>
        </View>
      ))}
    </Card>
  );
}

// Marks an item the example start filled in, until it is edited (decision 31).
function ExampleBadge() {
  return <Text style={styles.badge}>EXAMPLE</Text>;
}

// A page with nothing yet: what belongs here, and one button to add it.
function EmptyPage({
  title,
  text: explanation,
  action,
  onPress,
}: {
  title: string;
  text: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <Card style={styles.card}>
      <Text style={text.heading}>{title}</Text>
      <Text style={text.secondary}>{explanation}</Text>
      <Button title={action} onPress={onPress} />
    </Card>
  );
}

function EditLink() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Edit rules, risk and limits"
      onPress={() => router.push('/playbook-edit')}
      hitSlop={12}
    >
      <Text style={styles.editLink}>Edit</Text>
    </Pressable>
  );
}

function list(values: string[], empty: string): string {
  return values.length ? values.join(', ') : empty;
}

const styles = StyleSheet.create({
  badge: {
    fontFamily: fonts.extrabold,
    fontSize: 9,
    letterSpacing: 0.6,
    color: colors.caution,
    borderWidth: 1,
    borderColor: colors.caution,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  card: { gap: spacing.md },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  grow: { flex: 1, minWidth: 0 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: {
    flexGrow: 1,
    flexBasis: 80,
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
  },
  statValue: { fontFamily: fonts.extrabold, fontSize: 18, color: colors.text },
  statLabel: { ...text.label, fontSize: 10 },
  routineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 52,
  },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  pill: {
    ...text.label,
    fontSize: 9,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  mark: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  markDo: { backgroundColor: colors.positiveTint },
  markDont: { backgroundColor: colors.negativeTint },
  riskTile: {
    flexGrow: 1,
    flexBasis: 120,
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
  },
  riskValue: { fontFamily: fonts.extrabold, fontSize: 24, color: colors.text },
  editLink: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
  addSetup: {
    minHeight: 52,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  addSetupText: { fontFamily: fonts.bold, fontSize: 14, color: colors.textMuted },
});
