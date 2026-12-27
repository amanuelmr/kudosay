import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import type { SavedPlace } from '@/features/saved/store';
import { useSavedPlaces } from '@/features/saved/use-saved-places';
import { categoryName } from '@/features/targets/category-name';
import { useCategories } from '@/features/targets/queries';
import { useTheme } from '@/hooks/use-theme';

export default function SavedPlacesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const categories = useCategories();
  const { places, loaded, remove } = useSavedPlaces();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } }} />
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <FlatList
          data={places}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.content}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => (
            <SavedRow
              place={item}
              category={categoryName(categories.data?.find((c) => c.id === item.categoryId))}
              onRemove={() => remove(item.id)}
            />
          )}
          ListEmptyComponent={
            loaded ? (
              <EmptyState
                icon="bookmark"
                title={t('saved.emptyTitle')}
                body={t('saved.emptyBody')}
                action={{ label: t('account.findAPlace'), onPress: () => router.navigate('/explore') }}
              />
            ) : (
              <ActivityIndicator />
            )
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

// Two sibling buttons rather than a ListRow with a trailing one, so screen
// readers can reach "remove".
function SavedRow({ place, category, onRemove }: { place: SavedPlace; category?: string; onRemove: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const detail = [category, place.area].filter(Boolean).join(' · ');
  return (
    <Card flush style={styles.row}>
      <Pressable
        onPress={() => router.push(`/target/${place.slug ?? place.id}`)}
        accessibilityRole="button"
        accessibilityLabel={detail ? `${place.name}, ${detail}` : place.name}
        style={({ pressed }) => [styles.open, pressed && { backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {place.name}
        </ThemedText>
        {detail ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {detail}
          </ThemedText>
        ) : null}
      </Pressable>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={t('saved.removeNamed', { name: place.name })}
        style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
        <Icon name="x" size={20} color="textSecondary" />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  separator: {
    height: Spacing.two,
  },
  row: {
    flexDirection: 'row',
  },
  open: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.half,
    minHeight: 64,
    paddingVertical: Spacing.twoHalf,
    paddingLeft: Spacing.three,
  },
  remove: {
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
