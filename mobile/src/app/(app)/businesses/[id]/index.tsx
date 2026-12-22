import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { RatingStars } from '@/components/rating-stars';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useBusinessTargets, useMyBusinesses } from '@/features/businesses/queries';
import { useTheme } from '@/hooks/use-theme';

type Target = components['schemas']['Target'];

export default function BusinessTargetsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const targets = useBusinessTargets(id);
  // Already loaded on the way here; the name is only for the title.
  const business = useMyBusinesses().data?.find((item) => item.id === id);
  const items = useMemo(() => targets.data?.pages.flatMap((page) => page.data ?? []) ?? [], [targets.data]);

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: business?.name ?? '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <FlatList
          data={items}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (targets.hasNextPage && !targets.isFetchingNextPage) targets.fetchNextPage();
          }}
          ListHeaderComponent={
            items.length ? (
              <View style={styles.header}>
                <ThemedText type="subtitle" accessibilityRole="header">
                  {t('owner.locationsTitle')}
                </ThemedText>
                <ThemedText themeColor="textSecondary">{t('owner.locationsIntro')}</ThemedText>
              </View>
            ) : null
          }
          ListFooterComponent={targets.isFetchingNextPage ? <ActivityIndicator style={styles.more} /> : null}
          keyExtractor={(item, index) => item.id ?? String(index)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <LocationCard
              target={item}
              onPress={id && item.id ? () => router.push(`/businesses/${id}/targets/${item.id}`) : undefined}
            />
          )}
          ListEmptyComponent={
            targets.isPending ? (
              <View
                style={styles.skeletons}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('common.loading')}>
                {[0, 1, 2].map((i) => (
                  <Card key={i} style={styles.skeleton}>
                    <Skeleton width="55%" height={16} />
                    <Skeleton width="40%" height={12} />
                    <Skeleton width={120} height={14} />
                  </Card>
                ))}
              </View>
            ) : targets.isError ? (
              <QueryError onRetry={() => targets.refetch()} retrying={targets.isRefetching} />
            ) : (
              <EmptyState icon="map-pin" title={t('owner.noLocations')} body={t('owner.noLocationsBody')} />
            )
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function LocationCard({ target, onPress }: { target: Target; onPress?: () => void }) {
  const { t } = useTranslation();
  const count = target.review_count ?? 0;
  const average = target.average_rating;
  const rating =
    average != null && count > 0
      ? t('rating.summary', { rating: average.toFixed(1), count })
      : t('rating.noReviewsYet');
  return (
    <Card onPress={onPress} accessibilityLabel={`${target.name ?? ''}, ${rating}`} style={styles.row}>
      <View style={styles.text}>
        <ThemedText type="headline" numberOfLines={2}>
          {target.name}
        </ThemedText>
        {target.address_text ? (
          <View style={styles.address}>
            <Icon name="map-pin" size={14} color="textSecondary" />
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.flex}>
              {target.address_text}
            </ThemedText>
          </View>
        ) : null}
        {average != null && count > 0 ? (
          <View style={styles.rating}>
            <RatingStars rating={average} size={14} />
            <ThemedText type="smallBold">{average.toFixed(1)}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('account.reviewCount', { count })}
            </ThemedText>
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            {t('rating.noReviewsYet')}
          </ThemedText>
        )}
      </View>
      <Icon name="chevron-right" size={20} color="textTertiary" />
    </Card>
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
    gap: Spacing.one,
    paddingBottom: Spacing.one,
  },
  skeletons: {
    gap: Spacing.three,
  },
  skeleton: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  text: {
    flex: 1,
    gap: Spacing.one,
  },
  address: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.half,
  },
  more: {
    padding: Spacing.four,
  },
  flex: {
    flex: 1,
  },
});
