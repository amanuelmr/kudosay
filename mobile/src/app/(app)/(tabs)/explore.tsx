import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { categoryIcon } from '@/features/categories/category-style';
import { AddPlaceLink } from '@/features/places/add-place-link';
import { FilterChip } from '@/features/search/filter-chip';
import { FiltersSheet } from '@/features/search/filters-sheet';
import { SEARCH_PAGE_SIZE, useSearchTargets } from '@/features/search/queries';
import type { SearchFilters } from '@/features/search/types';
import { categoryName } from '@/features/targets/category-name';
import { useCategories } from '@/features/targets/queries';
import { TargetCard } from '@/features/targets/target-card';
import { TargetListSeparator, TargetListSkeleton } from '@/features/targets/target-list';
import { useTheme } from '@/hooks/use-theme';

// The one rating a quick chip offers; the sheet has the others.
const QUICK_MIN_RATING = 4;

export default function ExploreScreen() {
  const { t } = useTranslation();
  // `request` is a nonce the caller sets, so opening the same category twice
  // still counts as a new request after the user has cleared its chip.
  const params = useLocalSearchParams<{ category?: string; request?: string }>();
  const categories = useCategories();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilters>(params.category ? { category: params.category } : {});
  const [sheetVisible, setSheetVisible] = useState(false);

  // Explore is a tab and stays mounted, so the initial state above only sees
  // the first category it was opened with. A later one is applied while
  // rendering, the pattern React recommends over an effect for this.
  const categoryRequest = `${params.category ?? ''}:${params.request ?? ''}`;
  const [appliedRequest, setAppliedRequest] = useState(categoryRequest);
  if (categoryRequest !== appliedRequest) {
    setAppliedRequest(categoryRequest);
    if (params.category) setFilters((current) => ({ ...current, category: params.category }));
  }

  // Debounced so typing doesn't fire a rate-limited request per keystroke.
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedQuery(query), 400);
    return () => clearTimeout(timeout);
  }, [query]);

  const searching = debouncedQuery.trim().length >= 2;
  const results = useSearchTargets(debouncedQuery, filters);
  // Discover links over a category id only; the name is derived here rather
  // than stored, so it can never drift from the categories list.
  // Falls back to a generic label while categories load, fail, or don't list
  // the id, so a category filter never goes unshown.
  const selectedCategory = filters.category
    ? (categoryName(categories.data?.find((category) => category.id === filters.category)) ?? t('search.category'))
    : undefined;
  const activeFilterCount = Object.values(filters).filter((value) => value !== undefined).length;

  function clear(key: keyof SearchFilters) {
    setFilters((prev) => ({ ...prev, [key]: undefined }));
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.searchField}>
            <SearchField value={query} onChangeText={setQuery} placeholder={t('search.placeholder')} />
          </View>
          <Button
            title={t('map.open')}
            icon="map"
            variant="secondary"
            size="medium"
            onPress={() => router.push({ pathname: '/map', params: filters.category ? { category: filters.category } : {} })}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.chipsScroll}
          contentContainerStyle={styles.chips}>
          <FilterChip
            icon="sliders"
            label={activeFilterCount ? t('search.filtersCount', { count: activeFilterCount }) : t('search.filters')}
            accessibilityLabel={t('search.filtersLabel', { count: activeFilterCount })}
            selected={activeFilterCount > 0}
            onPress={() => setSheetVisible(true)}
          />
          {selectedCategory ? (
            <FilterChip label={selectedCategory} icon="x" selected onPress={() => clear('category')} />
          ) : null}
          {filters.type ? (
            <FilterChip label={t(`search.type.${filters.type}`)} icon="x" selected onPress={() => clear('type')} />
          ) : null}
          {/* Only once there are results for them to narrow; before a search
              they would toggle with nothing on screen changing. */}
          {searching ? (
            <>
              <FilterChip
                label={t('search.verifiedOnly')}
                selected={!!filters.verified}
                onPress={() => setFilters((prev) => ({ ...prev, verified: prev.verified ? undefined : true }))}
              />
              <FilterChip
                label={t('search.ratingAtLeast', { rating: (filters.minRating ?? QUICK_MIN_RATING).toFixed(1) })}
                selected={filters.minRating !== undefined}
                onPress={() =>
                  setFilters((prev) => ({
                    ...prev,
                    minRating: prev.minRating === undefined ? QUICK_MIN_RATING : undefined,
                  }))
                }
              />
            </>
          ) : null}
        </ScrollView>

        {!searching && selectedCategory ? (
          <EmptyState
            icon="search"
            title={t('search.inCategoryTitle', { name: selectedCategory })}
            body={t('search.inCategoryBody')}
          />
        ) : !searching ? (
          <BrowseCategories />
        ) : results.isPending ? (
          <View style={styles.inset}>
            <TargetListSkeleton />
          </View>
        ) : results.isError ? (
          <QueryError onRetry={() => results.refetch()} retrying={results.isRefetching} />
        ) : results.data.length === 0 ? (
          <ScrollView keyboardShouldPersistTaps="handled">
            <EmptyState
              icon="search"
              title={t('search.noResultsTitle')}
              body={t(activeFilterCount ? 'search.noResultsFiltered' : 'search.noResultsBody', {
                query: debouncedQuery.trim(),
              })}
            />
            <AddPlaceLink name={debouncedQuery.trim()} categoryId={filters.category} />
          </ScrollView>
        ) : (
          <FlatList
            data={results.data}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            keyExtractor={(item, index) => item.id ?? item.slug ?? String(index)}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <ThemedText type="small" themeColor="textSecondary" style={styles.count}>
                {results.data.length >= SEARCH_PAGE_SIZE
                  ? t('search.resultCountMore', { count: results.data.length })
                  : t('search.resultCount', { count: results.data.length })}
              </ThemedText>
            }
            ItemSeparatorComponent={TargetListSeparator}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <TargetCard target={item} layout="list" onPress={() => router.push(`/target/${item.slug ?? item.id}`)} />
              </View>
            )}
            ListFooterComponent={
              <View style={styles.footer}>
                <AddPlaceLink name={debouncedQuery.trim()} categoryId={filters.category} />
              </View>
            }
          />
        )}
      </SafeAreaView>

      <FiltersSheet
        visible={sheetVisible}
        filters={filters}
        onApply={(next) => {
          setFilters(next);
          setSheetVisible(false);
        }}
        onClose={() => setSheetVisible(false)}
      />
    </ThemedView>
  );
}

