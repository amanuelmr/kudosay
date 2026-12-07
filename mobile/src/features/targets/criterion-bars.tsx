import { StyleSheet, View } from 'react-native';

import { RatingBar } from '@/components/rating-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type Criterion = {
  code?: string;
  name?: string;
  average?: number;
  count?: number;
};

/** Average score per criterion ("Service", "Value"), each out of 5. */
export function CriterionBars({ criteria }: { criteria: Criterion[] }) {
  if (criteria.length === 0) return null;

  return (
    <View style={styles.container}>
      {criteria.map((criterion, index) => (
        <View key={criterion.code ?? criterion.name ?? index} style={styles.row}>
          <View style={styles.labelRow}>
            <ThemedText type="small" style={styles.label}>
              {criterion.name ?? criterion.code}
            </ThemedText>
            <ThemedText type="smallBold">{criterion.average != null ? criterion.average.toFixed(1) : '—'}</ThemedText>
          </View>
          {/* RatingBar fills a row's width, so it sits in one. */}
          <View style={styles.barRow}>
            <RatingBar fraction={(criterion.average ?? 0) / 5} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.twoHalf,
  },
  row: {
    gap: 6,
  },
  // The name gets the full width and wraps: Amharic criterion names run longer.
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  label: {
    flex: 1,
  },
  barRow: {
    flexDirection: 'row',
  },
});
