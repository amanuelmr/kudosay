import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { Button } from '@/components/button';
import { FormScreen } from '@/components/form-screen';
import { QueryError } from '@/components/query-error';
import { RadioList } from '@/components/radio-list';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  CLAIM_ROLES,
  MAX_CLAIM_CONTACT,
  MAX_CLAIM_NOTE,
  type ClaimRole,
} from '@/features/businesses/claim-message';
import { useClaimPlace } from '@/features/businesses/queries';
import { ReviewStatus, ReviewStatusText } from '@/features/reviews/review-status';
import { useTarget } from '@/features/targets/queries';
import { useTheme } from '@/hooks/use-theme';
import { successFeedback } from '@/lib/haptics';

const ERROR_KEYS: Record<number, string> = {
  409: 'claim.already',
  422: 'claim.invalid',
  429: 'claim.rateLimited',
};

export default function ClaimPlaceScreen() {
  // An id from the place page, a slug from a deep link; claims take only the id.
  const { idOrSlug } = useLocalSearchParams<{ idOrSlug: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const place = useTarget(idOrSlug);
  const placeId = place.data?.id;
  const claim = useClaimPlace(placeId ?? '');
  const [role, setRole] = useState<ClaimRole>();
  const [contact, setContact] = useState('');
  const [note, setNote] = useState('');
  const screenOptions = { headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } };
  const ready = !!placeId && !!role && contact.trim().length >= 5;

  if (claim.isSuccess) {
    return (
      <>
        <Stack.Screen options={{ ...screenOptions, headerBackVisible: false }} />
        <ReviewStatus
          icon="check"
          tone="done"
          title={t('claim.sentTitle')}
          actions={<Button title={t('common.done')} onPress={() => router.back()} />}>
          <ReviewStatusText>{t('claim.sent')}</ReviewStatusText>
        </ReviewStatus>
      </>
    );
  }

  if (place.isError && !place.data) {
    return (
      <>
        <Stack.Screen options={screenOptions} />
        <QueryError onRetry={() => place.refetch()} retrying={place.isRefetching} />
      </>
    );
  }

  const error = claim.error
    ? t((claim.error instanceof ApiError && ERROR_KEYS[claim.error.status]) || 'errors.generic')
    : undefined;

  return (
    <>
      <Stack.Screen options={screenOptions} />
      <FormScreen
        error={error}
        footer={
          <Button
            title={t('claim.submit')}
            disabled={!ready}
            loading={claim.isPending}
            onPress={() => ready && claim.mutate({ role, contact, note }, { onSuccess: () => successFeedback() })}
            style={styles.submit}
          />
        }>
        <View style={styles.container}>
          <View style={styles.heading}>
            <ThemedText type="subtitle" accessibilityRole="header">
              {t('claim.heading')}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('claim.body')}
            </ThemedText>
          </View>

          <RadioList
            label={t('claim.roleLabel')}
            options={CLAIM_ROLES.map((value) => ({ value, label: t(`claim.roles.${value}`) }))}
            value={role}
            onChange={setRole}
          />

          <TextField
            label={t('claim.contactLabel')}
            hint={t('claim.contactHint')}
            value={contact}
            onChangeText={setContact}
            maxLength={MAX_CLAIM_CONTACT}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TextField
            label={t('claim.noteLabel')}
            value={note}
            onChangeText={setNote}
            placeholder={t('claim.notePlaceholder')}
            multiline
            maxLength={MAX_CLAIM_NOTE}
            textAlignVertical="top"
            style={styles.note}
          />
        </View>
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
  },
  heading: {
    gap: Spacing.one,
  },
  note: {
    minHeight: 100,
    maxHeight: 220,
  },
  submit: {
    flex: 1,
  },
});
