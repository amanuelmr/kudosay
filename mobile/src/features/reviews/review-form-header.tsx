import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { categoryIcon } from '@/features/categories/category-style';
import { useTheme } from '@/hooks/use-theme';
import { useSettings } from '@/lib/settings';
import { REVIEW_STEP_NAMES } from './form-steps';

/** Which place is being reviewed, and how far through the form the writer is. */
export function ReviewFormHeader({
  placeName,
  coverUrl,
  categoryCode,
  step,
}: {
  placeName: string;
  coverUrl?: string;
  categoryCode?: string;
  step: number;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { dataSaver } = useSettings();
  const total = REVIEW_STEP_NAMES.length;

  return (
    <View style={styles.container}>
      <View style={styles.place}>
        {coverUrl && !dataSaver ? (
          <Image
            source={{ uri: coverUrl }}
            contentFit="cover"
            accessible={false}
            style={[styles.thumb, { backgroundColor: theme.backgroundElement }]}
          />
        ) : (
          <View style={[styles.thumb, styles.thumbIcon, { backgroundColor: theme.backgroundElement }]}>
            <Icon name={categoryIcon(categoryCode)} size={20} color="textTertiary" strokeWidth={1.6} />
          </View>
        )}
        <ThemedText type="headline" numberOfLines={2} style={styles.placeName}>
          {placeName}
        </ThemedText>
      </View>

      <View
        style={styles.progress}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('review.stepOf', { current: step + 1, total })}
        accessibilityValue={{ min: 1, max: total, now: step + 1 }}>
        <View style={styles.progressLabel}>
          <ThemedText type="caption" themeColor="textSecondary">
            {t('review.stepOf', { current: step + 1, total })}
          </ThemedText>
          <ThemedText type="caption">{t(`review.stepName.${REVIEW_STEP_NAMES[step]}`)}</ThemedText>
        </View>
        <View style={styles.segments}>
          {REVIEW_STEP_NAMES.map((name, index) => (
            <View
              key={name}
              style={[styles.segment, { backgroundColor: index <= step ? theme.primary : theme.backgroundElement }]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
  },
  thumbIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeName: {
    flex: 1,
  },
  progress: {
    gap: 6,
  },
  progressLabel: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  segments: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
});
