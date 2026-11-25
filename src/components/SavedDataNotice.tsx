// Shows problems with the saved journal (unreadable data, failed saves) and a
// way to retry. Shown at the top of screens; renders nothing when all is well.
// The earlier "My journal / Notion import" switch is gone: there is one
// journal now (PRODUCT.md decision 16).
import { Text, View } from 'react-native';

import { useTrades } from '../data/TradesContext';
import { colors, spacing, text } from '../theme';
import { Button, Card } from './ui';

export function SavedDataNotice() {
  const { error, blocked, reload } = useTrades();
  if (!error) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      {error && (
        <Card>
          <Text accessibilityRole="alert" style={{ ...text.body, color: colors.negative }}>
            {error}
          </Text>
          {blocked && (
            <>
              <Text style={text.secondary}>
                Saving is paused to protect your existing data. Retry loading, or update the app if
                this data is from a newer version.
              </Text>
              <Button
                title="Retry loading saved data"
                onPress={() => void reload()}
                variant="secondary"
              />
            </>
          )}
        </Card>
      )}
    </View>
  );
}
