import { router } from 'expo-router';

import { Button, EmptyState } from './ui';

// Shown on tabs that need trades before anything has been imported.
export function NoTradesYet() {
  return (
    <EmptyState
      title="No trades yet"
      message="Record your first trade, or add trades from a Notion export in Settings."
      action={<Button title="Add trade" onPress={() => router.push('/trade-entry')} />}
    />
  );
}
