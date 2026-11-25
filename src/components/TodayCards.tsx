// The session clock on Home (PRODUCT.md decision 26): which session is open
// and the trader's next key time. It reads the Playbook; the calculations live
// in src/review/sessions.ts.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from './ui';
import { useTrades } from '../data/TradesContext';
import { useNow } from '../data/useNow';
import {
  formatDuration,
  marketClosed,
  nextMarketOpen,
  newYorkTime,
  nextKeyTime,
  toLocalClock,
  windowState,
  type TimeWindow,
} from '../review/sessions';
import { colors, fonts, radius, spacing, text } from '../theme';

export function SessionClock() {
  const { playbook } = useTrades();
  const now = useNow();
  const ny = newYorkTime(now);
  const { sessions, keyTimes } = playbook;
  if (!ny || (sessions.length === 0 && keyTimes.length === 0)) return null;
  const closed = marketClosed(ny.weekday, ny.minutes);
  const open = sessions.find((s) => windowState(s, ny.minutes).open);
  const key = nextKeyTime(keyTimes, ny.minutes);
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={text.label}>SESSIONS</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit sessions and key times"
          onPress={() => router.push('/playbook-edit')}
          hitSlop={12}
        >
          <Text style={styles.editLink}>Edit</Text>
        </Pressable>
      </View>
      <Text style={text.caption}>
        {closed ? 'Weekend' : open ? `Now: ${open.name}` : 'Between sessions'} · your time
      </Text>
      {closed ? (
        <Text style={text.secondary}>
          The market is closed until {describeReopening(nextMarketOpen(now))} your time.
        </Text>
      ) : (
        <>
          <View style={styles.sessions}>
            {sessions.map((session) => (
              <SessionTile
                key={session.name}
                session={session}
                now={ny.minutes}
                offset={ny.offset}
              />
            ))}
          </View>
          {key && (
            <View style={styles.rowBetween}>
              <Text style={[text.body, styles.grow]}>
                {key.state.open ? 'Now' : 'Next'}: {key.window.name}{' '}
                {toLocalClock(key.window.start, ny.offset)}–
                {toLocalClock(key.window.end, ny.offset)}
              </Text>
              <Text style={text.caption}>
                {key.state.open
                  ? `${formatDuration(key.state.minutesLeft)} left`
                  : `in ${formatDuration(key.state.minutesUntil)}`}
              </Text>
            </View>
          )}
        </>
      )}
    </Card>
  );
}

function SessionTile({
  session,
  now,
  offset,
}: {
  session: TimeWindow;
  now: number;
  offset: number;
}) {
  const state = windowState(session, now);
  return (
    <View
      accessibilityLabel={`${session.name}: ${state.open ? 'open' : 'closed'}`}
      style={[styles.session, state.open && styles.sessionOpen]}
    >
      <Text style={[styles.sessionName, state.open && styles.onAccent]}>{session.name}</Text>
      <Text style={[styles.sessionTime, state.open && styles.onAccent]}>
        {toLocalClock(session.start, offset)}–{toLocalClock(session.end, offset)}
      </Text>
      <Text style={[styles.sessionTime, state.open && styles.onAccent]}>
        {state.open
          ? `${formatDuration(state.minutesLeft)} left`
          : `in ${formatDuration(state.minutesUntil)}`}
      </Text>
    </View>
  );
}

// "Sunday 23:00" in the device's own time zone.
function describeReopening(open: Date | null): string {
  if (!open) return 'Sunday evening';
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(open);
  const time = `${String(open.getHours()).padStart(2, '0')}:${String(open.getMinutes()).padStart(2, '0')}`;
  return `${weekday} ${time}`;
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  grow: { flex: 1, minWidth: 0 },
  sessions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  session: {
    flexGrow: 1,
    flexBasis: '40%', // two per row, so four sessions fit a phone
    gap: 2,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.chip,
  },
  sessionOpen: { backgroundColor: colors.accent },
  sessionName: { fontFamily: fonts.bold, fontSize: 13, color: colors.text },
  sessionTime: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted },
  onAccent: { color: colors.onAccent },
  editLink: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
});
