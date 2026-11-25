// Screenshots on trades (PRODUCT.md decision 29): a thumbnail, a row of
// thumbnails, the picker in Add trade and a full-screen viewer.
import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pickScreenshots, screenshotUri } from '../data/screenshotStore';
import { MAX_SCREENSHOTS, screenshotsLeft } from '../data/screenshots';
import { colors, fonts, radius, spacing, text } from '../theme';

const THUMB_SIZE = 76;
export const SMALL_THUMB_SIZE = 40;

// One screenshot, or a quiet placeholder when its file is missing.
export function Thumb({ id, size = THUMB_SIZE }: { id: string; size?: number }) {
  const uri = screenshotUri(id);
  const box = { width: size, height: size };
  if (!uri) {
    return (
      <View style={[styles.thumb, styles.missing, box]}>
        <Text style={styles.missingText}>Missing</Text>
      </View>
    );
  }
  return <Image source={{ uri }} style={[styles.thumb, box]} resizeMode="cover" />;
}

// Read-only thumbnails; tap one to see it full screen.
export function ScreenshotStrip({ ids }: { ids: string[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  if (ids.length === 0) return null;
  return (
    <View style={styles.row}>
      {ids.map((id, i) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityLabel={`Open screenshot ${i + 1} of ${ids.length}`}
          onPress={() => setViewing(i)}
        >
          <Thumb id={id} />
        </Pressable>
      ))}
      <ScreenshotViewer ids={ids} index={viewing} onChange={setViewing} />
    </View>
  );
}

// Add trade / Edit trade: add up to four from the photo library, remove any.
export function ScreenshotPicker({
  ids,
  onChange,
}: {
  ids: string[];
  onChange: (ids: string[]) => void;
}) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const left = screenshotsLeft(ids);

  async function add() {
    setProblem(null);
    try {
      const picked = await pickScreenshots(left);
      if (picked.length) onChange([...ids, ...picked]);
    } catch {
      setProblem('The screenshot could not be added. Check that the app may use your photos.');
    }
  }

  return (
    <View style={styles.field}>
      <View style={styles.header}>
        <Text style={text.label}>SCREENSHOTS</Text>
        <Text style={text.caption}>
          {ids.length} of {MAX_SCREENSHOTS}
        </Text>
      </View>
      <View style={styles.row}>
        {ids.map((id, i) => (
          <View key={id}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open screenshot ${i + 1}`}
              onPress={() => setViewing(i)}
            >
              <Thumb id={id} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove screenshot ${i + 1}`}
              onPress={() => onChange(ids.filter((other) => other !== id))}
              hitSlop={10}
              style={styles.remove}
            >
              <X size={12} strokeWidth={3} color={colors.onAccent} />
            </Pressable>
          </View>
        ))}
        {left > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add screenshots from your photos"
            onPress={() => void add()}
            style={[styles.thumb, styles.add]}
          >
            <ImagePlus size={22} strokeWidth={1.8} color={colors.textSecondary} />
            <Text style={styles.addText}>Add</Text>
          </Pressable>
        )}
      </View>
      {problem && (
        <Text accessibilityRole="alert" style={styles.problem}>
          {problem}
        </Text>
      )}
      <ScreenshotViewer ids={ids} index={viewing} onChange={setViewing} />
    </View>
  );
}

// Full screen, one at a time; arrows when there are more.
function ScreenshotViewer({
  ids,
  index,
  onChange,
}: {
  ids: string[];
  index: number | null;
  onChange: (index: number | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const open = index !== null && index < ids.length;
  const uri = open ? screenshotUri(ids[index]) : null;
  return (
    <Modal visible={open} animationType="fade" onRequestClose={() => onChange(null)}>
      <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.viewerBar}>
          <Text style={styles.viewerCount}>{open ? `${index + 1} of ${ids.length}` : ''}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close screenshot"
            onPress={() => onChange(null)}
            style={styles.viewerButton}
          >
            <X size={20} strokeWidth={2.4} color={colors.text} />
          </Pressable>
        </View>
        {uri ? (
          <Image source={{ uri }} style={styles.fullImage} resizeMode="contain" />
        ) : (
          <Text style={[text.secondary, styles.fullMissing]}>This screenshot is missing.</Text>
        )}
        {open && ids.length > 1 && (
          <View style={styles.viewerBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous screenshot"
              disabled={index === 0}
              onPress={() => onChange(index - 1)}
              style={[styles.viewerButton, index === 0 && styles.dimmed]}
            >
              <ChevronLeft size={22} color={colors.text} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next screenshot"
              disabled={index === ids.length - 1}
              onPress={() => onChange(index + 1)}
              style={[styles.viewerButton, index === ids.length - 1 && styles.dimmed]}
            >
              <ChevronRight size={22} color={colors.text} />
            </Pressable>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: radius.sm,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.border,
  },
  missing: { alignItems: 'center', justifyContent: 'center' },
  missingText: { fontFamily: fonts.semibold, fontSize: 10, color: colors.textMuted },
  add: { alignItems: 'center', justifyContent: 'center', gap: 2, borderStyle: 'dashed' },
  addText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.negative,
  },
  problem: { ...text.caption, color: colors.negative },
  viewer: { flex: 1, backgroundColor: colors.background },
  viewerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  viewerCount: { ...text.caption },
  viewerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  dimmed: { opacity: 0.3 },
  fullImage: { flex: 1, width: '100%' },
  fullMissing: { flex: 1, textAlign: 'center', paddingTop: spacing.xxl },
});
