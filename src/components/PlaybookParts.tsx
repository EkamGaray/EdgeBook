// Building blocks for the Playbook screens (PRODUCT.md decision 25): the
// order picture, numbered steps, small tag chips and an editable list of lines.
import { Plus, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import { colors, fonts, radius, spacing, text } from '../theme';

// A numbered step with a line down to the next one (the setup page).
export function Step({
  number,
  title,
  last = false,
  children,
}: {
  number: number;
  title: string;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.step}>
      <View style={styles.rail}>
        <StepNumber value={number} />
        {!last && <View style={styles.railLine} />}
      </View>
      <View style={[styles.stepBody, !last && styles.stepBodySpaced]}>
        <Text style={text.heading}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

// A step number; dashed when the step is ticked elsewhere.
export function StepNumber({ value, dashed = false }: { value: number; dashed?: boolean }) {
  return (
    <View style={[styles.number, dashed && styles.numberDashed]}>
      <Text style={[styles.numberText, dashed && styles.numberTextDashed]}>{value}</Text>
    </View>
  );
}

// Read-only labels (timeframes, confirmations).
export function Tags({ values, empty }: { values: string[]; empty: string }) {
  if (values.length === 0) return <Text style={text.caption}>{empty}</Text>;
  return (
    <View style={styles.tags}>
      {values.map((value) => (
        <Text key={value} style={styles.tag}>
          {value}
        </Text>
      ))}
    </View>
  );
}

// Tap-to-choose chips from a fixed list (Add trade: setup, triggers,
// confirmations). Values no longer in the list stay visible while chosen.
export function TagPicker({
  label,
  options,
  selected,
  onChange,
  multiple = false,
  display = (value) => value,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  multiple?: boolean;
  display?: (value: string) => string;
}) {
  const shown = [...options, ...selected.filter((s) => !options.includes(s))];
  return (
    <View style={styles.field}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <View style={styles.tags}>
        {shown.map((value) => {
          const on = selected.includes(value);
          return (
            <Pressable
              key={value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              accessibilityLabel={`${label}: ${display(value)}`}
              onPress={() =>
                onChange(
                  on
                    ? selected.filter((v) => v !== value)
                    : multiple
                      ? [...selected, value]
                      : [value],
                )
              }
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{display(value)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// The order as a picture: target above the entry, stop below, in R.
export function OrderPicture({
  entry,
  stop,
  targetR,
}: {
  entry: string;
  stop: string;
  targetR: number | null;
}) {
  const target = targetR === null ? 'TP' : `TP ${targetR}R`;
  return (
    <View style={styles.order}>
      <Svg
        width="100%"
        height={120}
        viewBox="0 0 280 120"
        accessibilityLabel={`Entry at ${entry || 'not set'}, stop at ${stop || 'not set'}, ${target}`}
      >
        <Rect x={10} y={12} width={200} height={66} rx={4} fill={colors.positiveTint} />
        <Rect x={10} y={78} width={200} height={22} rx={4} fill={colors.negativeTint} />
        <Line x1={10} y1={12} x2={210} y2={12} stroke={colors.positive} strokeWidth={1.5} />
        <Line x1={10} y1={78} x2={210} y2={78} stroke={colors.text} strokeWidth={1.5} />
        <Line x1={10} y1={100} x2={210} y2={100} stroke={colors.negative} strokeWidth={1.5} />
        <SvgText x={218} y={16} fontSize={11} fontFamily={fonts.extrabold} fill={colors.positive}>
          {target}
        </SvgText>
        <SvgText x={218} y={82} fontSize={11} fontFamily={fonts.extrabold} fill={colors.text}>
          Entry
        </SvgText>
        <SvgText x={218} y={104} fontSize={11} fontFamily={fonts.extrabold} fill={colors.negative}>
          SL
        </SvgText>
        {targetR !== null && (
          <SvgText x={18} y={50} fontSize={11} fontFamily={fonts.bold} fill={colors.positive}>
            {`+${targetR}R`}
          </SvgText>
        )}
        <SvgText x={18} y={93} fontSize={11} fontFamily={fonts.bold} fill={colors.negative}>
          −1R
        </SvgText>
      </Svg>
      <Text style={text.caption}>
        Entry at {entry || 'not set'} · SL at {stop || 'not set'}
      </Text>
    </View>
  );
}

// An editable list of short lines: change a line, remove it, add a new one.
export function LinesEditor({
  label,
  lines,
  onChange,
  placeholder,
}: {
  label: string;
  lines: string[];
  onChange: (lines: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  function add() {
    if (!draft.trim()) return;
    onChange([...lines, draft]);
    setDraft('');
  }
  return (
    <View style={styles.field}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      {lines.map((line, i) => (
        <View key={i} style={styles.lineRow}>
          <TextInput
            accessibilityLabel={`${label} ${i + 1}`}
            value={line}
            onChangeText={(v) => onChange(lines.map((l, j) => (j === i ? v : l)))}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${line || 'empty line'}`}
            onPress={() => onChange(lines.filter((_, j) => j !== i))}
            hitSlop={8}
            style={styles.iconButton}
          >
            <X size={16} strokeWidth={2.4} color={colors.negative} />
          </Pressable>
        </View>
      ))}
      <View style={styles.lineRow}>
        <TextInput
          accessibilityLabel={`New ${label.toLowerCase()}`}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={add}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add to ${label.toLowerCase()}`}
          onPress={add}
          hitSlop={8}
          style={[styles.iconButton, styles.iconButtonAccent]}
        >
          <Plus size={16} strokeWidth={2.4} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: spacing.md },
  rail: { alignItems: 'center', width: 28 },
  railLine: { flex: 1, width: 1.5, backgroundColor: colors.border, marginTop: spacing.xs },
  stepBody: { flex: 1, minWidth: 0, gap: spacing.sm, paddingTop: 2 },
  stepBodySpaced: { paddingBottom: spacing.lg },
  number: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberDashed: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
  },
  numberText: { fontFamily: fonts.extrabold, fontSize: 12, color: colors.textSecondary },
  numberTextDashed: { color: colors.textMuted },
  field: { gap: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tag: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.textSecondary,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    overflow: 'hidden',
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.textSecondary },
  chipTextOn: { fontFamily: fonts.bold, color: colors.onAccent },
  order: {
    gap: spacing.xs,
    backgroundColor: colors.chip,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.chip,
  },
  iconButtonAccent: { backgroundColor: colors.accent },
});
