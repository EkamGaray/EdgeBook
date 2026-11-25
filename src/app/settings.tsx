// Settings: the Playbook steps, and adding trades from a
// Notion export to the journal.
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AccountsCard } from '../components/AccountsCard';
import { AuditEditor } from '../components/AuditEditor';
import { BackupCard } from '../components/BackupCard';
import { ChecklistEditor } from '../components/ChecklistEditor';
import { SavedDataNotice } from '../components/SavedDataNotice';
import { Button, Card, Screen, SectionLabel } from '../components/ui';
import type { JournalEntry } from '../data/journal';
import { PRIVACY_POLICY_URL } from '../data/links';
import type { PossibleDuplicate } from '../data/merge';
import { useTrades } from '../data/TradesContext';
import { colors, formatR, spacing, text } from '../theme';

export default function SettingsScreen() {
  const {
    lastImport,
    importedCount,
    pendingDuplicates,
    resolveDuplicate,
    chooseFile,
    contextNotice,
    removeImport,
    blocked,
    busy,
    accounts,
  } = useTrades();
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  return (
    <Screen>
      <SavedDataNotice />
      <SectionLabel>Backup</SectionLabel>
      <BackupCard />
      <SectionLabel>Your setup</SectionLabel>
      <Card style={styles.card}>
        <Text style={text.body}>
          Change your instruments and sessions, in the same steps as when you started. Your trades
          and Playbook stay as they are.
        </Text>
        <Button
          title="Go through setup again"
          variant="secondary"
          onPress={() => router.push('/onboarding')}
        />
      </Card>
      <SectionLabel>Accounts</SectionLabel>
      <AccountsCard />
      <SectionLabel>Playbook steps</SectionLabel>
      <ChecklistEditor />
      <SectionLabel>Weekly audit questions</SectionLabel>
      <AuditEditor />
      <SectionLabel>Import from Notion</SectionLabel>
      <Card style={styles.card}>
        <Text style={text.body}>
          Export your Notion trade journal (⋯ → Export → Markdown & CSV), unzip it, and choose the
          file ending in &quot;_all.csv&quot;. Its Funded trades are added to your first account (
          {accounts[0].name}); trades already there are never changed. The file is read on this
          device only.
        </Text>
        <Button
          disabled={blocked || busy}
          title={busy ? 'Saving…' : lastImport ? 'Import again' : 'Choose CSV file'}
          onPress={() => void chooseFile()}
        />

        <Text style={text.caption}>
          Missing Session or Direction on older imports? Choose an export with those columns to fill
          only empty answers on matching Notion Trade IDs. Existing answers and all other trade
          fields stay unchanged. If the export has no values, edit the trades in Journal.
        </Text>
        <Button
          title="Fill missing context from CSV"
          variant="secondary"
          disabled={blocked || busy}
          onPress={() => void chooseFile('context')}
        />
        {contextNotice && (
          <Text accessibilityRole="status" style={text.secondary}>
            {contextNotice}
          </Text>
        )}

        {lastImport ? (
          <Text style={text.secondary}>
            Last import, {formatImportedAt(lastImport.importedAt)} ({lastImport.fileName}):{' '}
            {lastImport.added} added to your journal, {lastImport.alreadyInJournal} already there
            {lastImport.skippedBefore > 0 ? `, ${lastImport.skippedBefore} skipped earlier` : ''}
            {pendingDuplicates.length > 0
              ? `, ${pendingDuplicates.length} waiting for your choice below`
              : ''}
            . {lastImport.skipped.length} rows left out{describeSkipped(lastImport.skipped)}.
          </Text>
        ) : null}
      </Card>

      {pendingDuplicates.length > 0 ? (
        <>
          <SectionLabel>Possible duplicates</SectionLabel>
          <Text style={text.secondary}>
            These imported trades look like trades you wrote in the app (same date and pair). Keep
            both, or skip the imported one. Your answer is remembered for later imports.
          </Text>
          {pendingDuplicates.map((duplicate) => (
            <DuplicateCard
              key={duplicate.imported.id}
              duplicate={duplicate}
              disabled={blocked || busy}
              onChoose={(choice) => void resolveDuplicate(duplicate, choice)}
            />
          ))}
        </>
      ) : null}

      {importedCount > 0 ? (
        <>
          <SectionLabel>Data on this device</SectionLabel>
          <Card style={styles.card}>
            {confirmingRemove ? (
              <>
                <Text style={text.body}>
                  Remove the {importedCount} trades that came from Notion, including any edits you
                  made to them? Trades you wrote in the app stay. Your Notion journal and the CSV
                  file are not affected.
                </Text>
                <View style={styles.actions}>
                  <Button
                    disabled={blocked || busy}
                    title="Remove"
                    onPress={() => {
                      setConfirmingRemove(false);
                      void removeImport();
                    }}
                  />
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={() => setConfirmingRemove(false)}
                  />
                </View>
              </>
            ) : (
              <Button
                disabled={blocked || busy}
                title="Remove imported trades"
                variant="secondary"
                onPress={() => setConfirmingRemove(true)}
              />
            )}
          </Card>
        </>
      ) : null}

      <SectionLabel>Privacy</SectionLabel>
      <PrivacyCard />
    </Screen>
  );
}

