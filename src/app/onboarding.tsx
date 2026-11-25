// The first-start flow (PRODUCT.md decision 31): example or empty, then three
// short steps. Once the app is set up (also when opened from Settings), only
// steps 1–2 run, with the app's current choices ticked. All rules live in src/data/onboarding.ts.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TagPicker } from '../components/PlaybookParts';
import { Button } from '../components/ui';
import { useTrades } from '../data/TradesContext';
import type { StartChoice } from '../data/appSetup';
import {
  MARKETS,
  SESSION_CHOICES,
  currentChoices,
  startingChoices,
  type SetupChoices,
} from '../data/onboarding';
import { addWatchedPair } from '../review/daily';
import { colors, fonts, radius, spacing, text } from '../theme';

type Step = 'welcome' | 'trade' | 'when' | 'playbook';
const FIRST_TIME_STEPS: Step[] = ['trade', 'when', 'playbook'];
const AGAIN_STEPS: Step[] = ['trade', 'when'];

export default function OnboardingScreen() {
  const { appData, completeSetup, busy } = useTrades();
  // From the saved data, fixed when the screen opens: once set up, only the
  // repeat steps run, whatever link opened this screen.
  const [firstTime] = useState(!appData.setup.completed);
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>(firstTime ? 'welcome' : 'trade');
  const [start, setStart] = useState<StartChoice>('example');
  const [choices, setChoices] = useState<SetupChoices>(() =>
    firstTime ? startingChoices('example') : currentChoices(appData),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const steps = firstTime ? FIRST_TIME_STEPS : AGAIN_STEPS;
  const index = steps.indexOf(step as Step);
  const change = (fields: Partial<SetupChoices>) => setChoices((c) => ({ ...c, ...fields }));

  async function finish(final: SetupChoices) {
    if (await completeSetup(final)) router.replace('/');
    else setProblem('Your choices were not saved. Try again.');
  }

  function next() {
    if (index === steps.length - 1) void finish(choices);
    else setStep(steps[index + 1]);
  }

  function back() {
    if (index > 0) setStep(steps[index - 1]);
    else if (firstTime) setStep('welcome');
    else router.back();
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {step === 'welcome' ? (
        <Welcome
          start={start}
          onChoose={setStart}
          onContinue={() => {
            setChoices(startingChoices(start));
            setStep('trade');
          }}
        />
      ) : (
        <>
          <View style={styles.header}>
            <View style={styles.progress}>
              {steps.map((s, i) => (
                <View key={s} style={[styles.bar, i <= index && styles.barOn]} />
              ))}
            </View>
            {firstTime && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void finish(choices)}
                hitSlop={12}
              >
                <Text style={styles.skip}>Skip</Text>
              </Pressable>
            )}
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={text.label}>
              STEP {index + 1} OF {steps.length}
            </Text>
            {step === 'trade' && <TradeStep choices={choices} change={change} />}
            {step === 'when' && <WhenStep choices={choices} change={change} />}
            {step === 'playbook' && <PlaybookStep choices={choices} change={change} />}
            {problem && (
              <Text accessibilityRole="alert" style={styles.problem}>
                {problem}
              </Text>
            )}
          </ScrollView>
          <View style={styles.footer}>
            <View style={styles.footerButton}>
              <Button title="Back" variant="secondary" onPress={back} />
            </View>
            <View style={styles.footerMain}>
              <Button
                title={index === steps.length - 1 ? (firstTime ? 'Finish' : 'Save') : 'Next'}
                onPress={next}
                disabled={busy}
              />
            </View>
          </View>
        </>
      )}
    </View>
  );
}

function Welcome({
  start,
  onChoose,
  onContinue,
}: {
  start: StartChoice;
  onChoose: (start: StartChoice) => void;
  onContinue: () => void;
}) {
  return (
    <ScrollView contentContainerStyle={[styles.content, styles.welcome]}>
      <Text style={[text.display, styles.center]}>Welcome to Edgebook</Text>
      <Text style={[text.secondary, styles.center]}>
        Journal your trades, plan your day and review your week. How do you want to start?
      </Text>
      <ChoiceCard
        title="Start from an example"
        detail="An example ICT day-trading setup, filled in. You change what you like in the next steps."
        on={start === 'example'}
        onPress={() => onChoose('example')}
      />
      <ChoiceCard
        title="Start empty"
        detail="Pick your own instruments and sessions. Your Playbook, rules and review questions start blank."
        on={start === 'empty'}
        onPress={() => onChoose('empty')}
      />
      <Button title="Continue" onPress={onContinue} />
      <Text style={[text.caption, styles.center]}>
        You can change all of this later in Settings and the Playbook.
      </Text>
    </ScrollView>
  );
}

