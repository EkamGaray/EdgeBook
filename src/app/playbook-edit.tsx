// Editing the Playbook (PRODUCT.md decision 25). With ?setup=<id> it edits
// that setup, with ?setup=new it adds one, and without it edits the rules for
// every trade and the risk per trade. All checks live in src/review/playbook.ts.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FormField } from '../components/FormField';
import { LinesEditor } from '../components/PlaybookParts';
import { SavedDataNotice } from '../components/SavedDataNotice';
import { Button, Card, Screen } from '../components/ui';
import { useTrades } from '../data/TradesContext';
import {
  emptySetup,
  parseTargetR,
  removeSetup,
  saveDayPlan,
  saveRulesAndRisk,
  saveSetup,
  setupById,
  type PlaybookRule,
  type PlaybookSetup,
  type RiskLine,
} from '../review/playbook';
import { parseDailyStop, parseMaxTrades } from '../review/limits';
import type { TimeWindow } from '../review/sessions';
import { colors, fonts, radius, spacing, text } from '../theme';

export default function PlaybookEditScreen() {
  const { setup } = useLocalSearchParams<{ setup?: string }>();
  return setup ? <SetupEditor id={setup} /> : <RulesEditor />;
}

function SetupEditor({ id }: { id: string }) {
  const { playbook, savePlaybook, busy, blocked } = useTrades();
  const existing = id === 'new' ? null : setupById(playbook, id);
  const [draft, setDraft] = useState<PlaybookSetup>(
    () => existing ?? emptySetup(`setup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
  );
  const [target, setTarget] = useState(existing?.targetR?.toString() ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const change = <K extends keyof PlaybookSetup>(key: K, value: PlaybookSetup[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setProblem(null);
  };

  if (id !== 'new' && !existing) {
    return (
      <Screen>
        <Text style={text.heading}>This setup is no longer in your Playbook.</Text>
        <Button title="Back to Playbook" onPress={() => router.replace('/playbook')} />
      </Screen>
    );
  }

  async function save() {
    try {
      const next = saveSetup(playbook, { ...draft, targetR: parseTargetR(target) });
      if (await savePlaybook(next)) router.back();
      else setProblem('The setup was not saved. Your changes are still here; try again.');
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
    }
  }

  async function remove() {
    if (await savePlaybook(removeSetup(playbook, draft.id))) router.replace('/playbook');
  }

  return (
    <Screen>
      <Text style={text.display}>{existing ? 'Edit setup' : 'New setup'}</Text>
      <SavedDataNotice />
      <Card style={styles.card}>
        <FormField
          label="Name"
          value={draft.name}
          onChange={(v) => change('name', v)}
          placeholder="e.g. 4H CRT → 15M OB"
        />
        <FormField
          label="Summary (optional)"
          value={draft.summary}
          onChange={(v) => change('summary', v)}
          placeholder="One line about the setup"
          multiline="short"
        />
        <LinesEditor
          label="Timeframes"
          lines={draft.timeframes}
          onChange={(v) => change('timeframes', v)}
          placeholder="e.g. 4H · context"
        />
      </Card>
      <Card style={styles.card}>
        <LinesEditor
          label="Entry triggers"
          lines={draft.triggers}
          onChange={(v) => change('triggers', v)}
          placeholder="e.g. Liquidity purge"
        />
        <LinesEditor
          label="Confirmations"
          lines={draft.confirmations}
          onChange={(v) => change('confirmations', v)}
          placeholder="e.g. Order block forms"
        />
      </Card>
      <Card style={styles.card}>
        <FormField
          label="Entry at"
          value={draft.entry}
          onChange={(v) => change('entry', v)}
          placeholder="e.g. OB open"
        />
        <FormField
          label="Stop loss at"
          value={draft.stop}
          onChange={(v) => change('stop', v)}
          placeholder="e.g. OB low / high"
        />
        <FormField
          label="Target in R (optional)"
          value={target}
          onChange={(v) => {
            setTarget(v);
            setProblem(null);
          }}
          placeholder="e.g. 3"
        />
        <LinesEditor
          label="Trade management"
          lines={draft.management}
          onChange={(v) => change('management', v)}
          placeholder="e.g. Never move SL"
        />
      </Card>
      {problem && (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
      <Button title="Save setup" onPress={() => void save()} disabled={busy || blocked} />
      {existing &&
        (confirmingRemove ? (
          <Card style={styles.card}>
            <Text style={text.body}>
              Remove “{existing.name}”? Trades tagged with it keep their tags but show “Removed
              setup”.
            </Text>
            <Button title="Remove setup" onPress={() => void remove()} disabled={busy || blocked} />
            <Button
              title="Keep it"
              variant="secondary"
              onPress={() => setConfirmingRemove(false)}
            />
          </Card>
        ) : (
          <Button
            title="Remove this setup"
            variant="secondary"
            onPress={() => setConfirmingRemove(true)}
          />
        ))}
    </Screen>
  );
}

function RulesEditor() {
  const { playbook, savePlaybook, busy, blocked } = useTrades();
  const [rules, setRules] = useState<PlaybookRule[]>(playbook.rules);
  const [risk, setRisk] = useState<RiskLine[]>(playbook.risk);
  const [maxTrades, setMaxTrades] = useState(playbook.limits.maxTrades?.toString() ?? '');
  const [dailyStop, setDailyStop] = useState(playbook.limits.dailyStopR?.toString() ?? '');
  const [sessions, setSessions] = useState<TimeWindow[]>(playbook.sessions);
  const [keyTimes, setKeyTimes] = useState<TimeWindow[]>(playbook.keyTimes);
  const [problem, setProblem] = useState<string | null>(null);

  async function save() {
    try {
      const limits = {
        maxTrades: parseMaxTrades(maxTrades),
        dailyStopR: parseDailyStop(dailyStop),
      };
      const next = saveDayPlan(saveRulesAndRisk(playbook, rules, risk), limits, sessions, keyTimes);
      if (await savePlaybook(next)) router.back();
      else setProblem('Your rules were not saved. Your changes are still here; try again.');
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
    }
  }

  return (
    <Screen>
      <Text style={text.display}>Rules, risk and limits</Text>
      <SavedDataNotice />
      <Card style={styles.card}>
        <Text style={text.label}>NON-NEGOTIABLES</Text>
        <Text style={text.caption}>✓ is something you always do, ✕ something you never do.</Text>
        {rules.map((rule, i) => (
          <View key={i} style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                rule.kind === 'do' ? 'Always (tap for never)' : 'Never (tap for always)'
              }
              onPress={() =>
                setRules(
                  rules.map((r, j) =>
                    j === i ? { ...r, kind: r.kind === 'do' ? 'dont' : 'do' } : r,
                  ),
                )
              }
              style={[styles.kind, rule.kind === 'do' ? styles.kindDo : styles.kindDont]}
            >
              <Text style={rule.kind === 'do' ? styles.kindDoText : styles.kindDontText}>
                {rule.kind === 'do' ? '✓' : '✕'}
              </Text>
            </Pressable>
            <TextInput
              accessibilityLabel={`Rule ${i + 1}`}
              value={rule.text}
              onChangeText={(v) => setRules(rules.map((r, j) => (j === i ? { ...r, text: v } : r)))}
              style={styles.input}
            />
            <RemoveButton
              label={rule.text}
              onPress={() => setRules(rules.filter((_, j) => j !== i))}
            />
          </View>
        ))}
        <Button
          title="Add a rule"
          variant="secondary"
          onPress={() => setRules([...rules, { text: '', kind: 'dont' }])}
        />
      </Card>
      <Card style={styles.card}>
        <Text style={text.label}>RISK PER TRADE</Text>
        {risk.map((line, i) => (
          <View key={i} style={styles.row}>
            <TextInput
              accessibilityLabel={`Risk ${i + 1}`}
              value={line.value}
              onChangeText={(v) => setRisk(risk.map((r, j) => (j === i ? { ...r, value: v } : r)))}
              placeholder="0.5%"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, styles.riskValue]}
            />
            <TextInput
              accessibilityLabel={`Risk ${i + 1} applies to`}
              value={line.label}
              onChangeText={(v) => setRisk(risk.map((r, j) => (j === i ? { ...r, label: v } : r)))}
              placeholder="Prop firm · fixed"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <RemoveButton
              label={line.value}
              onPress={() => setRisk(risk.filter((_, j) => j !== i))}
            />
          </View>
        ))}
        <Button
          title="Add a risk line"
          variant="secondary"
          onPress={() => setRisk([...risk, { value: '', label: '' }])}
        />
      </Card>
      <Card style={styles.card}>
        <Text style={text.label}>DAILY LIMITS · ALL PAIRS</Text>
        <FormField
          label="Most trades a day (empty = no limit)"
          value={maxTrades}
          onChange={setMaxTrades}
          placeholder="e.g. 2"
        />
        <FormField
          label="Daily stop in R (empty = none)"
          value={dailyStop}
          onChange={setDailyStop}
          placeholder="e.g. 2 for −2R"
        />
      </Card>
      <WindowsEditor
        title="SESSIONS"
        windows={sessions}
        onChange={setSessions}
        addLabel="Add a session"
      />
      <WindowsEditor
        title="KEY TIMES (MACROS, NEWS…)"
        windows={keyTimes}
        onChange={setKeyTimes}
        addLabel="Add a key time"
      />
      {problem && (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
      <Button title="Save" onPress={() => void save()} disabled={busy || blocked} />
    </Screen>
  );
}

// Named time windows in New York time (sessions, key times).
function WindowsEditor({
  title,
  windows,
  onChange,
  addLabel,
}: {
  title: string;
  windows: TimeWindow[];
  onChange: (windows: TimeWindow[]) => void;
  addLabel: string;
}) {
  const update = (i: number, fields: Partial<TimeWindow>) =>
    onChange(windows.map((w, j) => (j === i ? { ...w, ...fields } : w)));
  return (
    <Card style={styles.card}>
      <Text style={text.label}>{title} · NEW YORK TIME</Text>
      <Text style={text.caption}>Home shows them in your own time.</Text>
      {windows.map((w, i) => (
        <View key={i} style={styles.row}>
          <TextInput
            accessibilityLabel={`${title} ${i + 1} name`}
            value={w.name}
            onChangeText={(v) => update(i, { name: v })}
            placeholder="Name"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          <TextInput
            accessibilityLabel={`${title} ${i + 1} start`}
            value={w.start}
            onChangeText={(v) => update(i, { start: v })}
            placeholder="02:00"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.time]}
          />
          <TextInput
            accessibilityLabel={`${title} ${i + 1} end`}
            value={w.end}
            onChangeText={(v) => update(i, { end: v })}
            placeholder="05:00"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.time]}
          />
          <RemoveButton
            label={w.name}
            onPress={() => onChange(windows.filter((_, j) => j !== i))}
          />
        </View>
      ))}
      <Button
        title={addLabel}
        variant="secondary"
        onPress={() => onChange([...windows, { name: '', start: '', end: '' }])}
      />
    </Card>
  );
}

function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${label || 'empty line'}`}
      onPress={onPress}
      hitSlop={8}
      style={styles.remove}
    >
      <Text style={styles.kindDontText}>✕</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    ...text.body,
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  riskValue: { flex: 0, width: 76 },
  time: { flex: 0, width: 68, paddingHorizontal: spacing.sm },
  kind: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kindDo: { backgroundColor: colors.positiveTint },
  kindDont: { backgroundColor: colors.negativeTint },
  kindDoText: { fontFamily: fonts.extrabold, color: colors.positive },
  kindDontText: { fontFamily: fonts.extrabold, color: colors.negative },
  remove: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.chip,
  },
  problem: { ...text.body, color: colors.negative },
});
