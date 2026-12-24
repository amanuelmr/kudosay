import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { apiClient, unwrap } from '@/api/client';
import { friendlyAuthError } from '@/auth/friendly-error';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { AuthLink, AuthScreen } from '@/features/auth/auth-screen';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const inFlight = useRef(false);

  async function handleSubmit() {
    if (!identifier.trim() || inFlight.current) return;
    inFlight.current = true;
    setError(undefined);
    setSubmitting(true);
    try {
      // Always 200 whether or not the account exists (no enumeration) — so
      // there's nothing to branch on here besides a network/rate-limit error.
      unwrap(await apiClient.POST('/api/v1/auth/password-reset/request', { body: { identifier: identifier.trim() } }));
      router.push({ pathname: '/reset-password', params: { identifier: identifier.trim() } });
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      icon="lock"
      title={t('auth.resetPasswordTitle')}
      body={t('auth.resetPasswordBody')}
      footer={<AuthLink action={t('auth.haveCode')} onPress={() => router.push('/reset-password')} />}>
      <TextField
        label={t('auth.emailOrPhone')}
        value={identifier}
        onChangeText={setIdentifier}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        keyboardType="email-address"
        returnKeyType="send"
        onSubmitEditing={handleSubmit}
        error={error}
      />
      <Button title={t('common.sendCode')} onPress={handleSubmit} loading={submitting} disabled={!identifier.trim()} />
    </AuthScreen>
  );
}
