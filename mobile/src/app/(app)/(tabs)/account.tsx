import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, FlatList, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/context';
import { Avatar } from '@/components/avatar';
import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { ListRow } from '@/components/list-row';
import { QueryError } from '@/components/query-error';
import { SegmentedControl } from '@/components/segmented-control';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAcceptPrivacyNotice, useAcceptTerms, useProfile, useUpdateProfile } from '@/features/profile/queries';
import { canModerate } from '@/features/moderation/helpers';
import { needsConsent } from '@/features/privacy/consent';
import { openPrivacyNotice, openTerms } from '@/features/privacy/notice';
import { MyReviewCard } from '@/features/reviews/my-review-card';
import { useMyReviews } from '@/features/reviews/queries';
import { formatMonthYear } from '@/lib/format';
import { updateSettings, useSettings } from '@/lib/settings';
import { SUPPORTED_LANGUAGES, setAppLanguage, type AppLanguage } from '@/lib/i18n';

// Each language is written in itself: the reader may not read the current one.
const LANGUAGE_NAMES: Record<AppLanguage, string> = { en: 'English', am: 'አማርኛ' };

type Section = 'reviews' | 'settings';

export default function AccountScreen() {
  const { status } = useAuth();
  return status === 'signedIn' ? <SignedInAccount /> : <SignedOutAccount />;
}

