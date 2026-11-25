import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChipPicker } from '../components/ChipPicker';
import { TagPicker } from '../components/PlaybookParts';
import { ScreenshotPicker } from '../components/Screenshots';
import { SavedDataNotice } from '../components/SavedDataNotice';
import { SegmentedControl } from '../components/SegmentedControl';
import { Button, Card, Screen } from '../components/ui';
import { useTrades } from '../data/TradesContext';
import { currencySymbol, defaultAccountId } from '../data/accounts';
import {
  EMOTION_INFLUENCE_LABELS,
  chooseSetup,
  draftFromEntry,
  entryFromDraft,
  validDate,
  type TradeDraft,
} from '../data/journal';
import {
  ADHERENCE_LABELS,
  adherenceOf,
  ruleOnDate,
  type AdherenceStatus,
} from '../review/adherence';
import { setupById } from '../review/playbook';
import { NO_MISTAKE, type OptionField } from '../stats/options';
import { localToday } from '../stats/performance';
import { colors, formatR, radius, spacing, text } from '../theme';

export default function TradeEntryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const {
    journal,
    rules,
    adherence,
    saveEntry,
    busy,
    blocked,
    fieldOptions,
    setup,
    accounts,
    addFieldOption,
    removeFieldOption,
  } = useTrades();
  const existing = journal.find((e) => e.id === id);
  const [draft, setDraft] = useState<TradeDraft>(() =>
    draftFromEntry(existing, localToday(), defaultAccountId(accounts, journal)),
  );
  const account = accounts.find((a) => a.id === draft.accountId);
  const [entryId] = useState(
    () => id ?? `journal-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
  );
  const [problem, setProblem] = useState<string | null>(null);
  // The rule that applied on the trade's date, if any; follows date changes.
  const ruleThatDay = validDate(draft.date) ? ruleOnDate(rules, draft.date) : null;
  const [answers, setAnswers] = useState<Record<string, AdherenceStatus | null>>({});
  const ruleAnswer = ruleThatDay
    ? ruleThatDay.id in answers
      ? answers[ruleThatDay.id]
      : adherenceOf(adherence, ruleThatDay.id, entryId)
    : null;
  const setRuleAnswer = (status: AdherenceStatus | null) =>
    ruleThatDay && setAnswers((a) => ({ ...a, [ruleThatDay.id]: status }));
  const change = <K extends keyof TradeDraft>(key: K, value: TradeDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  async function save() {
    try {
      const entry = entryFromDraft(draft, entryId, existing);
      const answer = ruleThatDay ? { ruleId: ruleThatDay.id, status: ruleAnswer } : undefined;
      // Back to wherever the trade was opened from (Journal, Home or a weekly
      // review in progress); the Journal when opened from a direct link.
      if (await saveEntry(entry, answer)) {
        if (router.canGoBack()) router.back();
        else router.replace('/trades');
      } else
        setProblem(
          'This trade was not saved. Your form is unchanged; check the storage message above and try again.',
        );
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }
  if (id && !existing)
    return (
      <Screen>
        <Text style={text.heading}>This journal entry could not be found.</Text>
        <Button title="Back to Journal" onPress={() => router.replace('/trades')} />
      </Screen>
    );
  // Props for one of the trader's own lists (decision 20).
  const listProps = (field: OptionField) => ({
    options: fieldOptions[field],
    onAdd: (value: string) => addFieldOption(field, value),
    onRemove: (value: string) => void removeFieldOption(field, value),
  });
  const single = (value: string) => (value ? [value] : []);

  return (
    <Screen>
      <Text style={text.display}>{existing ? 'Edit trade' : 'Add trade'}</Text>
      <SavedDataNotice />

      <Card style={styles.card}>
        <TagPicker
          label="Account"
          options={accounts.map((a) => a.id)}
          selected={single(draft.accountId)}
          onChange={(values) => values[0] && change('accountId', values[0])}
          display={(accountId) => accounts.find((a) => a.id === accountId)?.name ?? accountId}
        />
        <ChipPicker
          label="Pair"
          {...listProps('pair')}
          selected={single(draft.pair)}
          onChange={(values) => change('pair', values[0] ?? '')}
          newPlaceholder="e.g. EURUSD"
        />
        <Choice
          label="Direction"
          options={[
            ['long', 'Long'],
            ['short', 'Short'],
          ]}
          unknownLabel="Unknown"
          value={draft.direction}
          onChange={(v) => change('direction', v)}
        />
        <ChipPicker
          label="Result (R)"
          {...listProps('result')}
          selected={single(draft.result.trim())}
          onChange={(values) => change('result', values[0] ?? '')}
          display={(value) => formatR(Number(value))}
          newPlaceholder="e.g. 3 or -1"
        />
        <OtherResult value={draft.result} onChange={(v) => change('result', v)} />
        <Field
          label={`Amount${account ? ` in ${currencySymbol(account.currency)}` : ''} (optional)`}
          value={draft.amount}
          onChange={(v) => change('amount', v)}
          placeholder="e.g. 120 or -45.50"
        />
        <ChipPicker
          label="Session"
          {...listProps('session')}
          selected={single(draft.session ?? '')}
          onChange={(values) => change('session', values[0] ?? null)}
          newPlaceholder="e.g. London"
        />
        <Field
          label="Date"
          value={draft.date}
          onChange={(v) => change('date', v)}
          placeholder="YYYY-MM-DD"
        />
      </Card>

      <Card style={styles.card}>
        <PlaybookTags draft={draft} change={change} setDraft={setDraft} />
        {/* The old free "Setup" list is gone (2026-11-14): new trades use the
            Playbook setup above. Setups on older and imported trades are kept. */}
        {/* The extra (ICT) fields, for the example start (decision 31). Hidden
            fields keep their values on trades. */}
        {setup.extraFields && (
          <>
            <ChipPicker
              label="Key level"
              {...listProps('keyLevel')}
              selected={single(draft.keyLevel)}
              onChange={(values) => change('keyLevel', values[0] ?? '')}
            />
            <ChipPicker
              label="HTF DOL"
              multiple
              {...listProps('htfDol')}
              selected={draft.htfDol}
              onChange={(values) => change('htfDol', values)}
            />
            <ChipPicker
              label="Entry type"
              {...listProps('entryType')}
              selected={single(draft.entryType)}
              onChange={(values) => change('entryType', values[0] ?? '')}
            />
          </>
        )}
      </Card>

      <Card style={styles.card}>
        <ScreenshotPicker ids={draft.screenshots} onChange={(ids) => change('screenshots', ids)} />
      </Card>

      <Card style={styles.card}>
        {setup.extraFields && (
          <>
            <YesNo
              label="Followed HTF bias?"
              value={draft.followedHtfBias}
              onChange={(v) => change('followedHtfBias', v)}
            />
            <YesNo label="Model?" value={draft.model} onChange={(v) => change('model', v)} />
            <YesNo label="SMT?" value={draft.smt} onChange={(v) => change('smt', v)} />
          </>
        )}
        <YesNo
          label="Followed your plan?"
          value={draft.processWin}
          onChange={(v) => change('processWin', v)}
        />
        <ChipPicker
          label="Mistakes"
          multiple
          {...listProps('mistake')}
          fixed={[NO_MISTAKE]}
          selected={mistakeChips(draft.mistakes)}
          onChange={(values) => change('mistakes', mistakesFromChips(values, draft.mistakes))}
        />
        <Text style={text.caption}>
          Nothing chosen = not recorded; &quot;None&quot; = no mistake.
        </Text>
      </Card>

      {ruleThatDay && (
        <Card style={styles.card}>
          <Text style={text.label}>THIS WEEK&apos;S RULE</Text>
          <Text style={text.secondary}>
            When {ruleThatDay.trigger}, I will {ruleThatDay.action}.
          </Text>
          <Choice
            label="Did this trade follow the rule?"
            options={toOptions(ADHERENCE_LABELS)}
            unknownLabel="Not assessed"
            value={ruleAnswer}
            onChange={setRuleAnswer}
          />
        </Card>
      )}

      <Card style={styles.card}>
        <Field
          label="Emotions"
          value={draft.emotions}
          onChange={(v) => change('emotions', v)}
          placeholder="e.g. Impatient before London open"
        />
        <Choice
          label="Did emotion affect your decision?"
          options={toOptions(EMOTION_INFLUENCE_LABELS)}
          unknownLabel="Not assessed"
          value={draft.emotionInfluence}
          onChange={(v) => change('emotionInfluence', v)}
        />
        {draft.emotionInfluence !== null && (
          <Field
            label="How?"
            value={draft.emotionNote}
            onChange={(v) => change('emotionNote', v)}
            placeholder="e.g. Entered before confirmation after missing the last move"
            multiline
          />
        )}
        <Field
          label="Reflection"
          value={draft.reflection}
          onChange={(v) => change('reflection', v)}
          placeholder="What did you notice? (optional)"
          multiline
        />
      </Card>

      {problem && (
        <Text accessibilityRole="alert" style={{ ...text.body, color: colors.negative }}>
          {problem}
        </Text>
      )}
      <Button
        title={busy ? 'Saving…' : 'Save trade'}
        disabled={busy || blocked}
        onPress={() => void save()}
      />
      <Button title="Cancel" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

// A one-off result that isn't worth a button (e.g. +1.37R); blank = unknown.
// The Playbook setup (decision 25), then its triggers and confirmations.
function PlaybookTags({
  draft,
  change,
  setDraft,
}: {
  draft: TradeDraft;
  change: <K extends keyof TradeDraft>(key: K, value: TradeDraft[K]) => void;
  setDraft: (update: (draft: TradeDraft) => TradeDraft) => void;
}) {
  const { playbook } = useTrades();
  const setup = setupById(playbook, draft.playbookSetupId);
  const ids = playbook.setups.map((s) => s.id);
  if (ids.length === 0 && draft.playbookSetupId === null) return null;
  return (
    <>
      <TagPicker
        label="Playbook setup"
        options={ids}
        selected={draft.playbookSetupId === null ? [] : [draft.playbookSetupId]}
        onChange={(values) => setDraft((d) => chooseSetup(d, values[0] ?? null))}
        display={(id) => setupById(playbook, id)?.name ?? 'Removed setup'}
      />
      {draft.playbookSetupId !== null && (
        <>
          <TagPicker
            label="Trigger"
            multiple
            options={setup?.triggers ?? []}
            selected={draft.triggers}
            onChange={(values) => change('triggers', values)}
          />
          <TagPicker
            label="Confirmation"
            multiple
            options={setup?.confirmations ?? []}
            selected={draft.confirmations}
            onChange={(values) => change('confirmations', values)}
          />
        </>
      )}
    </>
  );
}

function OtherResult({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} hitSlop={8}>
        <Text style={text.caption}>Type a different result ›</Text>
      </Pressable>
    );
  }
  return (
    <Field label="Result in R" value={value} onChange={onChange} placeholder="e.g. +1.5 or -0.5" />
  );
}

// Mistakes as chips: "None" (no mistake) is a fixed chip; no chip = not recorded.
function mistakeChips(mistakes: string[] | null): string[] {
  if (mistakes === null) return [];
  return mistakes.length === 0 ? [NO_MISTAKE] : mistakes;
}

function mistakesFromChips(chips: string[], before: string[] | null): string[] | null {
  const pickedNone = chips.includes(NO_MISTAKE) && !mistakeChips(before).includes(NO_MISTAKE);
  if (pickedNone) return [];
  const types = chips.filter((chip) => chip !== NO_MISTAKE);
  return types.length ? types : null;
}

// Yes / No / Unknown for one question; unknown is never read as "no".
function YesNo({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
}) {
  return (
    <Choice
      label={label}
      options={[
        ['yes', 'Yes'],
        ['no', 'No'],
      ]}
      unknownLabel="Unknown"
      value={value === null ? null : value ? 'yes' : 'no'}
      onChange={(v) => onChange(v === null ? null : v === 'yes')}
    />
  );
}

const UNKNOWN = 'unknown';

// A labelled segmented control with an explicit "unknown" option, so a missing
// answer is chosen deliberately instead of defaulting to "no".
function Choice<T extends string>({
  label,
  options,
  unknownLabel,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  unknownLabel: string;
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <SegmentedControl<T | typeof UNKNOWN>
        options={[
          ...options.map(([optionValue, optionLabel]) => ({
            value: optionValue,
            label: optionLabel,
          })),
          { value: UNKNOWN, label: unknownLabel },
        ]}
        value={value ?? UNKNOWN}
        onChange={(v) => onChange(v === UNKNOWN ? null : (v as T))}
      />
    </View>
  );
}

function toOptions<T extends string>(labels: Record<T, string>): (readonly [T, string])[] {
  return (Object.keys(labels) as T[]).map((key) => [key, labels[key]] as const);
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  input: {
    ...text.body,
    backgroundColor: colors.chip,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    minHeight: 50,
  },
  multiline: { minHeight: 120, textAlignVertical: 'top' },
});
