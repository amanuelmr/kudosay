import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, AppState, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/context';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { QueryError } from '@/components/query-error';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { FilterChip } from '@/features/search/filter-chip';
import { NotificationItem, NotificationItemSkeleton } from '@/features/activity/notification-item';
import { withSections } from '@/features/activity/presentation';
import { resolveNotificationRoute } from '@/features/activity/resolve-navigation';
import { useMarkAllRead, useMarkNotificationRead, useNotifications, useUnreadCount } from '@/features/activity/queries';
import type { components } from '@/api/schema';

type Notification = components['schemas']['Notification'];

export default function ActivityScreen() {
  const { status } = useAuth();
  // The tab is always there; a signed-out reader sees why it's empty
  // instead of an error from an endpoint that needs an account.
  return status === 'signedIn' ? <NotificationsList /> : <SignedOutActivity />;
}

function SignedOutActivity() {
  const { t } = useTranslation();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={[styles.safeArea, styles.signedOut]} edges={['top']}>
        <EmptyState
          icon="bell"
          title={t('activity.signedOutTitle')}
          body={t('activity.signedOutBody')}
          action={{ label: t('common.signIn'), onPress: () => router.push('/sign-in') }}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function NotificationsList() {
  const { t } = useTranslation();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const notifications = useNotifications(unreadOnly);
  const unreadCount = useUnreadCount();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllRead();
  const items = useMemo(() => notifications.data?.pages.flatMap((page) => page.data ?? []) ?? [], [notifications.data]);
  // Without the count, any unread row on screen still means there's
  // something to mark read.
  const unread = unreadCount.data?.unread_count ?? items.filter((item) => !item.read_at).length;

  // The day headings depend on what today is, which changes while the app
  // sits open or in the background overnight.
  const today = useToday();
  const rows = useMemo(() => withSections(items, new Date(today)), [items, today]);

  // Resolving a destination can need a network round trip; a second tap in
  // the meantime would push the screen twice.
  const opening = useRef(false);
  async function handlePress(notification: Notification) {
    if (opening.current) return;
    opening.current = true;
    try {
      if (!notification.read_at) markRead.mutate(notification.id);
      const route = await resolveNotificationRoute(notification);
      if (route) router.push(route as Href);
    } finally {
      opening.current = false;
    }
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <FlatList
          data={rows}
          keyExtractor={(row) => (row.kind === 'section' ? `section-${row.section}` : row.item.id)}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={notifications.isRefetching && !notifications.isFetchingNextPage}
              onRefresh={() => {
                notifications.refetch();
                unreadCount.refetch();
              }}
            />
          }
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (notifications.hasNextPage && !notifications.isFetchingNextPage) notifications.fetchNextPage();
          }}
          renderItem={({ item: row }) =>
            row.kind === 'section' ? (
              <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header" style={styles.section}>
                {t(`activity.section.${row.section}`)}
              </ThemedText>
            ) : (
              <NotificationItem notification={row.item} section={row.section} onPress={() => handlePress(row.item)} />
            )
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.headerRow}>
                <ThemedText type="title" accessibilityRole="header" style={styles.title}>
                  {t('tabs.activity')}
                </ThemedText>
                {unread > 0 ? (
                  <Button
                    title={t('activity.markAllRead')}
                    icon="check"
                    variant="ghost"
                    size="medium"
                    onPress={() => markAllRead.mutate()}
                    loading={markAllRead.isPending}
                  />
                ) : null}
              </View>
              <View style={styles.filterRow}>
                <FilterChip label={t('activity.all')} selected={!unreadOnly} onPress={() => setUnreadOnly(false)} />
                <FilterChip
                  label={unread > 0 ? t('activity.unreadNumber', { number: unread }) : t('activity.unread')}
                  accessibilityLabel={unread > 0 ? t('activity.unreadLabel', { number: unread }) : undefined}
                  selected={unreadOnly}
                  onPress={() => setUnreadOnly(true)}
                />
              </View>
            </View>
          }
          ListEmptyComponent={
            notifications.isPending ? (
              <View accessible accessibilityRole="progressbar" accessibilityLabel={t('common.loading')}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <NotificationItemSkeleton key={i} />
                ))}
              </View>
            ) : notifications.isError ? (
              <View style={styles.padded}>
                <QueryError onRetry={() => notifications.refetch()} retrying={notifications.isRefetching} />
              </View>
            ) : unreadOnly ? (
              <EmptyState icon="check" title={t('activity.caughtUp')} body={t('activity.caughtUpBody')} />
            ) : (
              <EmptyState icon="bell" title={t('activity.empty')} body={t('activity.emptyBody')} />
            )
          }
          ListFooterComponent={
            notifications.isFetchingNextPage ? <ActivityIndicator style={styles.padded} /> : null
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
  signedOut: {
    justifyContent: 'center',
  },
  list: {
    paddingBottom: Spacing.five,
  },
  header: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing.two,
    minHeight: 44,
  },
  title: {
    flexShrink: 1,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  section: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one,
  },
  padded: {
    padding: Spacing.four,
  },
});

/** The start of the local day, in ms, kept current when the app comes back to the foreground. */
function useToday(): number {
  const [today, setToday] = useState(startOfToday);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setToday(startOfToday());
    });
    return () => subscription.remove();
  }, []);
  return today;
}

function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}
