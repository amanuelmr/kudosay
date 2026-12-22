import { router, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { apiClient, unwrap } from '@/api/client';
import { friendlyAuthError } from '@/auth/friendly-error';
import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { Icon } from '@/components/icon';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ReviewStatus, ReviewStatusText } from '@/features/reviews/review-status';
import { successFeedback } from '@/lib/haptics';
import { queryClient } from '@/lib/query-client';

// Email-only for v1 (docs/mobile-plan.md §4.1); confirming isn't required to
// read or write, so there's no gate here — just a code round trip.
export default function VerifyScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [codeRequested, setCodeRequested] = useState(false);
  const [code, setCode] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Says a new code went out; otherwise all that changes is the field clearing.
  const [resent, setResent] = useState(false);
  const inFlight = useRef(false);
  const screenOptions = { headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } };

  async function requestCode() {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(undefined);
    setSending(true);
    try {
      unwrap(await apiClient.POST('/api/v1/auth/verify/request', { body: { channel: 'email' } }));
      setResent(codeRequested);
      setCodeRequested(true);
      setCode('');
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  async function confirmCode() {
    if (code.length !== 6 || inFlight.current) return;
    inFlight.current = true;
    setError(undefined);
    setConfirming(true);
    try {
      unwrap(await apiClient.POST('/api/v1/auth/verify/confirm', { body: { channel: 'email', code } }));
      // The profile shows the Email verified badge from the cached profile.
      queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
      successFeedback();
      setConfirmed(true);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setConfirming(false);
    }
  }

  if (confirmed) {
    return (
      <>
        <Stack.Screen options={{ ...screenOptions, headerBackVisible: false }} />
        <ReviewStatus
          icon="check"
          tone="done"
          title={t('auth.verifiedTitle')}
          actions={<Button title={t('common.done')} onPress={() => router.back()} />}>
          <ReviewStatusText>{t('auth.verifiedBody')}</ReviewStatusText>
        </ReviewStatus>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={screenOptions} />
      <FormScreen
        error={error}
        footer={
          codeRequested ? (
            <Button
              title={t('common.confirm')}
              onPress={confirmCode}
              loading={confirming}
              disabled={code.length !== 6 || sending}
              style={styles.flex}
            />
          ) : (
            <Button
              title={t('common.sendCode')}
              icon="mail"
              onPress={requestCode}
              loading={sending}
              style={styles.flex}
            />
          )
        }>
        <View style={styles.container}>
          <View style={[styles.icon, { backgroundColor: theme.primaryContainer }]}>
            <Icon name="mail" size={26} color="onPrimaryContainer" strokeWidth={1.9} />
          </View>
          <View style={styles.heading}>
            <ThemedText type="subtitle" accessibilityRole="header">
              {codeRequested ? t('auth.enterCodeTitle') : t('auth.verifyLink')}
            </ThemedText>
            <ThemedText themeColor="textSecondary">
              {codeRequested ? t('auth.verifyConfirmBody') : t('auth.verifyRequestBody')}
            </ThemedText>
          </View>

          {codeRequested ? (
            <>
              <TextField
                label={t('auth.sixDigitCode')}
                value={code}
                // Filtered here rather than with maxLength, which would cut a
                // pasted "123 456" before the space is removed.
                onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                hint={resent ? t('auth.newCodeSent') : undefined}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={confirmCode}
                style={styles.code}
              />
              <Button
                title={t('auth.sendNewCode')}
                variant="ghost"
                size="medium"
                icon="refresh"
                onPress={requestCode}
                loading={sending}
                disabled={confirming}
                style={styles.resend}
              />
            </>
          ) : null}
        </View>
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
    paddingTop: Spacing.three,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    gap: Spacing.two,
  },
  code: {
    fontSize: 22,
    letterSpacing: 8,
    fontVariant: ['tabular-nums'],
  },
  resend: {
    alignSelf: 'flex-start',
  },
  flex: {
    flex: 1,
  },
});
