// The top of Home (PRODUCT.md decisions 24 and 26): a row of watched pairs
// with today's bias, and swipeable pair cards, each with its own month / week
// / today ladder. The Playbook steps are ticked on the Playbook tab.
import { Plus, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { Card } from './ui';
import { SegmentedControl } from './SegmentedControl';
import { useTrades } from '../data/TradesContext';
import { useToday } from '../data/useToday';
import {
  BIAS_LABELS,
  HTF_LABELS,
  agreementWithWeek,
  htfBiasFor,
  planFor,
  samePair,
  summarizeDay,
  tradeIsOn,
  type DailyBias,
  type DayFit,
  type HtfDirection,
  type HtfTimeframe,
} from '../review/daily';
import { localToday } from '../stats/performance';
import { colors, fonts, radius, spacing, text } from '../theme';

// '︎' asks for the plain text arrow; without it iOS draws ↔ as an emoji.
const DIRECTION_ARROWS: Record<HtfDirection, string> = {
  bullish: '↑',
  bearish: '↓',
  range: '↔︎',
};
const BIAS_ARROWS: Record<DailyBias, string> = { longsOnly: '↑', shortsOnly: '↓', noTrade: '–' };
const NO_BIAS = 'none';
const BIAS_OPTIONS = (Object.keys(BIAS_LABELS) as DailyBias[]).map((value) => ({
  value,
  label: BIAS_LABELS[value],
}));
const HTF_NAMES: Record<HtfTimeframe, string> = { month: 'this month', week: 'this week' };

// The pair row, the swipeable cards and the "+" panel. Swiping updates the
// row; tapping a name scrolls to its card.
export function PairCards() {
  const { watchedPairs, dailyPlans } = useTrades();
  const today = useToday();
  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [shown, setShown] = useState(0);
  const [editing, setEditing] = useState(watchedPairs.length === 0);
  const index = Math.min(shown, Math.max(watchedPairs.length - 1, 0));

  // After a pair is added or removed (or the width is known), show the chosen card.
  useEffect(() => {
    scroller.current?.scrollTo({ x: index * width, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on list or size changes
  }, [watchedPairs.length, width]);

  function jumpTo(i: number) {
    setShown(i);
    scroller.current?.scrollTo({ x: i * width, animated: true });
  }

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (width === 0) return;
    const i = Math.round(event.nativeEvent.contentOffset.x / width);
    if (i !== index && i >= 0 && i < watchedPairs.length) setShown(i);
  }

  return (
    <View style={styles.section}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.names}
      >
        {watchedPairs.map((pair, i) => {
          const bias = planFor(dailyPlans, today, pair)?.bias ?? null;
          const on = i === index && !editing;
          return (
            <Pressable
              key={pair}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${pair}: ${bias ? BIAS_LABELS[bias] : 'no bias yet'}`}
              onPress={() => {
                setEditing(false);
                jumpTo(i);
              }}
              style={[styles.name, on && styles.nameOn]}
            >
              <Text style={[styles.nameText, on && styles.nameTextOn]}>{pair}</Text>
              <Text style={[styles.nameArrow, on && styles.nameTextOn]}>
                {bias ? BIAS_ARROWS[bias] : '·'}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Close pair list' : 'Add or remove pairs'}
          onPress={() => setEditing(!editing)}
          style={[styles.name, styles.plus, editing && styles.nameOn]}
        >
          {editing && watchedPairs.length > 0 ? (
            <X size={16} strokeWidth={2.4} color={colors.onAccent} />
          ) : (
            <Plus size={16} strokeWidth={2.4} color={editing ? colors.onAccent : colors.text} />
          )}
        </Pressable>
      </ScrollView>
      {editing && <WatchlistEditor onAdded={(i) => i !== null && jumpTo(i)} />}
      {watchedPairs.length > 0 && (
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {/* Cards wait for the width: drawn at width 0 first, iOS kept the
              card background at that size (a shaded strip on the left). */}
          {width > 0 && (
            <ScrollView
              ref={scroller}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={onScroll}
              scrollEventThrottle={32}
            >
              {watchedPairs.map((pair) => (
                <View key={pair} style={{ width }}>
                  <PairCard pair={pair} />
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      )}
      {watchedPairs.length > 1 && (
        <Text style={[text.caption, styles.hint]}>
          {index + 1} of {watchedPairs.length} · swipe or tap a pair
        </Text>
      )}
    </View>
  );
}

// Adds pairs (typed, or picked from the Add trade pair list) and removes them.
// Removing a pair only hides its card; its saved bias and ticks stay.
function WatchlistEditor({ onAdded }: { onAdded: (index: number | null) => void }) {
  const { watchedPairs, fieldOptions, addPair, removePair, blocked, busy } = useTrades();
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const suggestions = fieldOptions.pair.filter((p) => !watchedPairs.some((w) => samePair(w, p)));
  const disabled = blocked || busy;

  async function add(pair: string) {
    const refused = await addPair(pair);
    setProblem(refused);
    if (refused) return;
    setDraft('');
    const position = watchedPairs.findIndex((w) => samePair(w, pair));
    onAdded(position === -1 ? watchedPairs.length : position);
  }

  return (
    <Card style={styles.card}>
      <Text style={text.label}>YOUR PAIRS</Text>
      {watchedPairs.length === 0 && (
        <Text style={text.secondary}>
          Add the pairs you watch. Each gets its own month, week and today bias.
        </Text>
      )}
      {(watchedPairs.length > 0 || suggestions.length > 0) && (
        <View style={styles.chips}>
          {watchedPairs.map((pair) => (
            <Pressable
              key={pair}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${pair}`}
              disabled={disabled}
              onPress={() => void removePair(pair)}
              style={[styles.chip, styles.chipOn]}
            >
              <Text style={[styles.chipText, styles.chipTextOn]}>{pair}</Text>
              <X size={14} strokeWidth={2.4} color={colors.onAccent} />
            </Pressable>
          ))}
          {suggestions.map((pair) => (
            <Pressable
              key={pair}
              accessibilityRole="button"
              accessibilityLabel={`Add ${pair}`}
              disabled={disabled}
              onPress={() => void add(pair)}
              style={[styles.chip, styles.chipQuiet]}
            >
              <Plus size={14} strokeWidth={2.4} color={colors.textSecondary} />
              <Text style={styles.chipText}>{pair}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={styles.addRow}>
        <TextInput
          accessibilityLabel="New pair"
          value={draft}
          onChangeText={(v) => {
            setDraft(v);
            setProblem(null);
          }}
          onSubmitEditing={() => void add(draft)}
          autoCapitalize="characters"
          placeholder="e.g. GBPUSD"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => void add(draft)}
          style={[styles.chip, styles.chipOn]}
        >
          <Text style={[styles.chipText, styles.chipTextOn]}>Add</Text>
        </Pressable>
      </View>
      {problem && (
        <Text accessibilityRole="alert" style={styles.against}>
          {problem}
        </Text>
      )}
      {watchedPairs.length > 0 && (
        <Text style={text.caption}>Tap a pair to remove it; its history is kept.</Text>
      )}
    </Card>
  );
}

// One pair: its ladder (decision 19, per pair) and its chart Playbook steps.
function PairCard({ pair }: { pair: string }) {
  const { htfBiases, dailyPlans, journal, chooseHtfBias, chooseDailyBias, blocked, busy } =
    useTrades();
  const today = useToday();
  const [editing, setEditing] = useState<HtfTimeframe | null>(null);
  const month = htfBiasFor(htfBiases, 'month', today, pair);
  const week = htfBiasFor(htfBiases, 'week', today, pair);
  const bias = planFor(dailyPlans, today, pair)?.bias ?? null;
  const asking: HtfTimeframe | null =
    editing ?? (month === null ? 'month' : week === null ? 'week' : null);
  const agreement = agreementWithWeek(bias, week);
  const day = summarizeDay(
    bias,
    journal
      .filter((t) => t.date === today && tradeIsOn(dailyPlans, t, pair))
      .map((t) => t.direction),
  );
  const disabled = blocked || busy;

  async function chooseHtf(timeframe: HtfTimeframe, direction: HtfDirection) {
    if (await chooseHtfBias(timeframe, localToday(), pair, direction)) setEditing(null);
  }

  return (
    <Card glow style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={styles.pairTitle}>{pair}</Text>
        {agreement !== 'none' && (
          <Text style={agreement === 'agrees' ? styles.agrees : styles.against}>
            {agreement === 'agrees' ? 'Agrees with the week ✓' : 'Against the week'}
          </Text>
        )}
      </View>
      <View style={styles.ladder}>
        <Rung
          name="MONTH"
          arrow={month ? DIRECTION_ARROWS[month] : '?'}
          detail={month ? HTF_LABELS[month] : 'Not set'}
          onPress={() => setEditing(editing === 'month' ? null : 'month')}
        />
        <Rung
          name="WEEK"
          arrow={week ? DIRECTION_ARROWS[week] : '?'}
          detail={week ? HTF_LABELS[week] : 'Not set'}
          onPress={() => setEditing(editing === 'week' ? null : 'week')}
        />
        <Rung
          name="TODAY"
          arrow={bias ? BIAS_ARROWS[bias] : '?'}
          detail={bias ? BIAS_LABELS[bias] : 'Not set'}
          highlighted
        />
      </View>
      {asking && (
        <View style={styles.asking}>
          <Text style={text.caption}>
            {pair} direction for {HTF_NAMES[asking]}:
          </Text>
          <View style={styles.choices}>
            {(Object.keys(HTF_LABELS) as HtfDirection[]).map((direction) => {
              const selected = (asking === 'month' ? month : week) === direction;
              return (
                <Pressable
                  key={direction}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => void chooseHtf(asking, direction)}
                  style={[styles.choice, selected && styles.choiceSelected]}
                >
                  <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                    {DIRECTION_ARROWS[direction]} {HTF_LABELS[direction]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      <SegmentedControl<DailyBias | typeof NO_BIAS>
        options={BIAS_OPTIONS}
        value={bias ?? NO_BIAS}
        onChange={(value) => {
          if (value !== NO_BIAS && !disabled) void chooseDailyBias(localToday(), pair, value);
        }}
      />
      <Text style={[text.caption, day.against > 0 && styles.against]}>
        {bias === null ? 'Pick today’s bias; you can change it any time.' : describeDay(day, bias)}
      </Text>
    </Card>
  );
}

function Rung({
  name,
  arrow,
  detail,
  highlighted = false,
  onPress,
}: {
  name: string;
  arrow: string;
  detail: string;
  highlighted?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${name}: ${detail}`}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.rung, highlighted && styles.rungHighlighted]}
    >
      <Text style={styles.rungName}>{name}</Text>
      <Text style={styles.rungArrow}>{arrow}</Text>
      <Text style={styles.rungDetail}>{detail}</Text>
    </Pressable>
  );
}

// "2 trades today · 1 against your bias", or how a day without trades went.
// Trades are compared with the final bias of the day (they have no time).
function describeDay(day: DayFit, bias: DailyBias): string {
  if (day.trades === 0) {
    return bias === 'noTrade' ? 'No trades today, as planned.' : 'No trades yet today.';
  }
  const count = `${day.trades} ${day.trades === 1 ? 'trade' : 'trades'} today`;
  if (day.against > 0) return `${count} · ${day.against} against your bias`;
  if (day.unknown > 0) return `${count} · direction not recorded on every trade`;
  return `${count} · all with your bias`;
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  card: { gap: spacing.md },
  names: { gap: spacing.sm, paddingRight: spacing.sm },
  name: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  nameOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  nameText: { fontFamily: fonts.bold, fontSize: 13, color: colors.textSecondary },
  nameArrow: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.text },
  nameTextOn: { color: colors.onAccent },
  plus: { width: 40, justifyContent: 'center', paddingHorizontal: 0 },
  hint: { textAlign: 'center' },
  pairTitle: { ...text.heading, fontFamily: fonts.extrabold, fontSize: 18 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  against: { ...text.caption, color: colors.negative },
  agrees: { ...text.caption, fontFamily: fonts.bold, color: colors.positive },
  ladder: { flexDirection: 'row', gap: spacing.sm },
  rung: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.chip,
  },
  rungHighlighted: { borderColor: colors.accent },
  rungName: { ...text.label, fontSize: 10 },
  rungArrow: { fontFamily: fonts.extrabold, fontSize: 22, lineHeight: 26, color: colors.text },
  rungDetail: { ...text.caption, fontSize: 11 },
  asking: { gap: spacing.sm },
  choices: { flexDirection: 'row', gap: spacing.sm },
  choice: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  choiceSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  choiceText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textSecondary },
  choiceTextSelected: { fontFamily: fonts.bold, color: colors.onAccent },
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
});
