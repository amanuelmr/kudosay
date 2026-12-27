import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { components } from '@/api/schema';
import { Badge, type BadgeTone } from '@/components/badge';
import { Card } from '@/components/card';
import { Icon, type IconName } from '@/components/icon';
import { RatingStars } from '@/components/rating-stars';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTarget } from '@/features/targets/queries';
import { formatDate } from '@/lib/format';
import { useDeleteReview } from './queries';

type ListedReview = components['schemas']['ListedReview'];
type ModerationStatus = NonNullable<ListedReview['moderation_status']>;

const STATUS_TONES: Record<ModerationStatus, BadgeTone> = {
  pending: 'neutral',
  published: 'neutral',
  under_review: 'warning',
  rejected: 'danger',
  hidden: 'warning',
  removed: 'danger',
};

/**
 * One of the reader's own reviews: which place, their rating and words, and
 * what they can do with it. Anything not yet (or no longer) public says so.
 */
export function MyReviewCard({ review }: { review: ListedReview }) {
  const { t, i18n } = useTranslation();
  const deleteReview = useDeleteReview();
  // The list doesn't carry the place's name, so each card looks its place up
  // (by id; a place visited by slug is cached under that instead). One retry
  // only: a removed place shouldn't leave the title blank for long.
  const target = useTarget(review.target_id ?? '', { enabled: !!review.target_id, retry: 1 });
  const status = review.moderation_status ?? 'pending';
  // The server refuses new evidence on these (server/internal/media/media.go).
  const acceptsEvidence = status !== 'rejected' && status !== 'removed';
  const placeName = target.data?.name ?? t('myReviews.viewPlace');

  function confirmDelete() {
    Alert.alert(t('myReviews.deleteTitle'), t('myReviews.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => review.id && deleteReview.mutate(review.id) },
    ]);
  }

  return (
    <Card style={styles.card}>
      <Pressable
        onPress={() => review.target_id && router.push(`/target/${review.target_id}`)}
        disabled={!review.target_id}
        accessibilityRole="link"
        accessibilityLabel={target.data?.name ? t('myReviews.openPlace', { name: placeName }) : placeName}
        style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
        <ThemedText type="headline" numberOfLines={1} style={styles.placeName}>
          {target.data?.name ?? (target.isLoading ? ' ' : placeName)}
        </ThemedText>
        <Icon name="chevron-right" size={18} color="textTertiary" />
      </Pressable>

      <View style={styles.meta}>
        <RatingStars rating={review.overall_rating ?? 0} size={14} />
        {review.created_at ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {formatDate(review.created_at, i18n.language)}
          </ThemedText>
        ) : null}
        {status !== 'published' ? (
          <Badge label={t(`myReviews.status.${status}`)} tone={STATUS_TONES[status]} />
        ) : null}
      </View>

      {review.title ? <ThemedText type="smallBold">{review.title}</ThemedText> : null}
      {review.body ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={3}>
          {review.body}
        </ThemedText>
      ) : null}

      <View style={styles.actions}>
        <Action
          icon="pencil"
          label={t('common.edit')}
          onPress={() => router.push(`/target/${review.target_id}/review?reviewId=${review.id}`)}
        />
        {acceptsEvidence ? (
          <Action
            icon="receipt"
            label={t('myReviews.evidence')}
            onPress={() => router.push(`/review/${review.id}/evidence`)}
          />
        ) : null}
        <Action
          icon="trash"
          label={t('common.delete')}
          destructive
          disabled={deleteReview.isPending}
          onPress={confirmDelete}
        />
      </View>
    </Card>
  );
}

function Action({
  icon,
  label,
  onPress,
  destructive,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.action,
        { borderColor: theme.border },
        (pressed || disabled) && styles.pressed,
      ]}>
      <Icon name={icon} size={16} color={destructive ? 'danger' : 'text'} />
      <ThemedText type="smallBold" themeColor={destructive ? 'danger' : 'text'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  placeName: {
    flexShrink: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minHeight: 40,
    paddingHorizontal: Spacing.twoHalf,
    borderRadius: 999,
    borderWidth: 1,
  },
});
