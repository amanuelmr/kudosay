import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { QueryError } from '@/components/query-error';
import { RatingStars } from '@/components/rating-stars';
import { SegmentedControl } from '@/components/segmented-control';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { OwnerReviewCard } from '@/features/businesses/owner-review-card';
import { useTarget, useTargetReviews } from '@/features/targets/queries';
import { useTheme } from '@/hooks/use-theme';

type Filter = 'all' | 'unanswered';

export default function BusinessTargetReviewsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  // KeyboardAvoidingView measures from the top of the screen below the
  // header, but the keyboard's position is from the top of the window.
  const frameRef = useRef<View>(null);
  const [frameTop, setFrameTop] = useState(0);
  const { bottom } = useSafeAreaInsets();
  const { targetId } = useLocalSearchParams<{ targetId: string }>();
  const target = useTarget(targetId!);
  const reviews = useTargetReviews(targetId, { sort: 'newest' });
  const [filter, setFilter] = useState<Filter>('all');
  const all = useMemo(() => reviews.data?.pages.flatMap((page) => page.data ?? []) ?? [], [reviews.data]);
  const unanswered = all.filter((review) => !review.business_response).length;
  const items = filter === 'unanswered' ? all.filter((review) => !review.business_response) : all;
  const count = target.data?.review_count ?? 0;
  const average = target.data?.average_rating;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: target.data?.name ?? '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      {/* Lifts a response being written above the keyboard. */}
      <View
        ref={frameRef}
        style={styles.container}
        onLayout={() => frameRef.current?.measureInWindow((_x, y) => setFrameTop(y))}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior="padding"
          keyboardVerticalOffset={frameTop - bottom}>
          <SafeAreaView style={styles.container} edges={['bottom']}>
            <FlatList
              data={items}
              keyExtractor={(item, index) => item.id ?? String(index)}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
              onEndReachedThreshold={0.5}
              onEndReached={() => {
                if (reviews.hasNextPage && !reviews.isFetchingNextPage) reviews.fetchNextPage();
              }}
              ListHeaderComponent={
                <View style={styles.header}>
                  <Card style={styles.summary}>
                    {target.isPending ? (
                      <>
                        <Skeleton width="50%" height={18} />
                        <Skeleton width={140} height={14} />
                      </>
                    ) : (
                      <>
                        <View style={styles.summaryRow}>
                          {average != null && count > 0 ? (
                            <View
                              style={styles.rating}
                              accessible
                              accessibilityLabel={t('rating.summary', { rating: average.toFixed(1), count })}>
                              <ThemedText type="subtitle">{average.toFixed(1)}</ThemedText>
                              <View>
                                <RatingStars rating={average} size={14} />
                                <ThemedText type="caption" themeColor="textSecondary">
                                  {t('account.reviewCount', { count })}
                                </ThemedText>
                              </View>
                            </View>
                          ) : (
                            <ThemedText themeColor="textSecondary" style={styles.flex}>
                              {t('rating.noReviewsYet')}
                            </ThemedText>
                          )}
                          <Button
                            title={t('owner.viewPublic')}
                            variant="ghost"
                            size="medium"
                            icon="eye"
                            onPress={() => router.push(`/target/${target.data?.slug || targetId}`)}
                          />
                        </View>
                        {unanswered > 0 ? (
                          <ThemedText type="small" themeColor="textSecondary">
                            {t('owner.unansweredCount', { count: unanswered })}
                          </ThemedText>
                        ) : null}
                      </>
                    )}
                  </Card>
                  {all.length > 0 ? (
                    <SegmentedControl
                      accessibilityLabel={t('owner.filterLabel')}
                      options={[
                        { value: 'all' as Filter, label: t('owner.filterAll') },
                        { value: 'unanswered' as Filter, label: t('owner.filterUnanswered') },
                      ]}
                      value={filter}
                      onChange={setFilter}
                    />
                  ) : null}
                </View>
              }
              renderItem={({ item }) => <OwnerReviewCard review={item} targetId={targetId!} />}
              ListEmptyComponent={
                reviews.isPending ? (
                  <View
                    style={styles.skeletons}
                    accessible
                    accessibilityRole="progressbar"
                    accessibilityLabel={t('common.loading')}>
                    {[0, 1].map((i) => (
                      <Card key={i} style={styles.skeleton}>
                        <View style={styles.summaryRow}>
                          <Skeleton width={36} height={36} radius={18} />
                          <Skeleton width="40%" height={14} />
                        </View>
                        <Skeleton width="90%" height={14} />
                        <Skeleton width="70%" height={14} />
                      </Card>
                    ))}
                  </View>
                ) : reviews.isError ? (
                  <QueryError onRetry={() => reviews.refetch()} retrying={reviews.isRefetching} />
                ) : filter === 'unanswered' && all.length > 0 && !reviews.hasNextPage ? (
                  <EmptyState icon="check" title={t('owner.allAnswered')} body={t('owner.allAnsweredBody')} />
                ) : filter === 'unanswered' && reviews.hasNextPage ? (
                  <ActivityIndicator style={styles.more} />
                ) : (
                  <EmptyState icon="message" title={t('rating.noReviewsYet')} body={t('owner.noReviewsBody')} />
                )
              }
              ListFooterComponent={reviews.isFetchingNextPage ? <ActivityIndicator style={styles.more} /> : null}
            />
          </SafeAreaView>
        </KeyboardAvoidingView>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    flexGrow: 1,
    padding: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.three,
  },
  header: {
    gap: Spacing.three,
  },
  summary: {
    gap: Spacing.two,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  rating: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  skeletons: {
    gap: Spacing.three,
  },
  skeleton: {
    gap: Spacing.two,
  },
  more: {
    padding: Spacing.four,
  },
  flex: {
    flex: 1,
  },
});
