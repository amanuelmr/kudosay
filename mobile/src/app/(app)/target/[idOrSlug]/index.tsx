import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useRequireSignIn } from '@/auth/use-require-sign-in';
import { CachedDataBanner } from '@/components/cached-data-banner';
import { EmptyState } from '@/components/empty-state';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { ClaimEntry } from '@/features/businesses/claim-entry';
import { PlaceHeader, PlaceHeaderSkeleton } from '@/features/targets/place-header';
import { RatingSummary, RatingSummarySkeleton } from '@/features/targets/rating-summary';
import { RealityCheckPanel } from '@/features/targets/reality-check-panel';
import { RecentPrices } from '@/features/targets/recent-prices';
import {
  useCategories,
  usePriceSummary,
  useRealityCheck,
  useTarget,
  useTargetReviews,
  useTargetStats,
  type ReviewSort,
} from '@/features/targets/queries';
import { ReviewCard, ReviewCardSkeletons } from '@/features/targets/review-card';
import { TargetListSeparator } from '@/features/targets/target-list';
import { categoryName } from '@/features/targets/category-name';
import { FilterChip } from '@/features/search/filter-chip';
import { WriteReviewCta } from '@/features/reviews/write-review-cta';
import { useSavedPlaces } from '@/features/saved/use-saved-places';
import { shareTarget } from '@/features/share/share';
import { useTheme } from '@/hooks/use-theme';

const REALITY_CHECK_CATEGORY_CODE = 'restaurant_cafe';

const SORT_OPTIONS: ReviewSort[] = ['newest', 'highest', 'lowest', 'most_helpful'];

