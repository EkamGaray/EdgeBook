// The root of the app. Expo Router turns every file in src/app into a screen;
// `_layout` files decide how those screens are arranged. Here: the tabs, plus
// Settings opening on top of them.
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { HeaderBackButton } from '../components/HeaderBackButton';
import { TradesProvider } from '../data/TradesContext';
import { colors, fonts } from '../theme';

// Tells the navigation (headers, tab bar, screen backgrounds) to use our colors.
const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
  },
  fonts: {
    regular: { fontFamily: fonts.medium, fontWeight: '400' as const },
    medium: { fontFamily: fonts.semibold, fontWeight: '500' as const },
    bold: { fontFamily: fonts.bold, fontWeight: '700' as const },
    heavy: { fontFamily: fonts.extrabold, fontWeight: '800' as const },
  },
};

// Screens that slide up over the tabs, with a visible back arrow.
const sheetOptions = {
  presentation: 'modal' as const,
  headerLeft: () => <HeaderBackButton />,
};

export default function RootLayout() {
  // The app's font is bundled with the app; screens wait until it is ready so
  // text never jumps from the system font to Manrope.
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider value={navigationTheme}>
      <TradesProvider>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="onboarding"
            options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }}
          />
          <Stack.Screen name="trade-entry" options={{ ...sheetOptions, title: 'Trade details' }} />
          <Stack.Screen name="settings" options={{ ...sheetOptions, title: 'Settings' }} />
          <Stack.Screen
            name="weekly-review"
            options={{ ...sheetOptions, title: 'Weekly review' }}
          />
          <Stack.Screen
            name="monthly-review"
            options={{ ...sheetOptions, title: 'Monthly review' }}
          />
          <Stack.Screen name="playbook-setup" options={{ ...sheetOptions, title: 'Setup' }} />
          <Stack.Screen
            name="playbook-edit"
            options={{ ...sheetOptions, title: 'Edit Playbook' }}
          />
        </Stack>
        <StatusBar style="light" />
      </TradesProvider>
    </ThemeProvider>
  );
}
