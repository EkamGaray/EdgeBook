// A labelled row of tap-to-choose options (PRODUCT.md decision 20): the
// trader's own list, which starts empty. "+ new" adds an option to the list;
// "Edit" shows a × on each option to remove it from the list (trades that
// use it keep their value). Single choice: tap again to clear.
import { X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { visibleOptions, type AddOutcome } from '../stats/options';
import { colors, fonts, radius, spacing, text } from '../theme';

export function ChipPicker({
  label,
  options,
  selected,
  onChange,
  onAdd,
  onRemove,
  multiple = false,
  fixed = [],
  display = (value) => value,
  newPlaceholder = 'Type a new option',
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  // Saves a new option to the list: the stored value, or why it was refused.
  onAdd: (value: string) => Promise<AddOutcome>;
  onRemove: (value: string) => void;
  multiple?: boolean;
  fixed?: string[]; // always shown first, never removable (e.g. "None")
  display?: (value: string) => string;
  newPlaceholder?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const [editMode, setEditMode] = useState(false);
  // Edit mode only makes sense while the list has options to remove; it ends
  // by itself when the last one is removed, so the field never gets stuck.
  const editing = editMode && options.length > 0;
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const { shown, hidden } = visibleOptions(fixed, selected, options, showAll || editing);

  // Removing the last option also leaves edit mode for good, so adding a new
  // option afterwards shows it as a normal choice.
  function remove(value: string) {
    if (options.length === 1) setEditMode(false);
    onRemove(value);
  }

  function toggle(value: string) {
    if (selected.includes(value)) onChange(selected.filter((v) => v !== value));
    else onChange(multiple ? [...selected, value] : [value]);
  }

  async function addNew() {
    const outcome = await onAdd(draft);
    if ('problem' in outcome) return setProblem(outcome.problem);
    // The list may store a cleaned-up form (e.g. "+3" → "3"); select that.
    const { value } = outcome;
    if (!selected.includes(value)) onChange(multiple ? [...selected, value] : [value]);
    setDraft('');
    setAdding(false);
    setProblem(null);
  }

  return (
    <View style={styles.field}>
      <View style={styles.header}>
        <Text style={text.label}>{label.toUpperCase()}</Text>
        {options.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={editing ? `Done editing ${label}` : `Edit ${label} options`}
            onPress={() => setEditMode(!editing)}
            hitSlop={12}
          >
            <Text style={styles.editLink}>{editing ? 'Done' : 'Edit'}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.chips}>
        {shown.map((value) => {
          const removable = editing && options.includes(value);
          const on = !editing && selected.includes(value);
          return (
            <Pressable
              key={value}
              accessibilityRole={removable ? 'button' : multiple ? 'checkbox' : 'radio'}
              accessibilityState={removable ? undefined : { checked: on }}
              aria-checked={removable ? undefined : on}
              accessibilityLabel={
                removable ? `Remove ${display(value)} from ${label}` : `${label}: ${display(value)}`
              }
              disabled={editing && !removable}
              onPress={() => (removable ? remove(value) : toggle(value))}
              style={[styles.chip, on && styles.chipOn, editing && !removable && styles.chipMuted]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{display(value)}</Text>
              {removable && <X size={14} strokeWidth={2.4} color={colors.negative} />}
            </Pressable>
          );
        })}
        {!editing && hidden > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowAll(true)}
            style={[styles.chip, styles.chipQuiet]}
          >
            <Text style={styles.chipText}>More…</Text>
          </Pressable>
        )}
        {!editing && !adding && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add a new ${label.toLowerCase()}`}
            onPress={() => setAdding(true)}
            style={[styles.chip, styles.chipQuiet]}
          >
            <Text style={styles.chipText}>+ new</Text>
          </Pressable>
        )}
      </View>
      {adding && (
        <View style={styles.addRow}>
          <TextInput
            accessibilityLabel={`New ${label.toLowerCase()}`}
            autoFocus
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              setProblem(null);
            }}
            onSubmitEditing={() => void addNew()}
            placeholder={newPlaceholder}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => void addNew()}
            style={[styles.chip, styles.chipOn]}
          >
            <Text style={[styles.chipText, styles.chipTextOn]}>Add</Text>
          </Pressable>
        </View>
      )}
      {problem ? (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editLink: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipMuted: { opacity: 0.4 },
  chipQuiet: { backgroundColor: 'transparent', borderStyle: 'dashed' },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textSecondary },
  chipTextOn: { fontFamily: fonts.bold, color: colors.onAccent },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    ...text.body,
    flex: 1,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  problem: { ...text.caption, color: colors.negative },
});
