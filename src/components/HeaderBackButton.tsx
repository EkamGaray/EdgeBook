// A visible back arrow for screens that slide up as a sheet (Trade details,
// Settings). On iPhone such sheets only close by swiping down, which isn't
// obvious, so they get this arrow in the top-left corner.
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { colors } from '../theme';

// Keeps the touch area at least 44 points (DESIGN.md, minimum touch target).
const TOUCH_SIZE = 44;

export function HeaderBackButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Back"
      onPress={goBack}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <ChevronLeft size={26} strokeWidth={1.75} color={colors.text} />
    </Pressable>
  );
}

// If the sheet was opened directly (for example a web link) there is nothing
// to go back to, so go to Home instead.
function goBack() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

const styles = StyleSheet.create({
  button: {
    width: TOUCH_SIZE,
    height: TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    // No negative margin: on the web the header has no inset, so pulling the
    // button left pushed 8 points of its touch area off the screen.
  },
  pressed: {
    opacity: 0.6,
  },
});
