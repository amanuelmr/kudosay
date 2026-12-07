import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { useRequireSignIn } from '@/auth/use-require-sign-in';
import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { Icon, type IconName } from '@/components/icon';
import { PhotoViewer, type ViewerPhoto } from '@/components/photo-viewer';
import { RatingStars } from '@/components/rating-stars';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { shareReview } from '@/features/share/share';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/format';
import { useSettings } from '@/lib/settings';
import { useToggleHelpful } from './queries';

type ListedReview = components['schemas']['ListedReview'];
type VerificationLevel = components['schemas']['VerificationLevel'];

// Long reviews collapse (docs/frontend-handoff.md §4) — a character count is
// a simpler, good-enough proxy for "~5 lines" than measuring real layout.
const COLLAPSE_AT_CHARS = 280;

// Only receipt_submitted and above count as verified (docs/verification-model.md).
const VERIFIED_LEVELS: ReadonlySet<VerificationLevel> = new Set([
  'receipt_submitted',
  'location_verified',
  'partner_verified',
]);

export function ReviewCard({ review, targetId, targetName }: { review: ListedReview; targetId: string; targetName: string }) {
  const [expanded, setExpanded] = useState(false);
  const [photosRequested, setPhotosRequested] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number>();
  const { dataSaver } = useSettings();
  const toggleHelpful = useToggleHelpful(targetId);
  const requireSignIn = useRequireSignIn();
  const { t } = useTranslation();
  const theme = useTheme();

  const name = review.reviewer_erased ? t('review.formerMember') : (review.reviewer_name ?? t('review.anonymous'));
  const rating = review.overall_rating ?? 0;
  const body = review.body ?? '';
  const isLong = body.length > COLLAPSE_AT_CHARS;
  const shownBody = isLong && !expanded ? `${body.slice(0, COLLAPSE_AT_CHARS).trimEnd()}…` : body;
  const verified = !!review.verification_level && VERIFIED_LEVELS.has(review.verification_level);
  const photos: ViewerPhoto[] = (review.media ?? [])
    .filter((item) => item.id && item.url)
    .map((item) => ({ id: item.id!, url: item.url!, thumbUrl: item.thumb_url ?? undefined }));
  const meta = [
    review.created_at ? formatDate(review.created_at) : undefined,
    review.edited_at ? t('review.edited') : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.card}>
      <View style={styles.author}>
        <Avatar name={name} size={36} />
        <View style={styles.authorText}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {name}
          </ThemedText>
          {review.reviewer_review_count ? (
            <ThemedText type="caption" themeColor="textSecondary">
              {t('account.reviewCount', { count: review.reviewer_review_count })}
            </ThemedText>
          ) : null}
        </View>
      </View>

      <View style={styles.ratingRow}>
        <RatingStars rating={rating} size={14} />
        {meta ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {meta}
          </ThemedText>
        ) : null}
      </View>

      {verified ? <Badge label={t('review.verifiedVisit')} tone="verified" /> : null}
      <DisclosureLabel review={review} />

      {review.title ? <ThemedText type="headline">{review.title}</ThemedText> : null}
      {body ? <ThemedText>{shownBody}</ThemedText> : null}
      {isLong ? (
        <Pressable onPress={() => setExpanded((prev) => !prev)} accessibilityRole="button" hitSlop={8}>
          <ThemedText type="linkPrimary">{t(expanded ? 'review.showLess' : 'review.readMore')}</ThemedText>
        </Pressable>
      ) : null}

      {photos.length > 0 ? (
        dataSaver && !photosRequested ? (
          // Data saver: nothing is downloaded until the reader asks.
          <Pressable onPress={() => setPhotosRequested(true)} accessibilityRole="button" style={styles.photosButton}>
            <Icon name="image" size={16} color="primaryText" />
            <ThemedText type="linkPrimary">{t('review.showPhotos', { count: photos.length })}</ThemedText>
          </Pressable>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.photosScroll}
            contentContainerStyle={styles.photos}>
            {photos.map((photo, index) => (
              <Pressable
                key={photo.id}
                onPress={() => setViewerIndex(index)}
                accessibilityRole="imagebutton"
                accessibilityLabel={t('photos.open', { index: index + 1, count: photos.length })}>
                <Image
                  source={{ uri: photo.thumbUrl ?? photo.url }}
                  transition={150}
                  style={[styles.thumbnail, { backgroundColor: theme.backgroundElement }]}
                />
              </Pressable>
            ))}
          </ScrollView>
        )
      ) : null}

      {viewerIndex !== undefined ? (
        <PhotoViewer photos={photos} initialIndex={viewerIndex} onClose={() => setViewerIndex(undefined)} />
      ) : null}

      {review.business_response ? (
        <View style={[styles.response, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.responseTitle}>
            <Icon name="reply" size={15} color="text" />
            <ThemedText type="smallBold">{t('review.ownerResponse')}</ThemedText>
            {review.business_response.created_at ? (
              <ThemedText type="caption" themeColor="textSecondary">
                {formatDate(review.business_response.created_at)}
              </ThemedText>
            ) : null}
          </View>
          <ThemedText type="small">{review.business_response.body}</ThemedText>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Action
          icon="thumbs-up"
          label={review.helpful_count ? `${t('review.helpful')} · ${review.helpful_count}` : t('review.helpful')}
          color={review.viewer_voted ? 'text' : 'textSecondary'}
          filled={!!review.viewer_voted}
          selected={!!review.viewer_voted}
          disabled={toggleHelpful.isPending}
          onPress={() =>
            requireSignIn(
              () => review.id && toggleHelpful.mutate({ reviewId: review.id, voted: !!review.viewer_voted }),
              'vote'
            )
          }
        />
        <Action icon="share" label={t('common.share')} onPress={() => shareReview(review, targetName)} />
        <Action
          icon="flag"
          label={t('report.action')}
          onPress={() => requireSignIn(() => review.id && router.push(`/review/${review.id}/report`), 'report')}
        />
      </View>
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  color = 'textSecondary',
  filled,
  selected,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: ThemeColor;
  filled?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Icon name={icon} size={16} color={color} filled={filled} />
      <ThemedText type="small" themeColor={color}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

// Required on every public surface (docs/moderation-policy.md §6): any
// incentive or material connection other than `none` is labeled, never hidden.
function DisclosureLabel({ review }: { review: ListedReview }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const incentive = review.incentive_type && review.incentive_type !== 'none' ? review.incentive_type : undefined;
  const connection =
    review.material_connection && review.material_connection !== 'none' ? review.material_connection : undefined;
  if (!incentive && !connection) return null;

  return (
    <View style={[styles.disclosure, { backgroundColor: theme.warningContainer }]} accessibilityRole="text">
      <Icon name="info" size={16} color="warning" />
      <View style={styles.disclosureText}>
        {incentive ? (
          <ThemedText type="smallBold" themeColor="warning">
            {t('disclosure.badgeIncentive', { value: t(`disclosure.incentive.${incentive}`) })}
          </ThemedText>
        ) : null}
        {connection ? (
          <ThemedText type="smallBold" themeColor="warning">
            {t('disclosure.badgeConnection', { value: t(`disclosure.connection.${connection}`) })}
          </ThemedText>
        ) : null}
        {review.disclosure_details ? <ThemedText type="small">{review.disclosure_details}</ThemedText> : null}
      </View>
    </View>
  );
}

/** Review-shaped placeholders while the list loads. */
export function ReviewCardSkeletons({ count = 2 }: { count?: number }) {
  return (
    <View style={styles.skeletons}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.skeleton}>
          <View style={styles.author}>
            <Skeleton width={36} height={36} radius={18} />
            <Skeleton width="40%" height={14} />
          </View>
          <Skeleton width="30%" height={12} />
          <Skeleton height={14} />
          <Skeleton width="85%" height={14} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  authorText: {
    flex: 1,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  photosButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    minHeight: 44,
  },
  photosScroll: {
    marginHorizontal: -Spacing.four,
  },
  photos: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  thumbnail: {
    width: 88,
    height: 88,
    borderRadius: Radius.md,
  },
  response: {
    borderRadius: Radius.md,
    padding: Spacing.twoHalf,
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  responseTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  disclosure: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.twoHalf,
  },
  disclosureText: {
    flex: 1,
    gap: Spacing.half,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  pressed: {
    opacity: 0.6,
  },
  skeletons: {
    gap: Spacing.four,
    paddingVertical: Spacing.three,
  },
  skeleton: {
    gap: Spacing.two,
  },
});