export default function TargetProfileScreen() {
  const { idOrSlug } = useLocalSearchParams<{ idOrSlug: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const requireSignIn = useRequireSignIn();
  const target = useTarget(idOrSlug);
  const saved = useSavedPlaces();
  const categories = useCategories();
  const stats = useTargetStats(target.data?.id);
  const prices = usePriceSummary(target.data?.id);
  const category = categories.data?.find((c) => c.id === target.data?.category_id);
  const showRealityCheck = category?.code === REALITY_CHECK_CATEGORY_CODE;
  const realityCheck = useRealityCheck(showRealityCheck ? target.data?.id : undefined);

  const [sort, setSort] = useState<ReviewSort>('newest');
  const [rating, setRating] = useState<number>();
  const reviews = useTargetReviews(target.data?.id, { sort, rating });
  const reviewItems = useMemo(() => reviews.data?.pages.flatMap((page) => page.data) ?? [], [reviews.data]);

  // The header matches the page so the cover photo reads as the top of the screen.
  const screenOptions = {
    title: '',
    headerShadowVisible: false,
    headerStyle: { backgroundColor: theme.background },
  };

  if (target.isPending) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={screenOptions} />
        <View style={styles.list}>
          <PlaceHeaderSkeleton />
          <View style={styles.section}>
            <RatingSummarySkeleton />
          </View>
        </View>
      </ThemedView>
    );
  }

  // Only when there is nothing to show: a failed refresh of a loaded place
  // keeps the page, and CachedDataBanner says the refresh failed.
  if (!target.data) {
    return (
      <ThemedView style={styles.container}>
        <Stack.Screen options={screenOptions} />
        <View style={styles.list}>
          <ThemedText type="headline">{t('review.loadTargetFailed')}</ThemedText>
          <QueryError onRetry={() => target.refetch()} retrying={target.isRefetching} />
        </View>
      </ThemedView>
    );
  }

  const place = target.data;
  const showAggregates = !stats.data || stats.data.confidence !== 'none';
  const isSaved = saved.isSaved(place.id);

  function toggleSaved() {
    if (!place.id) return;
    saved.toggle({
      id: place.id,
      slug: place.slug,
      name: place.name ?? t('common.unnamed'),
      categoryId: place.category_id,
      area: place.address_text || undefined,
    });
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          ...screenOptions,
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                onPress={toggleSaved}
                accessibilityRole="button"
                accessibilityLabel={t(isSaved ? 'saved.remove' : 'saved.save')}
                accessibilityState={{ selected: isSaved }}
                hitSlop={8}>
                <Icon name="bookmark" size={22} color="text" filled={isSaved} />
              </Pressable>
              <Pressable
                onPress={() => shareTarget(place)}
                accessibilityRole="button"
                accessibilityLabel={t('common.share')}
                hitSlop={8}>
                <Icon name="share" size={22} color="text" />
              </Pressable>
            </View>
          ),
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <FlatList
          data={reviewItems}
          keyExtractor={(item, index) => item.id ?? String(index)}
          contentContainerStyle={styles.list}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (reviews.hasNextPage && !reviews.isFetchingNextPage) reviews.fetchNextPage();
          }}
          ListHeaderComponent={
            <View>
              <View style={styles.top}>
                <CachedDataBanner query={target} />
                <PlaceHeader target={place} categoryLabel={categoryName(category)} categoryCode={category?.code} />
                <Pressable
                  onPress={() =>
                    requireSignIn(() => place.id && router.push(`/target/${place.id}/report`), 'reportPlace')
                  }
                  accessibilityRole="button"
                  hitSlop={8}
                  style={({ pressed }) => [styles.report, pressed && styles.pressed]}>
                  <Icon name="flag" size={16} color="textSecondary" />
                  <ThemedText type="small" themeColor="textSecondary">
                    {t('report.place.action')}
                  </ThemedText>
                </Pressable>
              </View>
              <ClaimEntry place={place} />

              <View style={styles.section}>
                {stats.isPending ? (
                  <RatingSummarySkeleton />
                ) : stats.isError ? (
                  <Card>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('target.statsFailed')}
                    </ThemedText>
                  </Card>
                ) : !showAggregates ? (
                  <Card>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('target.notEnoughReviews')}
                    </ThemedText>
                  </Card>
                ) : stats.data ? (
                  <RatingSummary stats={stats.data} selectedRating={rating} onSelectRating={setRating} />
                ) : null}
              </View>

              {showRealityCheck && realityCheck.data ? (
                <View style={styles.section}>
                  <RealityCheckPanel realityCheck={realityCheck.data} />
                </View>
              ) : null}

              {prices.data ? (
                <View style={styles.section}>
                  <RecentPrices summary={prices.data} />
                </View>
              ) : null}

              <ThemedText type="subtitle" accessibilityRole="header" style={styles.reviewsTitle}>
                {t('place.reviews')}
              </ThemedText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.sortScroll}
                contentContainerStyle={styles.sortRow}>
                {/* A star filter picked from the distribution, shown so it can't go unnoticed. */}
                {rating ? (
                  <FilterChip
                    label={t('place.ratingFilter', { rating })}
                    icon="x"
                    selected
                    onPress={() => setRating(undefined)}
                  />
                ) : null}
                {SORT_OPTIONS.map((option) => (
                  <FilterChip
                    key={option}
                    label={t(`target.sort.${option}`)}
                    selected={sort === option}
                    onPress={() => setSort(option)}
                  />
                ))}
              </ScrollView>
              <TargetListSeparator />
            </View>
          }
          renderItem={({ item }) => (
            <ReviewCard review={item} targetId={place.id ?? ''} targetName={place.name ?? ''} />
          )}
          ItemSeparatorComponent={TargetListSeparator}
          ListEmptyComponent={
            reviews.isPending ? (
              <ReviewCardSkeletons />
            ) : reviews.isError ? (
              <QueryError onRetry={() => reviews.refetch()} retrying={reviews.isRefetching} />
            ) : rating ? (
              <EmptyState
                icon="star"
                title={t('target.noReviewsAtRating')}
                action={{ label: t('place.showAllReviews'), onPress: () => setRating(undefined) }}
              />
            ) : (
              <EmptyState icon="message" title={t('target.beFirst')} body={t('place.beFirstBody')} />
            )
          }
          ListFooterComponent={reviews.isFetchingNextPage ? <ActivityIndicator style={styles.footer} /> : null}
        />

        <WriteReviewCta targetId={place.id} idOrSlug={idOrSlug} />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.four,
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
  },
  // Spaces the offline banner from the cover; nothing when there's no banner.
  top: {
    gap: Spacing.three,
  },
  report: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: Spacing.one,
  },
  pressed: {
    opacity: 0.6,
  },
  section: {
    marginTop: Spacing.four,
  },
  reviewsTitle: {
    marginTop: Spacing.five,
  },
  sortScroll: {
    marginHorizontal: -Spacing.four,
    marginTop: Spacing.twoHalf,
    marginBottom: Spacing.two,
  },
  sortRow: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  footer: {
    paddingVertical: Spacing.three,
  },
});
