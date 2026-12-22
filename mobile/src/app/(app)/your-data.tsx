import { router, Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/context';
import { friendlyAuthError } from '@/auth/friendly-error';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormError } from '@/components/form-screen';
import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { shareDataExport } from '@/features/privacy/export';
import { openPrivacyNotice } from '@/features/privacy/notice';
import { formatDate } from '@/lib/format';

// The in-app side of the privacy notice's "Your rights": see the notice, get
// a copy of your data, erase your account. Google Play requires deletion to
// be reachable in the app, not only by email.
export default function YourDataScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { deleteAccount } = useAuth();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();

  async function handleExport() {
    setError(undefined);
    setExporting(true);
    try {
      await shareDataExport(t('data.exportTitle'));
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setExporting(false);
    }
  }

  function confirmDelete() {
    Alert.alert(t('data.deleteConfirmTitle'), t('data.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('data.deleteConfirm'), style: 'destructive', onPress: () => void handleDelete() },
    ]);
  }

  async function handleDelete() {
    setError(undefined);
    setDeleting(true);
    try {
      const scheduledFor = await deleteAccount();
      Alert.alert(
        t('data.deletedTitle'),
        t('data.deletedBody', { date: scheduledFor ? formatDate(scheduledFor, i18n.language) : '' })
      );
      router.replace('/');
    } catch (err) {
      setError(friendlyAuthError(err));
      setDeleting(false);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } }} />
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.content}>
          {error ? <FormError message={error} /> : null}

          <Section icon="shield" title={t('data.noticeTitle')} body={t('data.noticeBody')}>
            <Button
              title={t('data.readNotice')}
              variant="secondary"
              size="medium"
              onPress={() => void openPrivacyNotice(i18n.language)}
            />
          </Section>

          <Section icon="download" title={t('data.exportHeading')} body={t('data.exportBody')}>
            <Button
              title={t('data.export')}
              variant="secondary"
              size="medium"
              icon="download"
              onPress={handleExport}
              loading={exporting}
            />
          </Section>

          <Section icon="trash" title={t('data.deleteHeading')} body={t('data.deleteBody')} danger>
            <Button
              title={t('data.delete')}
              variant="destructive"
              size="medium"
              icon="trash"
              onPress={confirmDelete}
              loading={deleting}
            />
          </Section>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

/** One of your rights: what it is, and the button that exercises it. */
function Section({
  icon,
  title,
  body,
  danger,
  children,
}: {
  icon: IconName;
  title: string;
  body: string;
  danger?: boolean;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.section}>
      <View style={styles.sectionHeader}>
        <View
          style={[styles.icon, { backgroundColor: danger ? theme.dangerContainer : theme.primaryContainer }]}>
          <Icon name={icon} size={20} color={danger ? 'danger' : 'onPrimaryContainer'} />
        </View>
        <ThemedText type="headline" accessibilityRole="header" style={styles.title}>
          {title}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {body}
      </ThemedText>
      {children}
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
    gap: Spacing.three,
  },
  section: {
    gap: Spacing.twoHalf,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
  },
});
