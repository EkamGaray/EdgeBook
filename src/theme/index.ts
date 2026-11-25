// The app's design tokens: every color, spacing and text size comes from
// here, so screens look consistent and the look can change in one place.
// Look "E" (2026-11-05, DESIGN.md "Visual direction"): near-black layers,
// white as the only accent, a soft white glow on what matters, big numbers.
// Green/red communicate result polarity, never process quality.

export const colors = {
  background: '#050505', // page behind everything
  surface: '#141414', // cards and the tab bar
  surfaceRaised: '#1D1D1D', // top of a card's gradient, selected surfaces
  chip: '#202020', // tracks, chips, empty calendar days
  border: 'rgba(255,255,255,0.09)', // thin card edge
  edgeTop: 'rgba(255,255,255,0.14)', // light catching the top edge of a card
  text: '#F5F5F5',
  textSecondary: '#CFCFCF',
  textMuted: '#8A8A8A',
  faint: '#444444', // placeholders such as "not assessed" outlines
  accent: '#F2F2F2', // the one accent: active tab, selected states, rings, lines
  onAccent: '#0A0A0A', // text and icons on the accent
  glow: 'rgba(255,255,255,0.45)', // soft light around accented shapes
  positive: '#34D399', // winning results only
  negative: '#F87171', // losing results only
  positiveTint: 'rgba(52,211,153,0.16)', // faint background behind a winning result
  negativeTint: 'rgba(248,113,113,0.16)', // faint background behind a losing result
  shadow: '#000000', // drop shadow under floating elements
  neutral: '#A3A3A3', // breakeven or unknown results
  caution: '#E3B86A', // data limitations such as small samples
} as const;

// A 4-point grid (DESIGN.md: 4 / 8 / 12 / 16 / 24 / 32).
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10, // chips, calendar days
  md: 14, // buttons, inputs
  lg: 22, // cards
  pill: 999,
} as const;

// Manrope, loaded in src/app/_layout.tsx. Custom fonts pick their weight by
// family name, so each weight is its own family (no fontWeight with these).
export const fonts = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extrabold: 'Manrope_800ExtraBold',
} as const;

export const text = {
  hero: {
    fontFamily: fonts.extrabold,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.2,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  display: {
    fontFamily: fonts.extrabold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.8,
    color: colors.text,
  },
  editorial: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.5,
    color: colors.text,
  },
  title: { fontFamily: fonts.extrabold, fontSize: 26, letterSpacing: -0.6, color: colors.text },
  heading: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: -0.2, color: colors.text },
  body: { fontFamily: fonts.medium, fontSize: 15, color: colors.text, lineHeight: 22 },
  secondary: {
    fontFamily: fonts.medium,
    fontSize: 15,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  caption: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  label: { fontFamily: fonts.bold, fontSize: 11, color: colors.textMuted, letterSpacing: 1 },
  number: {
    fontFamily: fonts.extrabold,
    fontSize: 28,
    letterSpacing: -0.6,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
} as const;

// Color for an R value: green above 0, red below, grey for 0 or unknown.
export function resultColor(r: number | null): string {
  if (r === null || r === 0) return colors.neutral;
  return r > 0 ? colors.positive : colors.negative;
}

// "+2.25R", "−1R", "0R", "–" for unknown. Uses a real minus sign (−), which
// lines up with the digits; a hyphen (-) leaves a gap in tabular numbers.
export function formatR(r: number | null, decimals = 2): string {
  if (r === null) return '–';
  const rounded = Number(r.toFixed(decimals));
  const sign = rounded > 0 ? '+' : rounded < 0 ? '\u2212' : '';
  return `${sign}${Math.abs(rounded)}R`;
}

// 0.234 -> "23%", null -> "–".
export function formatPercent(fraction: number | null): string {
  return fraction === null ? '–' : `${Math.round(fraction * 100)}%`;
}

// "2026-10-26" -> "26 Oct – 1 Nov", in the device's language. Dates are read at
// noon UTC and shown in UTC so the calendar day never shifts.
export function formatWeekRange(weekStart: string, weekEnd: string): string {
  const format = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  return `${format(weekStart)} – ${format(weekEnd)}`;
}

// "2026-11-05" -> "Thu 5 Nov", in the device's language (read at noon UTC so
// the calendar day never shifts).
export function formatDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

// "1 Dec 2025 – 10 May 2026": a date range with years, for periods that can
// cross a year (All time); in the device's language.
export function formatDateRange(from: string, to: string): string {
  const format = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return `${format(from)} – ${format(to)}`;
}

// "2026-10" -> "October 2026", in the device's language.
export function formatMonth(month: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
