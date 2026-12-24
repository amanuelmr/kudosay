import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import type { TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/context';
import { friendlyAuthError } from '@/auth/friendly-error';
import { isSignInReason } from '@/auth/pending-intent';
import { Button } from '@/components/button';
import { PasswordField } from '@/components/password-field';
import { TextField } from '@/components/text-field';
import { AuthLink, AuthScreen } from '@/features/auth/auth-screen';

export default function LoginScreen() {
  const { login } = useAuth();
  const { reason, reset } = useLocalSearchParams<{ reason?: string; reset?: string }>();
  const { t } = useTranslation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  // State lags a quick double tap of the keyboard's Go and the button.
  const inFlight = useRef(false);
  const passwordRef = useRef<TextInput>(null);

  async function handleSubmit() {
    if (!identifier || !password || inFlight.current) return;
    inFlight.current = true;
    setError(undefined);
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  // Why they're here, when something sent them: a password just changed,
  // or an action that needs an account.
  const note = reset
    ? { icon: 'check' as const, text: t('auth.passwordChanged') }
    : isSignInReason(reason)
      ? { icon: 'info' as const, text: t(`auth.reason.${reason}`) }
      : undefined;

  return (
    <AuthScreen
      showLogo
      title={t('auth.signInTitle')}
      body={t('auth.signInBody')}
      closeLabel={t('auth.continueBrowsing')}
      note={note}
      footer={
        <AuthLink
          prompt={t('auth.noAccountPrompt')}
          action={t('auth.createOne')}
          // Keeps the reason, so coming back here still says why.
          onPress={() => router.replace({ pathname: '/register', params: reason ? { reason } : {} })}
        />
      }>
      <TextField
        label={t('auth.emailOrPhone')}
        value={identifier}
        onChangeText={setIdentifier}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        keyboardType="email-address"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordField
        ref={passwordRef}
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={handleSubmit}
        error={error}
      />
      <AuthLink action={t('auth.forgotPassword')} onPress={() => router.push('/forgot-password')} />
      <Button
        title={t('common.signIn')}
        onPress={handleSubmit}
        loading={submitting}
        disabled={!identifier || !password}
      />
    </AuthScreen>
  );
}
