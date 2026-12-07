import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { RatingBar } from '@/components/rating-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type RatingHistogramProps = {
  /** Counts for 1★..5★, index 0 = 1 star. */
  distribution: number[];
  selectedRating?: number;
  onSelectRating: (rating: number | undefined) => void;
};

// Each bar is a real button, not just a visual — tapping filters the review
// list to that star rating, per docs/frontend-handoff.md §6 (accessible name
// "Filter: 2-star reviews, 14 reviews"; announce applied filters).
export function RatingHistogram({ distribution, selectedRating, onSelectRating }: RatingHistogramProps) {
  const { t } = useTranslation();
  const total = distribution.reduce((sum, count) => sum + count, 0);

  return (
    <View style={styles.container}>
      {[5, 4, 3, 2, 1].map((rating) => {
        const count = distribution[rating - 1] ?? 0;
        const selected = selectedRating === rating;
        // With one rating picked, the others step back so the choice reads at a glance.
        const dimmed = selectedRating !== undefined && !selected;
        return (
          <Pressable
            key={rating}
            onPress={() => onSelectRating(selected ? undefined : rating)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={t('place.filterByRating', { rating, count })}
            style={({ pressed }) => [styles.row, (dimmed || pressed) && styles.dimmed]}>
            <ThemedText type={selected ? 'smallBold' : 'small'} style={styles.label}>
              {rating}
            </ThemedText>
            <RatingBar fraction={total ? count / total : 0} height={8} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    // Each row is a button, so it gets the full 44pt tap target
    // (docs/frontend-handoff.md). hitSlop would overlap the next row's.
    minHeight: 44,
  },
  dimmed: {
    opacity: 0.4,
  },
  // A minimum, not a fixed width, so the digit isn't clipped at large text sizes.
  label: {
    minWidth: 10,
    textAlign: 'center',
  },
});
