import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { apiClient, unwrap } from '@/api/client';
import { friendlyAuthError } from '@/auth/friendly-error';
import { Button } from '@/components/button';
import { PasswordField } from '@/components/password-field';
import { TextField } from '@/components/text-field';
import { AuthScreen } from '@/features/auth/auth-screen';

const MIN_PASSWORD = 8;

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { identifier: identifierParam } = useLocalSearchParams<{ identifier?: string }>();
  const [identifier, setIdentifier] = useState(identifierParam ?? '');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const ready = !!identifier.trim() && code.trim().length === 6 && newPassword.length >= MIN_PASSWORD;

  const inFlight = useRef(false);

  async function handleSubmit() {
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setError(undefined);
    setSubmitting(true);
    try {
      const result = await apiClient.POST('/api/v1/auth/password-reset/confirm', {
        body: { identifier: identifier.trim(), code: code.trim(), new_password: newPassword },
      });
      unwrap(result);
      // Resetting revokes every session (server/internal/auth), so the user signs
      // in fresh rather than being auto-logged-in here; sign-in says why.
      // Back to the sign-in that started this, not a second one on top of
      // the forgot-password screen.
      router.dismissTo({ pathname: '/sign-in', params: { reset: '1' } });
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      icon="mail"
      title={t('auth.enterCodeTitle')}
      body={identifierParam ? t('auth.codeSentTo', { identifier: identifierParam }) : t('auth.enterCodeBody')}>
      {/* Only asked for when it didn't come from the previous screen. */}
      {identifierParam ? null : (
        <TextField
          label={t('auth.emailOrPhone')}
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
      )}
      <TextField
        label={t('auth.sixDigitCode')}
        value={code}
        onChangeText={(value) => setCode(value.replace(/\D/g, ''))}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        style={styles.code}
      />
      <PasswordField
        label={t('auth.newPassword')}
        hint={t('auth.passwordHint', { min: MIN_PASSWORD })}
        value={newPassword}
        onChangeText={setNewPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        maxLength={128}
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
        error={error}
      />
      <Button title={t('common.resetPassword')} onPress={handleSubmit} loading={submitting} disabled={!ready} />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  code: {
    fontSize: 22,
    letterSpacing: 8,
    fontVariant: ['tabular-nums'],
  },
});
