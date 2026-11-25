// Settings → Weekly audit questions (PRODUCT.md decision 21): the trader's
// own Yes/No questions for the weekly review, each with its good answer
// ("Moved my SL?" is good when No). Saved reviews keep their answers.
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useTrades } from '../data/TradesContext';
import {
  addQuestion,
  removeQuestion,
  renameQuestion,
  setGoodAnswer,
  type AuditQuestion,
} from '../review/audit';
import { MAX_ITEM_LENGTH } from '../review/checklist';
import { colors, radius, spacing, text } from '../theme';
import { SegmentedControl } from './SegmentedControl';
import { Button, Card } from './ui';

const GOOD_OPTIONS = [
  { value: 'yes' as const, label: 'Good = Yes' },
  { value: 'no' as const, label: 'Good = No' },
];

export function AuditEditor() {
  const { auditQuestions, saveAuditQuestions, blocked, busy } = useTrades();
  const [newLabel, setNewLabel] = useState('');
  const [newGood, setNewGood] = useState<'yes' | 'no'>('yes');
  const [problem, setProblem] = useState<string | null>(null);
  const disabled = blocked || busy;

  // Applies one edit; a refused label shows its message instead of saving.
  async function apply(edit: () => AuditQuestion[]): Promise<boolean> {
    try {
      const next = edit();
      setProblem(null);
      return await saveAuditQuestions(next);
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
      return false;
    }
  }

  async function add() {
    const id = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (await apply(() => addQuestion(auditQuestions, newLabel, id, newGood === 'yes'))) {
      setNewLabel('');
    }
  }

  return (
    <Card style={styles.card}>
      <Text style={text.secondary}>
        Asked in every weekly review. Answers that go against the good answer count as discipline
        breaks. Questions the journal can answer are pre-filled.
      </Text>
      {auditQuestions.map((q) => (
        <QuestionRow
          key={q.id}
          question={q}
          disabled={disabled}
          onRename={(label) => void apply(() => renameQuestion(auditQuestions, q.id, label))}
          onGood={(good) => void apply(() => setGoodAnswer(auditQuestions, q.id, good))}
          onRemove={() => void apply(() => removeQuestion(auditQuestions, q.id))}
        />
      ))}
      {auditQuestions.length === 0 && <Text style={text.caption}>No questions yet.</Text>}
      <Text style={text.label}>ADD A QUESTION</Text>
      {/* Wrapped in a View so the card's background never paints over it on the web. */}
      <View>
        <TextInput
          accessibilityLabel="New audit question"
          value={newLabel}
          onChangeText={(v) => {
            setNewLabel(v);
            setProblem(null);
          }}
          onSubmitEditing={() => void add()}
          placeholder="e.g. Took revenge trades?"
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_ITEM_LENGTH}
          style={styles.input}
        />
      </View>
      <SegmentedControl options={GOOD_OPTIONS} value={newGood} onChange={setNewGood} />
      <Button
        title="Add question"
        variant="secondary"
        disabled={disabled}
        onPress={() => void add()}
      />
      {problem ? (
        <Text accessibilityRole="alert" style={[text.caption, { color: colors.negative }]}>
          {problem}
        </Text>
      ) : null}
    </Card>
  );
}

function QuestionRow({
  question,
  disabled,
  onRename,
  onGood,
  onRemove,
}: {
  question: AuditQuestion;
  disabled: boolean;
  onRename: (label: string) => void;
  onGood: (good: boolean) => void;
  onRemove: () => void;
}) {
  const [label, setLabel] = useState(question.label);
  // Saves when the field loses focus, so typing doesn't save every letter.
  const commit = () => {
    if (label !== question.label) onRename(label);
  };
  return (
    <View style={styles.question}>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={`Audit question: ${question.label}`}
          value={label}
          onChangeText={setLabel}
          onBlur={commit}
          onSubmitEditing={commit}
          maxLength={MAX_ITEM_LENGTH}
          editable={!disabled}
          style={[styles.input, styles.grow]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${question.label}`}
          disabled={disabled}
          onPress={onRemove}
          style={styles.icon}
        >
          <Trash2 size={17} color={colors.negative} />
        </Pressable>
      </View>
      <SegmentedControl
        options={GOOD_OPTIONS}
        value={question.goodAnswer ? 'yes' : 'no'}
        onChange={(v) => onGood(v === 'yes')}
      />
      {question.prefill && (
        <Text style={text.caption}>
          Pre-filled from your journal. Changing the wording removes this.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  question: {
    gap: spacing.xs,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grow: { flex: 1, minWidth: 0 },
  input: {
    ...text.body,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  icon: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
});
