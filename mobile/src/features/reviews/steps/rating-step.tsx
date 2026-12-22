import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { StarPicker } from '../star-picker';

export function RatingStep({ value, onChange }: { value?: number; onChange: (rating: number) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <ThemedText type="title" accessibilityRole="header" style={styles.center}>
        {t('review.ratingTitle')}
      </ThemedText>
      <StarPicker value={value} onChange={onChange} size={44} label={t('review.ratingLabel')} />
      {/* Always takes the same height, so picking a star doesn't move the stars. */}
      <ThemedText
        type={value ? 'subtitle' : 'default'}
        themeColor={value ? 'text' : 'textSecondary'}
        accessibilityLiveRegion="polite"
        style={[styles.center, styles.verdict]}>
        {value ? t(`review.rating.${value}`) : t('review.ratingHint')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: Spacing.four,
    paddingTop: Spacing.five,
  },
  center: {
    textAlign: 'center',
  },
  verdict: {
    minHeight: 26,
  },
});