// The privacy policy, reachable inside the app (App Review guideline 5.1.1).
function PrivacyCard() {
  const [problem, setProblem] = useState<string | null>(null);

  async function openPolicy() {
    try {
      await Linking.openURL(PRIVACY_POLICY_URL);
      setProblem(null);
    } catch {
      setProblem(`The policy could not be opened. It is at ${PRIVACY_POLICY_URL}`);
    }
  }

  return (
    <Card style={styles.card}>
      <Text style={text.body}>
        Everything you enter stays on this device. Edgebook has no account, no server and no
        tracking.
      </Text>
      <Button
        title="Read the privacy policy"
        variant="secondary"
        onPress={() => void openPolicy()}
      />
      {problem && (
        <Text accessibilityRole="alert" style={text.secondary}>
          {problem}
        </Text>
      )}
    </Card>
  );
}

function DuplicateCard({
  duplicate,
  disabled,
  onChoose,
}: {
  duplicate: PossibleDuplicate;
  disabled: boolean;
  onChoose: (choice: 'keepBoth' | 'skip') => void;
}) {
  return (
    <Card style={styles.card}>
      <TradeLine label="In your journal" entry={duplicate.existing} />
      <TradeLine label="From Notion" entry={duplicate.imported} />
      <View style={styles.actions}>
        <Button disabled={disabled} title="Keep both" onPress={() => onChoose('keepBoth')} />
        <Button
          disabled={disabled}
          title="Skip the imported trade"
          variant="secondary"
          onPress={() => onChoose('skip')}
        />
      </View>
    </Card>
  );
}

function TradeLine({ label, entry }: { label: string; entry: JournalEntry }) {
  const direction = entry.direction ? ` · ${entry.direction === 'long' ? 'Long' : 'Short'}` : '';
  return (
    <View>
      <Text style={text.label}>{label.toUpperCase()}</Text>
      <Text style={text.body}>
        {entry.pair ?? 'Unknown pair'} · {entry.date}
        {direction} · <Text style={{ color: colors.textSecondary }}>{formatR(entry.resultR)}</Text>
      </Text>
    </View>
  );
}

// "31 Oct 2026, 11:42" in the device's own language and time zone.
function formatImportedAt(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

// " (24 not a Funded trade)"
function describeSkipped(skipped: { reason: string }[]): string {
  const counts = new Map<string, number>();
  for (const row of skipped) {
    counts.set(row.reason, (counts.get(row.reason) ?? 0) + 1);
  }
  if (counts.size === 0) {
    return '';
  }
  return ` (${[...counts].map(([reason, count]) => `${count} ${reason}`).join(', ')})`;
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
  },
  actions: {
    gap: spacing.sm,
  },
});
