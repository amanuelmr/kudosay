import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/card';
import { RatingStars } from '@/components/rating-stars';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CriterionBars } from './criterion-bars';
import { RatingHistogram } from './rating-histogram';

type TargetStats = components['schemas']['TargetStats'];

export type RatingSummaryProps = {
  stats: TargetStats;
  selectedRating?: number;
  onSelectRating: (rating: number | undefined) => void;
};

/** The place's average, how ratings spread across 1–5 stars, and per-criterion scores. */
export function RatingSummary({ stats, selectedRating, onSelectRating }: RatingSummaryProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const average = stats.average ?? 0;
  const count = stats.review_count ?? 0;
  const criteria = stats.criterion_averages ?? [];

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View
          style={styles.average}
          accessible
          accessibilityLabel={t('rating.summary', { rating: average.toFixed(1), count })}>
          <ThemedText style={styles.averageNumber}>{average.toFixed(1)}</ThemedText>
          <RatingStars rating={average} size={14} />
          <ThemedText type="small" themeColor="textSecondary">
            {t('account.reviewCount', { count })}
          </ThemedText>
        </View>
        <RatingHistogram
          distribution={stats.distribution ?? []}
          selectedRating={selectedRating}
          onSelectRating={onSelectRating}
        />
      </View>

      {stats.recommend_percent != null ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('place.recommend', { percent: Math.round(stats.recommend_percent) })}
        </ThemedText>
      ) : null}

      {criteria.length > 0 ? (
        <View style={[styles.criteria, { borderTopColor: theme.border }]}>
          <CriterionBars criteria={criteria} />
        </View>
      ) : null}
    </Card>
  );
}

export function RatingSummarySkeleton() {
  return <Skeleton height={176} radius={16} />;
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
  },
  average: {
    alignItems: 'center',
    gap: Spacing.one,
    minWidth: 96,
  },
  averageNumber: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: 700,
    fontVariant: ['tabular-nums'],
  },
  criteria: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three,
  },
});
