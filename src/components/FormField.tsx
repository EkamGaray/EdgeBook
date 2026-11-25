// A labelled text field for the forms (weekly review, today's plan).
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, radius, spacing, text } from '../theme';

export function FormField({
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
  // true: a few sentences; "short": one sentence that may wrap.
  multiline?: boolean | 'short';
}) {
  return (
    // A View wrapper also keeps a card's background from painting over the field on the web.
    <View style={styles.field}>
      <Text style={text.body}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={multiline !== false}
        style={[
          styles.input,
          multiline === true && styles.multiline,
          multiline === 'short' && styles.shortMultiline,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  input: {
    ...text.body,
    backgroundColor: colors.chip,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 14,
    minHeight: 50,
  },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  shortMultiline: { minHeight: 72, textAlignVertical: 'top' },
});
