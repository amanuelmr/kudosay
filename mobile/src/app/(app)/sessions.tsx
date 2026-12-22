import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { apiClient, unwrap } from '@/api/client';
import type { components } from '@/api/schema';
import { friendlyAuthError } from '@/auth/friendly-error';
import { Badge } from '@/components/badge';
import { Card } from '@/components/card';
import { FormError } from '@/components/form-screen';
import { Icon } from '@/components/icon';
import { QueryError } from '@/components/query-error';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/format';

type Session = components['schemas']['Session'];

const SESSIONS_KEY = ['auth', 'sessions'];

// device_info is free text from the client that signed in; a browser says so.
const BROWSER = /chrome|safari|firefox|edge|opera|browser|windows|macintosh|linux/i;

export default function SessionsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const sessions = useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: async () => unwrap(await apiClient.GET('/api/v1/auth/sessions')).data,
  });
  const revoke = useMutation({
    mutationFn: async (id: string) =>
      unwrap(await apiClient.DELETE('/api/v1/auth/sessions/{id}', { params: { path: { id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });

  function confirmRevoke(id: string) {
    // Signs that device out immediately; easy to tap by accident.
    Alert.alert(t('sessions.revokeTitle'), t('sessions.revokeBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('sessions.revoke'), style: 'destructive', onPress: () => revoke.mutate(id) },
    ]);
  }

  // This phone first, then the rest by when they were last used. Compared as
  // times: the server's timestamps don't all have the same number of digits.
  const lastUsed = (s: Session) => (s.last_used_at ? Date.parse(s.last_used_at) || 0 : 0);
  const list = [...(sessions.data ?? [])].sort(
    (a, b) => Number(!!b.current) - Number(!!a.current) || lastUsed(b) - lastUsed(a)
  );

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } }} />
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText themeColor="textSecondary">{t('sessions.intro')}</ThemedText>

          {/* A failed sign-out is reported above the list, which stays usable. */}
          {revoke.error ? <FormError message={friendlyAuthError(revoke.error)} /> : null}

          {sessions.isPending ? (
            <Card flush accessibilityRole="progressbar" accessibilityLabel={t('common.loading')}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.row, i > 0 && [styles.divided, { borderTopColor: theme.border }]]}>
                  <Skeleton width={40} height={40} radius={20} />
                  <View style={styles.rowText}>
                    <Skeleton width="55%" height={14} />
                    <Skeleton width="35%" height={12} />
                  </View>
                </View>
              ))}
            </Card>
          ) : sessions.isError ? (
            <QueryError onRetry={() => sessions.refetch()} retrying={sessions.isRefetching} />
          ) : (
            <Card flush>
              {list.map((session, i) => (
                <SessionRow
                  key={session.id ?? i}
                  session={session}
                  divided={i > 0}
                  revoking={revoke.isPending && revoke.variables === session.id}
                  onRevoke={session.id && !session.current ? () => confirmRevoke(session.id!) : undefined}
                />
              ))}
            </Card>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function SessionRow({
  session,
  divided,
  revoking,
  onRevoke,
}: {
  session: Session;
  divided: boolean;
  revoking: boolean;
  onRevoke?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const name = session.device_info || t('sessions.unknownDevice');
  // device_info is a whole user agent; a screen reader shouldn't read all of it.
  const shortName = name.length > 40 ? `${name.slice(0, 40)}…` : name;
  return (
    <View style={[styles.row, divided && [styles.divided, { borderTopColor: theme.border }]]}>
      <View
        style={[
          styles.icon,
          { backgroundColor: session.current ? theme.primaryContainer : theme.backgroundElement },
        ]}>
        <Icon
          name={BROWSER.test(name) ? 'globe' : 'smartphone'}
          size={20}
          color={session.current ? 'onPrimaryContainer' : 'textSecondary'}
        />
      </View>
      <View style={styles.rowText}>
        <ThemedText type="smallBold" numberOfLines={2}>
          {name}
        </ThemedText>
        {session.current ? (
          <Badge label={t('sessions.thisDevice')} tone="verified" icon="check" />
        ) : (
          <ThemedText type="caption" themeColor="textSecondary">
            {session.last_used_at
              ? t('sessions.lastUsed', { when: formatDate(session.last_used_at, i18n.language) })
              : t('sessions.lastUsedUnknown')}
          </ThemedText>
        )}
      </View>
      {onRevoke ? (
        <Pressable
          onPress={onRevoke}
          disabled={revoking}
          accessibilityRole="button"
          accessibilityLabel={t('sessions.revokeNamed', { name: shortName })}
          accessibilityState={{ disabled: revoking, busy: revoking }}
          hitSlop={4}
          style={({ pressed }) => [
            styles.revoke,
            { borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          {revoking ? (
            <ActivityIndicator size="small" color={theme.danger} style={styles.spinner} />
          ) : (
            <ThemedText type="smallBold" themeColor="danger">
              {t('sessions.revoke')}
            </ThemedText>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.four,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.twoHalf,
    minHeight: 64,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: Spacing.one,
  },
  revoke: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: Spacing.twoHalf,
    borderRadius: 999,
    borderWidth: 1,
  },
  spinner: {
    minWidth: 56,
  },
  pressed: {
    opacity: 0.6,
  },
});
