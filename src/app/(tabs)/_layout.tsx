// The five main tabs (PRODUCT.md decisions 7 and 25, DESIGN.md section 2). The folder
// name "(tabs)" is in brackets so it groups the screens without becoming part
// of the URL.
import { Link, Redirect, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import {
  BookOpen,
  ChartLine,
  ClipboardCheck,
  House,
  NotebookPen,
  Plus,
  Settings,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTrades } from '../../data/TradesContext';
import { colors, fonts, radius, spacing } from '../../theme';

const TAB_BAR_HEIGHT = 64;
const TAB_ICON_CIRCLE = 46;

// Icons only, in a floating bar; the active tab sits in a white circle. The
// tab's title still names it for screen readers.
function tabIcon(Icon: LucideIcon) {
  // A named function, so React DevTools and error messages can show its name.
  return function TabIcon({ focused }: { focused: boolean }) {
    return (
      <View style={[styles.tabIcon, focused && styles.tabIconActive]}>
        <Icon size={21} strokeWidth={1.9} color={focused ? colors.onAccent : colors.textMuted} />
      </View>
    );
  };
}

// "Good morning" by the device's clock.
function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

// Home's header: greeting and "Today", then Add trade and Settings.
function HomeTitle() {
  return (
    <View>
      <Text style={styles.greeting}>{greeting(new Date().getHours())}</Text>
      <Text style={styles.appName}>Today</Text>
    </View>
  );
}

function HomeActions() {
  const { blocked, busy } = useTrades();
  return (
    <View style={styles.actions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add trade"
        disabled={blocked || busy}
        onPress={() => router.push('/trade-entry')}
        style={[styles.round, styles.roundAccent]}
      >
        <Plus size={20} strokeWidth={2.2} color={colors.onAccent} />
      </Pressable>
      <Link href="/settings" asChild>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" style={styles.round}>
          <Settings size={19} strokeWidth={1.9} color={colors.textSecondary} />
        </Pressable>
      </Link>
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { setup, blocked } = useTrades();
  // A new device starts with the first-start flow (decision 31). Not while
  // saved data could not be loaded: that data is still there, just unread.
  if (!blocked && !setup.completed) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      // The bar floats above the home indicator by itself (see `bottom` below),
      // so the library must not add the safe-area space inside it as well;
      // that space pushed the icons up on iPhone.
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTitleStyle: { color: colors.text, fontFamily: fonts.extrabold, fontSize: 24 },
        headerTitleAlign: 'left',
        tabBarShowLabel: false,
        tabBarStyle: [styles.tabBar, { bottom: Math.max(insets.bottom, spacing.lg) }],
        tabBarItemStyle: styles.tabItem,
        tabBarIconStyle: { width: TAB_ICON_CIRCLE, height: TAB_ICON_CIRCLE },
        // The library's icon-only UIKit button is top-aligned for a label.
        // Center the actual button contents, not just its outer item wrapper.
        tabBarButton: (props) => (
          <Pressable
            onPress={props.onPress}
            onLongPress={props.onLongPress}
            accessibilityLabel={props['aria-label']}
            role={props.role}
            aria-selected={props['aria-selected']}
            testID={props.testID}
            style={styles.tabButton}
          >
            {props.children}
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home',
          headerTitle: () => <HomeTitle />,
          headerRight: () => <HomeActions />,
          tabBarIcon: tabIcon(House),
        }}
      />
      <Tabs.Screen
        name="trades"
        options={{
          title: 'Journal',
          tabBarAccessibilityLabel: 'Journal',
          tabBarIcon: tabIcon(NotebookPen),
        }}
      />
      <Tabs.Screen
        name="playbook"
        options={{
          title: 'Playbook',
          tabBarAccessibilityLabel: 'Playbook',
          tabBarIcon: tabIcon(BookOpen),
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Insights',
          tabBarAccessibilityLabel: 'Insights',
          tabBarIcon: tabIcon(ChartLine),
        }}
      />
      <Tabs.Screen
        name="review"
        options={{
          title: 'Review',
          tabBarAccessibilityLabel: 'Review',
          tabBarIcon: tabIcon(ClipboardCheck),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  greeting: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  appName: { fontFamily: fonts.extrabold, fontSize: 22, letterSpacing: -0.5, color: colors.text },
  actions: { flexDirection: 'row', gap: spacing.sm, marginRight: spacing.lg },
  round: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roundAccent: { backgroundColor: colors.accent, borderColor: colors.accent },
  tabBar: {
    position: 'absolute',
    marginHorizontal: spacing.xl,
    height: TAB_BAR_HEIGHT,
    paddingBottom: 0,
    paddingTop: 0,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderTopColor: colors.edgeTop,
    shadowColor: colors.shadow,
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  tabItem: { justifyContent: 'center', alignItems: 'center' },
  tabButton: { flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center' },
  tabIcon: {
    width: TAB_ICON_CIRCLE,
    height: TAB_ICON_CIRCLE,
    borderRadius: TAB_ICON_CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconActive: {
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
});
