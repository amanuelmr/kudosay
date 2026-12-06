import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useRequireSignIn } from '@/auth/use-require-sign-in';
import { SearchField } from '@/components/search-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { AddPlaceLink } from '@/features/places/add-place-link';
import { useSearchTargets } from '@/features/search/queries';
import { TargetCard } from '@/features/targets/target-card';

/**
 * The Review tab: pick the place, then the usual review steps. Reading
 * stays open to everyone; choosing a place asks a signed-out reader to sign
 * in first and then carries straight on to the form.
 */
export default function WriteScreen() {
  const { t } = useTranslation();
  const requireSignIn = useRequireSignIn();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timeout = setTimeout(() => setDebounced(query), 400);
    return () => clearTimeout(timeout);
  }, [query]);

  const results = useSearchTargets(debounced, {});
  const searching = debounced.trim().length >= 2;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText type="title" accessibilityRole="header">
            {t('nav.writeReview')}
          </ThemedText>
          <SearchField value={query} onChangeText={setQuery} placeholder={t('write.placeholder')} />
        </View>

        {!searching ? (
          <View style={styles.intro}>
            <ThemedText themeColor="textSecondary">{t('write.intro')}</ThemedText>
          </View>
        ) : results.isPending ? (
          <ActivityIndicator style={styles.status} />
        ) : results.isError ? (
          <ThemedText themeColor="textSecondary" style={styles.status}>
            {t('search.failed')}
          </ThemedText>
        ) : (
          <FlatList
            data={results.data}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(item, index) => item.id ?? item.slug ?? String(index)}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <TargetCard
                target={item}
                layout="list"
                onPress={() => {
                  const idOrSlug = item.slug ?? item.id;
                  requireSignIn(() => router.push(`/target/${idOrSlug}/review`), 'writeReview');
                }}
              />
            )}
            ListEmptyComponent={
              <ThemedText themeColor="textSecondary" style={styles.status}>
                {t('search.noMatches', { query: debounced })}
              </ThemedText>
            }
            ListFooterComponent={<AddPlaceLink name={debounced.trim()} />}
          />
        )}
        {!searching ? <AddPlaceLink /> : null}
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
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  intro: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
  },
  status: {
    padding: Spacing.four,
    textAlign: 'center',
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
    gap: Spacing.twoHalf,
  },
});
