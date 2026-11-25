// Line chart of the running total of R (DESIGN.md, A4): chronological, with a
// zero line, no smoothing or fills. Touch or drag on the chart to inspect a
// trade. Drawn with react-native-svg, which works on phones and on the web.
import { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import type { CumulativePoint } from '../stats/performance';
import { colors, fonts, formatDay, formatR, resultColor, spacing, text } from '../theme';

const HEIGHT = 180;
const PAD = { top: 12, right: 12, bottom: 12, left: 44 }; // left leaves room for labels

export function CumulativeRChart({ points }: { points: CumulativePoint[] }) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  if (points.length < 2) {
    return (
      <Text style={text.caption}>At least two trades with a result are needed for a chart.</Text>
    );
  }

  // The vertical range always includes 0, so the zero line is visible and the
  // axis is never cut off in a way that exaggerates changes.
  const values = points.map((point) => point.cumulativeR);
  const maxY = Math.max(0, ...values);
  const minY = Math.min(0, ...values);
  const span = maxY - minY || 1;
  const plotWidth = Math.max(width - PAD.left - PAD.right, 1);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;

  const x = (index: number) => PAD.left + (index / (points.length - 1)) * plotWidth;
  const y = (value: number) => PAD.top + ((maxY - value) / span) * plotHeight;

  // Finds the trade closest to where the finger is.
  function select(event: GestureResponderEvent) {
    const position = (event.nativeEvent.locationX - PAD.left) / plotWidth;
    const index = Math.round(position * (points.length - 1));
    setSelected(Math.min(Math.max(index, 0), points.length - 1));
  }

  const shownIndex = Math.min(selected ?? points.length - 1, points.length - 1);
  const shown = points[shownIndex];

  return (
    <View style={styles.container}>
      <Text style={text.caption}>
        {selected === null ? 'Latest' : `Trade ${shownIndex + 1} of ${points.length}`} ·{' '}
        {formatDay(shown.date)} ·{' '}
        <Text style={{ color: resultColor(shown.resultR) }}>{formatR(shown.resultR)}</Text> · total{' '}
        <Text style={[styles.total, { color: resultColor(shown.cumulativeR) }]}>
          {formatR(shown.cumulativeR)}
        </Text>
      </Text>

      <View
        style={{ height: HEIGHT }}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={select}
        onResponderMove={select}
        accessibilityLabel={`Cumulative R chart, ${points.length} trades, ending at ${formatR(points[points.length - 1].cumulativeR)}`}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            <Line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={y(0)}
              y2={y(0)}
              stroke={colors.border}
              strokeWidth={1}
              strokeDasharray="4 4"
            />
            <Polyline
              points={points.map((point, index) => `${x(index)},${y(point.cumulativeR)}`).join(' ')}
              fill="none"
              stroke={colors.accent}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            <Circle
              cx={x(shownIndex)}
              cy={y(shown.cumulativeR)}
              r={4}
              fill={colors.text}
              stroke={colors.background}
              strokeWidth={2}
            />
          </Svg>
        )}
        {/* Top and bottom labels are skipped when they would just repeat 0R. */}
        {maxY > 0 && (
          <Text style={[styles.axisLabel, { top: PAD.top - 8 }]}>{formatR(maxY, 1)}</Text>
        )}
        <Text style={[styles.axisLabel, { top: y(0) - 8 }]}>0R</Text>
        {minY < 0 && (
          <Text style={[styles.axisLabel, { top: HEIGHT - PAD.bottom - 8 }]}>
            {formatR(minY, 1)}
          </Text>
        )}
      </View>

      <View style={styles.xLabels}>
        <Text style={text.caption}>{formatDay(points[0].date)}</Text>
        <Text style={text.caption}>{formatDay(points[points.length - 1].date)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  total: {
    fontFamily: fonts.bold,
  },
  axisLabel: {
    ...text.caption,
    position: 'absolute',
    left: 0,
    width: PAD.left - 6,
    fontSize: 11,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  xLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: PAD.left,
  },
});
