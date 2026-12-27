import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import { useAuth } from '@/auth/context';
import { friendlyAuthError } from '@/auth/friendly-error';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { PasswordField } from '@/components/password-field';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useVersionGate } from '@/features/app-version/queries';
import { AuthLink, AuthScreen } from '@/features/auth/auth-screen';
import { openPrivacyNotice, openTerms } from '@/features/privacy/notice';
import { selectionFeedback } from '@/lib/haptics';

// The server's rule (server/internal/users): 8 to 128 characters.
const MIN_PASSWORD = 8;

// Email-first for v1 (docs/mobile-plan.md §4.1, §6) — phone verification is
// deferred, so registration collects email rather than a channel picker.
export default function RegisterScreen() {
  const { register } = useAuth();
  const { reason } = useLocalSearchParams<{ reason?: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const versionGate = useVersionGate();
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const ready = !!displayName.trim() && !!email.trim() && password.length >= MIN_PASSWORD && acceptedPrivacy;

  async function handleSubmit() {
    if (!ready || inFlight.current) return;
    inFlight.current = true;
    setError(undefined);
    setSubmitting(true);
    try {
      // The server publishes which notice and terms are current; accepting is
      // accepting those versions (the pages the links open).
      let gate = versionGate.data;
      if (!gate?.privacy_notice_version || !gate?.terms_version) gate = (await versionGate.refetch()).data;
      const privacyNoticeVersion = gate?.privacy_notice_version;
      const termsVersion = gate?.terms_version;
      if (!privacyNoticeVersion || !termsVersion) {
        setError(t('auth.privacyUnavailable'));
        return;
      }
      // Registration returns an authenticated session immediately (email
      // verification isn't required to read or write, per
      // docs/mobile-plan.md §4.1) — the auth guard in the root layout takes
      // over navigation into the app from here.
      await register({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        privacyNoticeVersion,
        termsVersion,
      });
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen
      title={t('auth.createAccountTitle')}
      body={t('auth.createAccountBody')}
      footer={
        <AuthLink
          prompt={t('auth.haveAccountPrompt')}
          action={t('common.signIn')}
          onPress={() => router.replace({ pathname: '/sign-in', params: reason ? { reason } : {} })}
        />
      }>
      <TextField
        label={t('auth.name')}
        hint={t('auth.nameHint')}
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <PasswordField
        ref={passwordRef}
        label={t('auth.password')}
        hint={t('auth.passwordHint', { min: MIN_PASSWORD })}
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        textContentType="newPassword"
        maxLength={128}
      />

      <View style={styles.consent}>
        <Pressable
          onPress={() => {
            selectionFeedback();
            setAcceptedPrivacy((v) => !v);
          }}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptedPrivacy }}
          accessibilityLabel={t('auth.acceptTermsAndPrivacy')}
          style={({ pressed }) => [styles.consentRow, pressed && styles.pressed]}>
          <View
            style={[
              styles.box,
              acceptedPrivacy
                ? { backgroundColor: theme.selected, borderColor: theme.selected }
                : { borderColor: theme.borderStrong },
            ]}>
            {acceptedPrivacy ? <Icon name="check" size={16} color="onSelected" strokeWidth={3} /> : null}
          </View>
          <ThemedText type="small" style={styles.consentText}>
            {t('auth.acceptTermsAndPrivacy')}
          </ThemedText>
        </Pressable>
        <AuthLink
          action={t('auth.readPrivacy')}
          onPress={() => void openPrivacyNotice(i18n.language)}
          style={styles.privacyLink}
        />
        <AuthLink
          action={t('auth.readTerms')}
          onPress={() => void openTerms(i18n.language)}
          style={styles.privacyLink}
        />
      </View>

      {/* Not under a field: it's about the whole form (an email already in
          use, the privacy notice not loading). */}
      {error ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}
      <Button title={t('common.createAccount')} onPress={handleSubmit} loading={submitting} disabled={!ready} />
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  consent: {
    alignItems: 'flex-start',
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    minHeight: 44,
  },
  pressed: {
    opacity: 0.6,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: Radius.xs + 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentText: {
    flex: 1,
  },
  // Lines the links up with the label above them, past the box.
  privacyLink: {
    marginLeft: 24 + Spacing.twoHalf - Spacing.two,
  },
});
