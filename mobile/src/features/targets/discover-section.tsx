import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { QueryError } from '@/components/query-error';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

export type DiscoverSectionProps<T> = {
  /** Left out for rows that need no heading, like Home's categories. */
  title?: string;
  query: UseQueryResult<T[]>;
  /** Without one, the whole section is left out while it has nothing to show. */
  emptyLabel?: string;
  /** Shown under the empty label, e.g. a way to add what's missing. */
  emptyAction?: ReactElement;
  /** Shown while loading, in the shape of the content (skeleton cards). */
  placeholder: ReactElement;
  keyExtractor: (item: T, index: number) => string;
  renderItem: (item: T) => ReactElement;
  /** Gap between items; carousels of cards use a wider one than chips. */
  gap?: number;
  /** A sideways-scrolling row (the default), or two columns that wrap. */
  layout?: 'row' | 'grid';
};

/** Shared loading/error/empty handling for Discover's lists. */
export function DiscoverSection<T>({
  title,
  query,
  emptyLabel,
  emptyAction,
  placeholder,
  keyExtractor,
  renderItem,
  gap = 14,
  layout = 'row',
}: DiscoverSectionProps<T>) {
  if (!emptyLabel && query.isSuccess && query.data.length === 0) return null;

  return (
    <View style={styles.section}>
      {title ? (
        <View style={styles.header}>
          <SectionHeader title={title} />
        </View>
      ) : null}
      {query.isPending ? (
        <View style={styles.inset}>{placeholder}</View>
      ) : query.isError ? (
        <QueryError onRetry={() => query.refetch()} retrying={query.isRefetching} />
      ) : query.data.length === 0 ? (
        <View style={styles.inset}>
          <ThemedText type="small" themeColor="textSecondary">
            {emptyLabel}
          </ThemedText>
          {emptyAction}
        </View>
      ) : layout === 'grid' ? (
        <View style={[styles.inset, { gap }]}>
          {pairs(query.data).map((pair, row) => (
            <View key={keyExtractor(pair[0], row * 2)} style={[styles.gridRow, { gap }]}>
              {pair.map((item, i) => (
                <View key={keyExtractor(item, row * 2 + i)} style={styles.gridCell}>
                  {renderItem(item)}
                </View>
              ))}
              {/* An odd one out keeps its column's width. */}
              {pair.length === 1 ? <View style={styles.gridCell} /> : null}
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={query.data}
          keyExtractor={keyExtractor}
          contentContainerStyle={[styles.list, { gap }]}
          renderItem={({ item }) => renderItem(item)}
        />
      )}
    </View>
  );
}

function pairs<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return rows;
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.twoHalf,
  },
  header: {
    paddingHorizontal: Spacing.four,
  },
  inset: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  list: {
    paddingHorizontal: Spacing.four,
  },
  gridRow: {
    flexDirection: 'row',
  },
  gridCell: {
    flex: 1,
    flexDirection: 'row',
  },
});
