import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { criteriaView } from '../form-steps';
import { useCriteria } from '../queries';
import { StarPicker } from '../star-picker';

export function CriteriaStep({
  categoryId,
  scores,
  onChange,
}: {
  categoryId: string | undefined;
  scores: Record<string, number>;
  onChange: (code: string, rating: number) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const criteria = useCriteria(categoryId);

  const heading = (
    <View style={styles.heading}>
      <ThemedText type="subtitle" accessibilityRole="header">
        {t('review.criteriaTitle')}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {t('review.criteriaBody')}
      </ThemedText>
    </View>
  );

  const view = criteriaView(criteria);

  if (view === 'loading') {
    return (
      <View style={styles.container} accessibilityLabel={t('common.loading')}>
        {heading}
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.skeleton}>
            <Skeleton width="45%" height={16} />
            <Skeleton width={210} height={30} />
          </View>
        ))}
      </View>
    );
  }

  // Nothing to rate here, or the list never loaded: the step can be skipped
  // either way (required criteria only block Next once they're known).
  if (view !== 'pickers') {
    return (
      <View style={styles.container}>
        {heading}
        <View style={[styles.note, { backgroundColor: theme.backgroundElement }]}>
          <Icon name="info" size={16} color="textSecondary" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.noteText}>
            {t(view === 'error' ? 'review.criteriaError' : 'review.criteriaNone')}
          </ThemedText>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {heading}
      <View>
        {(criteria.data ?? []).map((criterion, index) => (
          <View
            key={criterion.code ?? index}
            style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
            <View style={styles.label}>
              <ThemedText type="headline" style={styles.name}>
                {criterion.name}
              </ThemedText>
              {criterion.required === false ? (
                <ThemedText type="caption" themeColor="textSecondary">
                  {t('common.optional')}
                </ThemedText>
              ) : null}
            </View>
            {/* The stars' 44pt touch targets hang a little past the text edge. */}
            <View style={styles.stars}>
              <StarPicker
                value={criterion.code ? scores[criterion.code] : undefined}
                onChange={(rating) => criterion.code && onChange(criterion.code, rating)}
                size={30}
                label={criterion.name ?? t('review.criterion')}
              />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  heading: {
    gap: Spacing.one,
  },
  row: {
    gap: Spacing.one,
    paddingVertical: Spacing.twoHalf,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
  },
  name: {
    flexShrink: 1,
  },
  stars: {
    marginLeft: -7,
  },
  skeleton: {
    gap: Spacing.two,
    paddingVertical: Spacing.twoHalf,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.twoHalf,
  },
  noteText: {
    flex: 1,
  },
});