/** Before a search: the categories to browse, so Explore is never a blank page. */
function BrowseCategories() {
  const { t } = useTranslation();
  const theme = useTheme();
  const categories = useCategories();

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.list}>
      <ThemedText type="headline" accessibilityRole="header" style={styles.browseTitle}>
        {t('search.browseCategories')}
      </ThemedText>
      {categories.isPending ? (
        <TargetListSkeleton rows={4} />
      ) : categories.isError ? (
        <QueryError onRetry={() => categories.refetch()} retrying={categories.isRefetching} />
      ) : (
        // The schema makes id optional; a row without one would open /category/undefined.
        categories.data.filter(hasId).map((category, index) => {
          const name = categoryName(category) ?? t('common.unnamed');
          return (
            <View key={category.id}>
              {index > 0 ? <TargetListSeparator /> : null}
              <Pressable
                onPress={() => router.push(`/category/${category.id}`)}
                accessibilityRole="button"
                accessibilityLabel={name}
                style={({ pressed }) => [styles.categoryRow, pressed && styles.pressed]}>
                <View style={[styles.categoryIcon, { backgroundColor: theme.backgroundElement }]}>
                  <Icon name={categoryIcon(category.code)} size={22} color="text" strokeWidth={1.8} />
                </View>
                <ThemedText type="headline" style={styles.categoryName}>
                  {name}
                </ThemedText>
                <Icon name="chevron-right" size={18} color="textTertiary" />
              </Pressable>
            </View>
          );
        })
      )}
      <View style={styles.footer}>
        <AddPlaceLink />
      </View>
    </ScrollView>
  );
}

function hasId<T extends { id?: string }>(item: T): item is T & { id: string } {
  return !!item.id;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  searchField: {
    flex: 1,
  },
  chipsScroll: {
    flexGrow: 0,
  },
  chips: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  inset: {
    paddingHorizontal: Spacing.four,
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
  },
  count: {
    paddingBottom: Spacing.one,
  },
  row: {
    paddingVertical: Spacing.twoHalf,
  },
  footer: {
    marginHorizontal: -Spacing.four,
    paddingTop: Spacing.four,
  },
  browseTitle: {
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: Spacing.twoHalf,
    minHeight: 64,
  },
  pressed: {
    opacity: 0.6,
  },
  categoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryName: {
    flex: 1,
  },
});
