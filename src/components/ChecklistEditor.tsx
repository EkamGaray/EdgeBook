// Settings → Playbook steps: the trader edits their own steps, per group.
// The rules (trimming, length, order) live in src/review/checklist.ts.
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useTrades } from '../data/TradesContext';
import {
  MAX_ITEM_LENGTH,
  addItem,
  PLAYBOOK_GROUPS,
  itemsIn,
  moveItem,
  removeItem,
  renameItem,
  type ChecklistItem,
  type PlaybookGroup,
} from '../review/checklist';
import { colors, radius, spacing, text } from '../theme';
import { SegmentedControl } from './SegmentedControl';
import { Button, Card } from './ui';

export function ChecklistEditor() {
  const { checklistItems, saveChecklistItems, blocked, busy } = useTrades();
  const [newLabel, setNewLabel] = useState('');
  const [newGroup, setNewGroup] = useState<PlaybookGroup>('daily');
  const [problem, setProblem] = useState<string | null>(null);
  const disabled = blocked || busy;

  // Applies one edit; a refused label shows its message instead of saving.
  async function apply(edit: () => ChecklistItem[]): Promise<boolean> {
    try {
      const next = edit();
      setProblem(null);
      return await saveChecklistItems(next);
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
      return false;
    }
  }

  async function add() {
    const id = `item-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (await apply(() => addItem(checklistItems, newLabel, id, newGroup))) setNewLabel('');
  }

  return (
    <Card style={styles.card}>
      <Text style={text.secondary}>
        Shown on Home under the HTF bias. Monthly steps reset on the 1st, weekly steps on Monday,
        daily and context steps every day. Earlier ticks are kept.
      </Text>
      {PLAYBOOK_GROUPS.map(({ group, label }) => {
        const items = itemsIn(checklistItems, group);
        return (
          <View key={group} style={styles.group}>
            <Text style={text.label}>{label.toUpperCase()}</Text>
            {items.length === 0 && <Text style={text.caption}>No steps.</Text>}
            {items.map((item, index) => (
              <ItemRow
                key={item.id}
                item={item}
                first={index === 0}
                last={index === items.length - 1}
                disabled={disabled}
                onRename={(text) => void apply(() => renameItem(checklistItems, item.id, text))}
                onMove={(step) => void apply(() => moveItem(checklistItems, item.id, step))}
                onRemove={() => void apply(() => removeItem(checklistItems, item.id))}
              />
            ))}
          </View>
        );
      })}
      <Text style={text.label}>ADD A STEP</Text>
      <SegmentedControl
        options={PLAYBOOK_GROUPS.map(({ group, label }) => ({ value: group, label }))}
        value={newGroup}
        onChange={setNewGroup}
      />
      {/* Wrapped in a View so the card's background never paints over it on the web. */}
      <View>
        <TextInput
          accessibilityLabel="New Playbook step"
          value={newLabel}
          onChangeText={(value) => {
            setNewLabel(value);
            setProblem(null);
          }}
          onSubmitEditing={() => void add()}
          placeholder="e.g. Red folder news checked"
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_ITEM_LENGTH}
          style={styles.input}
        />
      </View>
      <Button title="Add step" variant="secondary" disabled={disabled} onPress={() => void add()} />
      {problem ? (
        <Text accessibilityRole="alert" style={[text.caption, { color: colors.negative }]}>
          {problem}
        </Text>
      ) : null}
    </Card>
  );
}

function ItemRow({
  item,
  first,
  last,
  disabled,
  onRename,
  onMove,
  onRemove,
}: {
  item: ChecklistItem;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onRename: (label: string) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [label, setLabel] = useState(item.label);
  // Saves when the field loses focus, so typing doesn't save every letter.
  const commit = () => {
    if (label !== item.label) onRename(label);
  };
  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel={`Checklist item: ${item.label}`}
        value={label}
        onChangeText={setLabel}
        onBlur={commit}
        onSubmitEditing={commit}
        maxLength={MAX_ITEM_LENGTH}
        editable={!disabled}
        style={[styles.input, styles.grow]}
      />
      <IconButton
        label={`Move ${item.label} up`}
        disabled={disabled || first}
        onPress={() => onMove(-1)}
      >
        <ChevronUp size={18} color={colors.textSecondary} />
      </IconButton>
      <IconButton
        label={`Move ${item.label} down`}
        disabled={disabled || last}
        onPress={() => onMove(1)}
      >
        <ChevronDown size={18} color={colors.textSecondary} />
      </IconButton>
      <IconButton label={`Remove ${item.label}`} disabled={disabled} onPress={onRemove}>
        <Trash2 size={17} color={colors.negative} />
      </IconButton>
    </View>
  );
}

function IconButton({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.icon, disabled && styles.iconDisabled]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  group: { gap: spacing.xs },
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
  icon: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconDisabled: { opacity: 0.3 },
});
