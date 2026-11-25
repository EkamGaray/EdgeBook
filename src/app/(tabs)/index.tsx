// Home: "Today" (PRODUCT.md decisions 18, 19, 24 and 26). A coach, not a
// scoreboard: a card per watched pair (its month, week and today bias), the
// session clock, this week's rule, what's still to do, and
// this week at a glance. The Playbook steps are ticked on the Playbook tab. Longer-term
// numbers are in Insights. Add trade and Settings are in the header (src/app/(tabs)/_layout.tsx).
import { router } from 'expo-router';
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  HardDriveDownload,
  NotebookPen,
} from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PairCards } from '../../components/PairCards';
import { SessionClock } from '../../components/TodayCards';
import { SavedDataNotice } from '../../components/SavedDataNotice';
import { Button, Card, Screen } from '../../components/ui';
import { AdherenceDots, WeekBars } from '../../components/visuals';
import { useTrades } from '../../data/TradesContext';
import { useToday } from '../../data/useToday';
import { summarizeAdherence } from '../../review/adherence';
import { keptNoTradeDates } from '../../review/daily';
import { gettingStarted, showGettingStarted } from '../../data/onboarding';
import { todos, type MissingPart, type Todo } from '../../review/todo';
import { currentRule, ruleStatus } from '../../review/weekly';
import { tradingCalendar, weekToDate } from '../../stats/calendar';
import { weekEndOf } from '../../stats/dates';
import {
  colors,
  formatDay,
  formatR,
  formatWeekRange,
  radius,
  resultColor,
  spacing,
  text,
} from '../../theme';

export default function HomeScreen() {
  return (
    <Screen>
      <SavedDataNotice />
      <GettingStarted />
      <PairCards />
      <SessionClock />
      <Focus />
      <ToDo />
      <ThisWeek />
    </Screen>
  );
}

// A short list for a new user's first days (decision 31); gone once done
// or hidden.
function GettingStarted() {
  const { appData, hideGettingStarted } = useTrades();
  if (!showGettingStarted(appData)) return null;
  const steps = gettingStarted(appData);
  return (
    <Card glow style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>GETTING STARTED</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void hideGettingStarted()}
          hitSlop={12}
        >
          <Text style={text.caption}>Hide</Text>
        </Pressable>
      </View>
      {steps.map((step, i) => (
        <View key={step.id} style={[styles.startRow, i > 0 && styles.divider]}>
          <View style={[styles.startBox, step.done && styles.startBoxDone]}>
            {step.done && <Check size={14} strokeWidth={3} color={colors.onAccent} />}
          </View>
          <Text style={[text.body, styles.grow, step.done && styles.startDone]}>{step.label}</Text>
        </View>
      ))}
    </Card>
  );
}

// This week's rule in big letters, with one dot per answer (DESIGN.md A2).
function Focus() {
  const { rules, journal, adherence } = useTrades();
  const today = useToday();
  const rule = currentRule(rules, today);
  if (!rule) {
    return (
      <Card glow style={styles.card}>
        <Text style={text.label}>YOUR FOCUS</Text>
        <Text style={text.editorial}>No rule yet.</Text>
        <Text style={text.secondary}>Review last week to choose one thing to work on.</Text>
      </Card>
    );
  }
  const upcoming = ruleStatus(rule, today) === 'upcoming';
  const answers = summarizeAdherence(rule, journal, adherence);
  const assessed = answers.followed + answers.broke;
  return (
    <Card glow style={styles.card}>
      <Text style={text.label}>
        {upcoming ? 'NEXT WEEK' : 'YOUR FOCUS'} · {rule.focus.toUpperCase()}
      </Text>
      <Text style={styles.quote}>
        “When {rule.trigger}, I will {rule.action}.”
      </Text>
      {!upcoming && (
        <View style={styles.rowBetween}>
          <AdherenceDots adherence={answers} />
          <Text style={text.caption}>
            {assessed === 0 ? 'No answers yet' : `${answers.followed} of ${assessed} this week`}
          </Text>
        </View>
      )}
    </Card>
  );
}

