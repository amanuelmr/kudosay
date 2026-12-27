import { useQueryClient } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { QueryError } from '@/components/query-error';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useProfile } from '@/features/profile/queries';

import { canModerate, isForbidden } from './helpers';

type Load = { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown };

/** The frame of every moderator screen: access check, loading and failure. */
export function ModerationScreen({
  loads = [],
  refresh,
  children,
}: {
  loads?: Load[];
  /** Turns on pull-to-refresh. */
  refresh?: { refreshing: boolean; onRefresh: () => void };
  children: () => ReactNode;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const profile = useProfile();
  const forbidden = loads.some((load) => isForbidden(load.error));
  const failed = loads.filter((load) => load.isError);

  useEffect(() => {
    if (forbidden) queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
  }, [forbidden, queryClient]);

  let body: ReactNode;
  if (forbidden || (profile.data && !canModerate(profile.data.roles))) {
    body = <EmptyState icon="lock" title={t('moderation.accessLost')} />;
  } else if (profile.isError && !profile.data) {
    body = <QueryError onRetry={() => profile.refetch()} />;
  } else if (failed.length > 0) {
    body = <QueryError onRetry={() => failed.forEach((load) => load.refetch())} />;
  } else if (!profile.data || loads.some((load) => load.isPending)) {
    body = <ActivityIndicator accessibilityLabel={t('common.loading')} style={styles.loading} />;
  } else {
    body = children();
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={refresh ? <RefreshControl {...refresh} /> : undefined}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets>
          {body}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: Spacing.four, paddingBottom: Spacing.six, gap: Spacing.three },
  loading: { padding: Spacing.four },
});
