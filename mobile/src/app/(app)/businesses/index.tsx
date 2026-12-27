import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { components } from '@/api/schema';
import { Badge, type BadgeTone } from '@/components/badge';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { MyClaims } from '@/features/businesses/my-claims';
import { useMyBusinesses } from '@/features/businesses/queries';
import { useTheme } from '@/hooks/use-theme';

type Business = components['schemas']['Business'];
type Verification = NonNullable<Business['verification_status']>;

const TONE: Record<Verification, BadgeTone> = {
  verified: 'verified',
  claimed: 'neutral',
  unverified: 'warning',
};

export default function MyBusinessesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const businesses = useMyBusinesses();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } }} />
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <FlatList
          data={businesses.data ?? []}
          keyExtractor={(item, index) => item.id ?? String(index)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            businesses.data?.length ? (
              <ThemedText themeColor="textSecondary">{t('owner.businessesIntro')}</ThemedText>
            ) : null
          }
          ListFooterComponent={<MyClaims />}
          renderItem={({ item }) => <BusinessCard business={item} />}
          ListEmptyComponent={
            businesses.isPending ? (
              <View
                style={styles.skeletons}
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel={t('common.loading')}>
                {[0, 1].map((i) => (
                  <Card key={i} style={styles.row}>
                    <Skeleton width={44} height={44} radius={22} />
                    <View style={styles.text}>
                      <Skeleton width="60%" height={16} />
                      <Skeleton width={72} height={20} radius={10} />
                    </View>
                  </Card>
                ))}
              </View>
            ) : businesses.isError ? (
              <QueryError onRetry={() => businesses.refetch()} retrying={businesses.isRefetching} />
            ) : (
              <EmptyState icon="store" title={t('owner.noBusinesses')} body={t('owner.noBusinessesBody')} />
            )
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function BusinessCard({ business }: { business: Business }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const status = business.verification_status ?? 'unverified';
  const label = t(`owner.verification.${status}`);
  return (
    <Card
      onPress={business.id ? () => router.push(`/businesses/${business.id}`) : undefined}
      accessibilityLabel={`${business.name ?? ''}, ${label}`}
      style={styles.row}>
      <View style={[styles.icon, { backgroundColor: theme.primaryContainer }]}>
        <Icon name="store" size={22} color="onPrimaryContainer" />
      </View>
      <View style={styles.text}>
        <ThemedText type="headline" numberOfLines={2}>
          {business.name}
        </ThemedText>
        <View style={styles.badge}>
          <Badge label={label} tone={TONE[status]} />
        </View>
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
  skeletons: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    gap: Spacing.one,
  },
  badge: {
    flexDirection: 'row',
  },
});
