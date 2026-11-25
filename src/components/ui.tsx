// Reusable building blocks. Screens combine these instead of styling
// everything from scratch, which keeps the whole app consistent.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors, fonts, radius, spacing, text } from '../theme';

// A scrollable page with the app background and a maximum width, so it reads
// well on a phone and doesn't stretch across a wide laptop screen.
export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.screenContent}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {children}
      </ScrollView>
      {footer && <View style={styles.footer}>{footer}</View>}
    </View>
  );
}

// A floating surface: a soft top-to-bottom gradient, a thin edge that
// catches light at the top, and optionally a faint glow in the corner for
// the cards that matter most on a screen (use it sparingly).
export function Card({
  children,
  style,
  glow = false,
}: {
  children: ReactNode;
  style?: ViewStyle;
  glow?: boolean;
}) {
  return (
    <View style={[styles.card, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cardBackground]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="surface" x1="0" y1="0" x2="0.4" y2="1">
              <Stop offset="0" stopColor={colors.surfaceRaised} />
              <Stop offset="0.6" stopColor={colors.surface} />
            </LinearGradient>
            <RadialGradient id="cardGlow" cx="0.85" cy="0" r="0.75">
              <Stop offset="0" stopColor={colors.accent} stopOpacity={0.12} />
              <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#surface)" />
          {glow && <Rect width="100%" height="100%" fill="url(#cardGlow)" />}
        </Svg>
      </View>
      {children}
    </View>
  );
}

// A small uppercase label above a group of content.
export function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.sectionLabel}>{children.toUpperCase()}</Text>;
}

// One number with a label, e.g. "WIN RATE  23%".
export function StatTile({
  label,
  value,
  valueColor,
  hint,
}: {
  label: string;
  value: string;
  valueColor?: string;
  hint?: string;
}) {
  return (
    <Card style={styles.statTile}>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <Text style={[text.number, valueColor ? { color: valueColor } : null]}>{value}</Text>
      {hint ? <Text style={text.caption}>{hint}</Text> : null}
    </Card>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.buttonSecondary,
        (pressed || disabled) && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonText, variant === 'secondary' && styles.buttonTextSecondary]}>
        {title}
      </Text>
    </Pressable>
  );
}

// Shown when a screen has nothing to show yet.
export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <Card style={styles.empty}>
      <Text style={text.heading}>{title}</Text>
      <Text style={[text.body, styles.emptyMessage]}>{message}</Text>
      {action}
    </Card>
  );
}

// Room below the content so the floating tab bar never covers the last item.
const FLOATING_TAB_BAR_SPACE = 112;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    backgroundColor: colors.background,
  },
  screenContent: {
    padding: spacing.lg,
    paddingBottom: FLOATING_TAB_BAR_SPACE,
    gap: spacing.lg,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderTopColor: colors.edgeTop,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  cardBackground: { borderRadius: radius.lg, overflow: 'hidden' },
  sectionLabel: {
    ...text.label,
    marginTop: spacing.sm,
  },
  statTile: {
    flexGrow: 1,
    flexBasis: '45%',
    gap: spacing.xs,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  buttonSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  buttonTextSecondary: {
    color: colors.text,
  },
  empty: {
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  emptyMessage: {
    color: colors.textMuted,
  },
});
