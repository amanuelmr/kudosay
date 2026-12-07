import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { categoryIcon } from '@/features/categories/category-style';
import { AddPlaceLink } from '@/features/places/add-place-link';
import { categoryName } from '@/features/targets/category-name';
import { CATEGORY_PAGE_SIZE, useCategories, useCategoryTargets } from '@/features/targets/queries';
import { TargetCard } from '@/features/targets/target-card';
import { TargetListSeparator, TargetListSkeleton } from '@/features/targets/target-list';
import { useTheme } from '@/hooks/use-theme';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const categories = useCategories();
  const targets = useCategoryTargets(id);
  const category = categories.data?.find((c) => c.id === id);
  // A generic label while categories load or fail, so the title and the
  // search button's label are never empty.
  const name = categoryName(category) ?? t('search.category');

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{
          title: '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.background },
          headerRight: () => (
            <Pressable
              onPress={() => router.navigate({ pathname: '/explore', params: { category: id, request: String(Date.now()) } })}
              accessibilityRole="button"
              accessibilityLabel={t('category.search', { name })}
              hitSlop={12}>
              <Icon name="search" size={22} color="text" />
            </Pressable>
          ),
        }}
      />
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <FlatList
          data={targets.data ?? []}
          keyExtractor={(item, index) => item.id ?? String(index)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.header}>
              <ThemedText type="title" accessibilityRole="header">
                {name}
              </ThemedText>
              {targets.isSuccess && targets.data.length > 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {targets.data.length >= CATEGORY_PAGE_SIZE
                    ? t('category.subtitleTop', { count: targets.data.length })
                    : t('category.subtitle', { count: targets.data.length })}
                </ThemedText>
              ) : null}
            </View>
          }
          ItemSeparatorComponent={TargetListSeparator}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <TargetCard target={item} layout="list" onPress={() => router.push(`/target/${item.slug ?? item.id}`)} />
            </View>
          )}
          ListEmptyComponent={
            targets.isPending ? (
              <TargetListSkeleton />
            ) : targets.isError ? (
              <QueryError onRetry={() => targets.refetch()} retrying={targets.isRefetching} />
            ) : (
              <View style={styles.empty}>
                <EmptyState icon={categoryIcon(category?.code)} title={t('category.empty')} body={t('category.emptyBody')} />
                <AddPlaceLink categoryId={id} />
              </View>
            )
          }
        />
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
  list: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
  },
  header: {
    gap: Spacing.one,
    paddingBottom: Spacing.three,
  },
  row: {
    paddingVertical: Spacing.twoHalf,
  },
  empty: {
    marginHorizontal: -Spacing.four,
  },
});