function TradeStep({
  choices,
  change,
}: {
  choices: SetupChoices;
  change: (fields: Partial<SetupChoices>) => void;
}) {
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const suggested = MARKETS.flatMap((m) => m.instruments);
  const own = choices.instruments.filter((p) => !suggested.includes(p));

  function add() {
    try {
      change({ instruments: addWatchedPair(choices.instruments, draft) });
      setDraft('');
      setProblem(null);
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : String(caught));
    }
  }

  return (
    <View style={styles.step}>
      <Text style={styles.question}>What do you trade?</Text>
      <Text style={text.secondary}>
        Tick what you trade. They become your pair list in Add trade and your pair cards on Home.
      </Text>
      {MARKETS.map(({ market, instruments }) => (
        <TagPicker
          key={market}
          label={market}
          multiple
          options={instruments}
          selected={choices.instruments.filter((p) => instruments.includes(p))}
          onChange={(selected) =>
            change({
              instruments: [
                ...choices.instruments.filter((p) => !instruments.includes(p)),
                ...selected,
              ],
            })
          }
        />
      ))}
      <TagPicker
        label="Your own"
        multiple
        options={own}
        selected={own}
        onChange={(selected) =>
          change({
            instruments: choices.instruments.filter(
              (p) => suggested.includes(p) || selected.includes(p),
            ),
          })
        }
      />
      <View style={styles.addRow}>
        <TextInput
          accessibilityLabel="Add an instrument"
          value={draft}
          onChangeText={(v) => {
            setDraft(v);
            setProblem(null);
          }}
          onSubmitEditing={add}
          autoCapitalize="characters"
          placeholder="e.g. SOLUSD, AAPL"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />
        <Button title="Add" variant="secondary" onPress={add} />
      </View>
      {problem && <Text style={styles.problem}>{problem}</Text>}
    </View>
  );
}

function WhenStep({
  choices,
  change,
}: {
  choices: SetupChoices;
  change: (fields: Partial<SetupChoices>) => void;
}) {
  return (
    <View style={styles.step}>
      <Text style={styles.question}>When do you trade?</Text>
      <Text style={text.secondary}>
        Your sessions show on Home, in your own time. You can add your own later in the Playbook.
      </Text>
      <TagPicker
        label="Sessions"
        multiple
        options={SESSION_CHOICES.map((s) => s.name)}
        selected={choices.sessions}
        onChange={(sessions) => change({ sessions })}
      />
    </View>
  );
}

function PlaybookStep({
  choices,
  change,
}: {
  choices: SetupChoices;
  change: (fields: Partial<SetupChoices>) => void;
}) {
  return (
    <View style={styles.step}>
      <Text style={styles.question}>Your Playbook</Text>
      <Text style={text.secondary}>How you trade: your setups, rules and morning routine.</Text>
      <ChoiceCard
        title="Keep the example Playbook"
        detail="The setup “4H CRT → 15M OB”, four rules and a morning routine, marked EXAMPLE until you edit them."
        on={choices.keepExamplePlaybook}
        onPress={() => change({ keepExamplePlaybook: true })}
      />
      <ChoiceCard
        title="Start with an empty Playbook"
        detail="Add your first setup, rules and routine later on the Playbook tab."
        on={!choices.keepExamplePlaybook}
        onPress={() => change({ keepExamplePlaybook: false })}
      />
    </View>
  );
}

// A large tappable choice (radio button) with a title and an explanation.
function ChoiceCard({
  title,
  detail,
  on,
  onPress,
}: {
  title: string;
  detail: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={title}
      onPress={onPress}
      style={[styles.choice, on && styles.choiceOn]}
    >
      <Text style={text.heading}>{title}</Text>
      <Text style={text.caption}>{detail}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  progress: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.chip },
  barOn: { backgroundColor: colors.accent },
  skip: { fontFamily: fonts.bold, fontSize: 14, color: colors.textSecondary },
  content: { gap: spacing.lg, padding: spacing.xl, paddingBottom: spacing.xxl },
  welcome: { flexGrow: 1, justifyContent: 'center' },
  center: { textAlign: 'center' },
  step: { gap: spacing.lg },
  question: { ...text.title },
  choice: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choiceOn: { borderColor: colors.accent, borderWidth: 2 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    ...text.body,
    flex: 1,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chip,
  },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  footerButton: { flex: 1 },
  footerMain: { flex: 2 },
  problem: { ...text.caption, color: colors.negative },
});
