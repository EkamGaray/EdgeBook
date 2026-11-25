// Backup and restore in Settings (PRODUCT.md decision 28): make a backup
// file, restore one after seeing what it holds, and undo the last restore.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card } from './ui';
import { useTrades } from '../data/TradesContext';
import { useToday } from '../data/useToday';
import {
  backupSummary,
  daysSinceBackup,
  type BackupSummary,
  type ScreenshotFiles,
} from '../data/backup';
import type { AppData } from '../data/storage';
import { colors, formatDay, spacing, text } from '../theme';

export function BackupCard() {
  const {
    lastBackupAt,
    backUpNow,
    chooseBackup,
    restoreBackup,
    undoLastRestore,
    canUndoRestore,
    blocked,
    busy,
  } = useTrades();
  const today = useToday();
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chosen, setChosen] = useState<{
    data: AppData;
    exportedAt: string;
    screenshots: ScreenshotFiles;
  } | null>(null);
  const days = daysSinceBackup(lastBackupAt, today);

  async function backUp() {
    setProblem(null);
    setNotice(null);
    const outcome = await backUpNow();
    if ('problem' in outcome) return setProblem(outcome.problem);
    setNotice(
      outcome.missing > 0
        ? `Backup made, but ${outcome.missing} ${outcome.missing === 1 ? 'screenshot was' : 'screenshots were'} not found on this phone and ${outcome.missing === 1 ? 'is' : 'are'} not in it. Keep the file somewhere safe.`
        : 'Backup made. Keep the file somewhere safe, like iCloud Drive.',
    );
  }

  async function choose() {
    setProblem(null);
    setNotice(null);
    const read = await chooseBackup();
    if (read === null) return; // cancelled
    if ('problem' in read) setProblem(read.problem);
    else setChosen(read);
  }

  async function restore() {
    if (!chosen) return;
    if (await restoreBackup(chosen.data, chosen.screenshots)) {
      setChosen(null);
      setNotice('Backup restored. You can undo this below.');
    }
  }

  async function undo() {
    setProblem(null);
    if (await undoLastRestore()) setNotice('Restore undone: your data is back as it was.');
  }

  return (
    <Card style={styles.card}>
      <Text style={text.body}>
        Your journal lives only on this phone. A backup file keeps it safe if the phone breaks or
        the app is removed.
      </Text>
      <Text style={text.caption}>
        {days === null
          ? 'No backup made yet.'
          : days === 0
            ? 'Last backup: today.'
            : `Last backup: ${days} ${days === 1 ? 'day' : 'days'} ago.`}
      </Text>
      <Button title="Back up now" onPress={() => void backUp()} disabled={blocked || busy} />

      {chosen ? (
        <RestorePreview
          summary={backupSummary(chosen.data, chosen.screenshots)}
          exportedAt={chosen.exportedAt}
          busy={busy}
          onRestore={() => void restore()}
          onCancel={() => setChosen(null)}
        />
      ) : (
        <Button
          title="Restore from a backup"
          variant="secondary"
          onPress={() => void choose()}
          disabled={busy}
        />
      )}
      {canUndoRestore && !chosen && (
        <Button
          title="Undo the last restore"
          variant="secondary"
          onPress={() => void undo()}
          disabled={busy}
        />
      )}
      {notice && <Text style={text.caption}>{notice}</Text>}
      {problem && (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
    </Card>
  );
}

// What the chosen file holds, before anything is replaced.
function RestorePreview({
  summary,
  exportedAt,
  busy,
  onRestore,
  onCancel,
}: {
  summary: BackupSummary;
  exportedAt: string;
  busy: boolean;
  onRestore: () => void;
  onCancel: () => void;
}) {
  const range =
    summary.firstTrade && summary.lastTrade
      ? `, ${formatDay(summary.firstTrade)} – ${formatDay(summary.lastTrade)}`
      : '';
  return (
    <View style={styles.preview}>
      <Text style={text.heading}>Backup from {new Date(exportedAt).toLocaleString()}</Text>
      <Text style={text.body}>
        {summary.trades} {summary.trades === 1 ? 'trade' : 'trades'}
        {range} · {summary.weeklyReviews} weekly and {summary.monthlyReviews} monthly reviews ·{' '}
        {summary.setups} {summary.setups === 1 ? 'setup' : 'setups'} · {summary.pairs}{' '}
        {summary.pairs === 1 ? 'pair' : 'pairs'} · {summary.screenshots}{' '}
        {summary.screenshots === 1 ? 'screenshot' : 'screenshots'}
      </Text>
      <Text style={text.caption}>
        Restoring replaces everything in the app with this backup. What is in the app now is kept,
        so you can undo it.
      </Text>
      <Button title="Replace everything with this backup" onPress={onRestore} disabled={busy} />
      <Button title="Cancel" variant="secondary" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  preview: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  problem: { ...text.body, color: colors.negative },
});