function SignedOutAccount() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <ThemedText type="title" accessibilityRole="header" style={styles.screenTitle}>
            {t('tabs.profile')}
          </ThemedText>
          <Card style={styles.welcome}>
            <View style={[styles.welcomeIcon, { backgroundColor: theme.primaryContainer }]}>
              <Icon name="user" size={28} color="onPrimaryContainer" strokeWidth={1.9} />
            </View>
            <ThemedText type="subtitle" style={styles.center}>
              {t('account.signedOutTitle')}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {t('auth.signInToContinue')}
            </ThemedText>
            <View style={styles.welcomeActions}>
              <Button title={t('common.signIn')} onPress={() => router.push('/sign-in')} />
              <Button title={t('common.createAccount')} variant="secondary" onPress={() => router.push('/register')} />
            </View>
          </Card>
          <SavedLink />
          <Preferences onChangeLanguage={(language) => setAppLanguage(language)} />
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function SignedInAccount() {
  const { t } = useTranslation();
  const profile = useProfile();
  const updateProfile = useUpdateProfile();
  const reviews = useMyReviews();
  const [section, setSection] = useState<Section>('reviews');
  const reviewItems = useMemo(() => reviews.data?.pages.flatMap((page) => page.data ?? []) ?? [], [reviews.data]);
  const showingReviews = section === 'reviews';

  async function changeLanguage(language: AppLanguage) {
    await setAppLanguage(language);
    // Best-effort — the interface language and the account's
    // preferred_language are the same setting from the user's point of view
    // (docs/mobile-plan.md §7), but a sync failure shouldn't undo the switch
    // they just made locally.
    updateProfile.mutate({ preferredLanguage: language }, { onError: () => undefined });
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Settings sit under their own tab rather than after the reviews,
            where loading more reviews kept pushing them further away. */}
        <FlatList
          data={showingReviews ? reviewItems : []}
          keyExtractor={(item, index) => item.id ?? String(index)}
          contentContainerStyle={styles.list}
          onEndReachedThreshold={0.5}
          onEndReached={() => {
            if (showingReviews && reviews.hasNextPage && !reviews.isFetchingNextPage) reviews.fetchNextPage();
          }}
          renderItem={({ item }) => <MyReviewCard review={item} />}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={
            <View style={styles.header}>
              <ProfileHeader profile={profile} />
              <SavedLink />
              <ConsentPrompt
                privacyVersion={
                  profile.data?.privacy_notice && needsConsent(profile.data.privacy_notice)
                    ? profile.data.privacy_notice.current_version
                    : undefined
                }
                termsVersion={
                  profile.data?.terms && needsConsent(profile.data.terms) ? profile.data.terms.current_version : undefined
                }
              />
              <SegmentedControl
                accessibilityLabel={t('tabs.profile')}
                options={[
                  { value: 'reviews', label: t('account.yourReviews') },
                  { value: 'settings', label: t('account.settings') },
                ]}
                value={section}
                onChange={setSection}
              />
            </View>
          }
          ListEmptyComponent={
            !showingReviews ? (
              <Settings
                onChangeLanguage={changeLanguage}
                emailVerified={profile.data?.email_verified}
                moderator={canModerate(profile.data?.roles)}
              />
            ) : reviews.isPending ? (
              <ActivityIndicator style={styles.padded} />
            ) : reviews.isError ? (
              <QueryError onRetry={() => reviews.refetch()} retrying={reviews.isRefetching} />
            ) : (
              <EmptyState
                icon="pencil"
                title={t('account.noReviews')}
                body={t('account.noReviewsBody')}
                action={{ label: t('account.findAPlace'), onPress: () => router.navigate('/explore') }}
              />
            )
          }
          ListFooterComponent={
            showingReviews && reviews.isFetchingNextPage ? <ActivityIndicator style={styles.padded} /> : null
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

function SavedLink() {
  const { t } = useTranslation();
  return (
    <Card flush>
      <ListRow icon="bookmark" label={t('nav.saved')} onPress={() => router.push('/saved')} />
    </Card>
  );
}

function ProfileHeader({ profile }: { profile: ReturnType<typeof useProfile> }) {
  const { t, i18n } = useTranslation();
  if (profile.isError && !profile.data) {
    return <QueryError onRetry={() => profile.refetch()} retrying={profile.isRefetching} />;
  }
  if (!profile.data) {
    return (
      <View style={styles.profile}>
        <Skeleton width={64} height={64} radius={32} />
        <View style={styles.profileText}>
          <Skeleton width="60%" height={22} />
          <Skeleton width="40%" height={14} />
        </View>
      </View>
    );
  }
  const { display_name: name = '', review_count: reviewCount = 0, created_at: createdAt } = profile.data;
  const joinedDate = createdAt ? new Date(createdAt) : undefined;
  const joined = joinedDate
    ? formatMonthYear(joinedDate.getFullYear(), joinedDate.getMonth(), i18n.language)
    : undefined;
  return (
    <View style={styles.profile}>
      <Avatar name={name || '?'} size={64} />
      <View style={styles.profileText}>
        <ThemedText type="subtitle" accessibilityRole="header" numberOfLines={2}>
          {name || t('common.unnamed')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('account.reviewCount', { count: reviewCount })}
          {joined ? ` · ${t('account.joined', { date: joined })}` : ''}
        </ThemedText>
        {profile.data.email_verified ? (
          <Badge label={t('account.emailVerified')} tone="verified" icon="check" />
        ) : null}
      </View>
    </View>
  );
}

// Accounts created before the privacy notice or the terms existed (or before
// they last changed) are asked to read and accept whichever is new to them.
function ConsentPrompt({ privacyVersion, termsVersion }: { privacyVersion?: string; termsVersion?: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const acceptPrivacy = useAcceptPrivacyNotice();
  const acceptTerms = useAcceptTerms();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!privacyVersion && !termsVersion) return null;

  async function accept() {
    setPending(true);
    setFailed(false);
    try {
      if (privacyVersion) await acceptPrivacy.mutateAsync(privacyVersion);
      if (termsVersion) await acceptTerms.mutateAsync(termsVersion);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const message =
    privacyVersion && termsVersion
      ? t('account.consentPrompt')
      : privacyVersion
        ? t('account.privacyPrompt')
        : t('account.termsPrompt');
  return (
    <Card style={styles.prompt}>
      <View style={styles.promptHeader}>
        <View style={[styles.promptIcon, { backgroundColor: theme.primaryContainer }]}>
          <Icon name="shield" size={18} color="onPrimaryContainer" />
        </View>
        <ThemedText type="small" style={styles.promptText}>
          {message}
        </ThemedText>
      </View>
      <View style={styles.promptActions}>
        <Button
          title={t('account.privacyAccept')}
          size="medium"
          onPress={() => void accept()}
          loading={pending}
        />
        {failed ? (
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {t('errors.generic')}
          </ThemedText>
        ) : null}
        {termsVersion ? (
          <Button
            title={t('auth.readTerms')}
            variant="secondary"
            size="medium"
            onPress={() => void openTerms(i18n.language)}
          />
        ) : null}
        {privacyVersion ? (
          <Button
            title={t('data.readNotice')}
            variant="secondary"
            size="medium"
            onPress={() => void openPrivacyNotice(i18n.language)}
          />
        ) : null}
      </View>
    </Card>
  );
}

function Settings({
  onChangeLanguage,
  emailVerified,
  moderator,
}: {
  onChangeLanguage: (language: AppLanguage) => void;
  emailVerified?: boolean;
  moderator: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { logout, logoutAll } = useAuth();
  return (
    <View style={styles.groups}>
      <Group title={t('account.groupAccount')}>
        {emailVerified === false ? (
          <ListRow icon="mail" label={t('auth.verifyLink')} onPress={() => router.push('/verify')} />
        ) : null}
        <ListRow
          icon="building"
          label={t('nav.yourBusinesses')}
          onPress={() => router.push('/businesses')}
          divided={emailVerified === false}
        />
        <ListRow icon="smartphone" label={t('auth.devicesLink')} onPress={() => router.push('/sessions')} divided />
        <ListRow icon="database" label={t('nav.yourData')} onPress={() => router.push('/your-data')} divided />
        <ListRow icon="file" label={t('nav.terms')} onPress={() => void openTerms(i18n.language)} divided />
        {moderator ? (
          <ListRow icon="shield" label={t('nav.moderation')} onPress={() => router.push('/moderation')} divided />
        ) : null}
      </Group>
      <Preferences onChangeLanguage={onChangeLanguage} />
      <Group>
        <ListRow icon="log-out" label={t('common.signOut')} onPress={() => logout()} trailing={null} />
        <ListRow
          icon="log-out"
          label={t('common.signOutEverywhere')}
          detail={t('account.signOutEverywhereBody')}
          onPress={() =>
            // It signs out every other phone and browser too, so not on a slip of the finger.
            Alert.alert(t('common.signOutEverywhere'), t('account.signOutEverywhereBody'), [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('common.signOutEverywhere'), style: 'destructive', onPress: () => void logoutAll() },
            ])
          }
          destructive
          divided
        />
      </Group>
    </View>
  );
}

function Preferences({ onChangeLanguage }: { onChangeLanguage: (language: AppLanguage) => void }) {
  const { t, i18n } = useTranslation();
  const { dataSaver } = useSettings();
  return (
    <Group title={t('account.groupPreferences')}>
      <View style={styles.language}>
        <View style={styles.languageLabel}>
          <Icon name="languages" size={22} strokeWidth={1.9} />
          <ThemedText style={styles.rowLabel}>{t('settings.language')}</ThemedText>
        </View>
        <SegmentedControl
          accessibilityLabel={t('settings.language')}
          options={SUPPORTED_LANGUAGES.map((language) => ({ value: language, label: LANGUAGE_NAMES[language] }))}
          value={i18n.language as AppLanguage}
          onChange={onChangeLanguage}
        />
      </View>
      <ListRow
        icon="image"
        label={t('settings.dataSaver')}
        detail={t('settings.dataSaverBody')}
        onPress={() => updateSettings({ dataSaver: !dataSaver })}
        divided
        toggled={dataSaver}
        trailing={
          <Switch
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            value={dataSaver}
            onValueChange={(value) => updateSettings({ dataSaver: value })}
            accessibilityLabel={t('settings.dataSaver')}
          />
        }
      />
    </Group>
  );
}

/** A titled card of settings rows. */
function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      {title ? (
        <ThemedText type="smallBold" themeColor="textSecondary" accessibilityRole="header" style={styles.groupTitle}>
          {title}
        </ThemedText>
      ) : null}
      <Card flush>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
    gap: Spacing.four,
  },
  list: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  screenTitle: {
    marginTop: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  welcome: {
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  welcomeIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  welcomeActions: {
    alignSelf: 'stretch',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  header: {
    gap: Spacing.four,
    marginBottom: Spacing.four,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    marginTop: Spacing.two,
  },
  profileText: {
    flex: 1,
    gap: Spacing.one,
  },
  separator: {
    height: Spacing.three,
  },
  padded: {
    padding: Spacing.four,
  },
  prompt: {
    gap: Spacing.three,
  },
  promptHeader: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
  },
  promptIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptText: {
    flex: 1,
  },
  promptActions: {
    gap: Spacing.two,
  },
  groups: {
    gap: Spacing.four,
  },
  group: {
    gap: Spacing.two,
  },
  groupTitle: {
    paddingHorizontal: Spacing.one,
  },
  language: {
    gap: Spacing.twoHalf,
    padding: Spacing.three,
  },
  languageLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowLabel: {
    fontWeight: 600,
  },
});
