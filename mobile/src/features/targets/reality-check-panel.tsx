import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { RatingBar } from '@/components/rating-bar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type RealityCheck = components['schemas']['RealityCheck'];

// Only small samples get a caveat (confidence from server/internal/ratings).
const CAVEAT_KEYS: Partial<Record<NonNullable<RealityCheck['confidence']>, string>> = {
  none: 'realityCheck.caveatNone',
  low: 'realityCheck.caveatLow',
};

const EXPECTATIONS = ['better', 'as_expected', 'worse', 'very_different'] as const;

export function RealityCheckPanel({ realityCheck }: { realityCheck: RealityCheck }) {
  const { t } = useTranslation();
  const percentages = realityCheck.expectation_distribution?.percentages;
  const caveatKey = realityCheck.confidence ? CAVEAT_KEYS[realityCheck.confidence] : undefined;
  const socialCount = realityCheck.social_review_count ?? 0;

  return (
    <Card style={styles.card}>
      <View style={styles.titleRow}>
        <Icon name="eye" size={18} color="text" />
        <ThemedText type="headline" accessibilityRole="header">
          {t('realityCheck.title')}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {t('realityCheck.question')}
      </ThemedText>

      {percentages ? (
        <View style={styles.bars}>
          {percentages.matched_or_better != null ? (
            <ThemedText type="headline">
              {t('realityCheck.matched', { percent: percentages.matched_or_better.toFixed(0) })}
            </ThemedText>
          ) : null}
          {EXPECTATIONS.map((key) => {
            const value = percentages[key];
            if (value == null) return null;
            return (
              <View key={key} style={styles.bar}>
                <View style={styles.labelRow}>
                  <ThemedText type="small" style={styles.barLabel}>
                    {t(`review.expectation.${key}`)}
                  </ThemedText>
                  <ThemedText type="smallBold">{value.toFixed(0)}%</ThemedText>
                </View>
                {/* RatingBar fills a row's width, so it sits in one. */}
                <View style={styles.barRow}>
                  <RatingBar fraction={value / 100} />
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        // Below 5 social-discovery answers the API withholds percentages
        // (server/internal/ratings); its English `note` explains that, so the same
        // facts are stated here in the user's language instead.
        <ThemedText type="small">
          {socialCount > 0 ? t('realityCheck.notEnough', { count: socialCount }) : t('realityCheck.noneYet')}
        </ThemedText>
      )}

      {realityCheck.trend_available &&
      realityCheck.recent_trend != null &&
      realityCheck.recent_average != null &&
      realityCheck.historical_average != null ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('realityCheck.trend', {
            recent: realityCheck.recent_average.toFixed(1),
            overall: realityCheck.historical_average.toFixed(1),
            arrow: realityCheck.recent_trend > 0 ? '▲' : realityCheck.recent_trend < 0 ? '▼' : '–',
            delta: Math.abs(realityCheck.recent_trend).toFixed(1),
          })}
        </ThemedText>
      ) : null}

      {caveatKey ? (
        <ThemedText type="caption" themeColor="textSecondary">
          {t(caveatKey)}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  bars: {
    gap: Spacing.twoHalf,
    marginTop: Spacing.one,
  },
  bar: {
    gap: 6,
  },
  // The label gets the full width and wraps: Amharic labels run longer.
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  barLabel: {
    flex: 1,
  },
  barRow: {
    flexDirection: 'row',
  },
});