const MISSING_LABELS: Record<MissingPart, string> = {
  reflection: 'no reflection yet',
  process: 'plan not assessed',
};

// What's still open: last week's review, a backup when due, and unfinished
// journal entries.
function ToDo() {
  const { journal, reviews, lastBackupAt } = useTrades();
  const today = useToday();
  const list = todos(journal, reviews, today, lastBackupAt);
  return (
    <Card style={styles.card}>
      <Text style={text.label}>TO DO</Text>
      {list.length === 0 ? (
        <Text style={text.secondary}>All caught up.</Text>
      ) : (
        list.map((todo, index) => <TodoRow key={todoKey(todo)} todo={todo} divider={index > 0} />)
      )}
    </Card>
  );
}

function todoKey(todo: Todo): string {
  if (todo.kind === 'review') return `review-${todo.weekStart}`;
  if (todo.kind === 'backup') return 'backup';
  return `trade-${todo.entry.id}`;
}

// Title, detail, where it opens and its icon, per kind of to-do.
function describeTodo(todo: Todo): {
  title: string;
  detail: string;
  open: () => void;
  Icon: typeof ClipboardCheck;
  accent: boolean;
} {
  if (todo.kind === 'review') {
    return {
      title: 'Review last week',
      detail: formatWeekRange(todo.weekStart, weekEndOf(todo.weekStart)),
      open: () => router.push({ pathname: '/weekly-review', params: { week: todo.weekStart } }),
      Icon: ClipboardCheck,
      accent: true,
    };
  }
  if (todo.kind === 'backup') {
    return {
      title: 'Back up your journal',
      detail: todo.daysSince === null ? 'No backup yet' : `Last backup ${todo.daysSince} days ago`,
      open: () => router.push('/settings'),
      Icon: HardDriveDownload,
      accent: false,
    };
  }
  const { entry, missing } = todo;
  return {
    title: `Finish ${entry.pair ?? 'trade'} entry`,
    detail: `${formatDay(entry.date)} · ${missing.map((m) => MISSING_LABELS[m]).join(', ')}`,
    open: () => router.push({ pathname: '/trade-entry', params: { id: entry.id } }),
    Icon: NotebookPen,
    accent: false,
  };
}

function TodoRow({ todo, divider }: { todo: Todo; divider: boolean }) {
  const { title, detail, open, Icon, accent } = describeTodo(todo);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={[styles.todo, divider && styles.divider]}
    >
      <View style={[styles.todoIcon, accent && styles.todoIconAccent]}>
        <Icon size={18} strokeWidth={1.9} color={accent ? colors.onAccent : colors.textSecondary} />
      </View>
      <View style={styles.grow}>
        <Text style={text.heading}>{title}</Text>
        <Text style={text.caption}>{detail}</Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );
}

// This week so far: net R and one bar per weekday (concept 2).
function ThisWeek() {
  const { journal, dailyPlans } = useTrades();
  const today = useToday();
  const [week] = tradingCalendar(journal, today, 1);
  // Totals include weekend trades; the bars only draw Monday–Friday.
  const { trades, netR } = weekToDate(journal, today);
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>
          THIS WEEK · {formatWeekRange(week[0].date, weekEndOf(week[0].date)).toUpperCase()}
        </Text>
        <Text style={text.caption}>
          {trades} {trades === 1 ? 'trade' : 'trades'}
        </Text>
      </View>
      {trades === 0 ? (
        <>
          <Text style={text.secondary}>No trades yet this week.</Text>
          <Button title="Journal a trade" onPress={() => router.push('/trade-entry')} />
        </>
      ) : (
        <>
          <Text style={[text.hero, { color: resultColor(netR) }]}>{formatR(netR, 1)}</Text>
          <WeekBars days={week} today={today} noTradeDays={keptNoTradeDates(dailyPlans, journal)} />
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  startRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  startBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBoxDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  startDone: { color: colors.textMuted },
  card: { gap: spacing.md },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  grow: { flex: 1, minWidth: 0 },
  quote: { ...text.editorial, fontSize: 20, lineHeight: 27 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  todo: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  todoIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todoIconAccent: { backgroundColor: colors.accent },
});
