import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import type { components } from '@/api/schema';
import { useAuth } from '@/auth/context';
import { useRequireSignIn } from '@/auth/use-require-sign-in';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useMyClaims } from '@/features/businesses/queries';

/** "Own this place?" on the place page, until someone manages it or you have asked to. */
export function ClaimEntry({ place }: { place: components['schemas']['Target'] }) {
  const { t } = useTranslation();
  const { status } = useAuth();
  const requireSignIn = useRequireSignIn();
  const claimable = place.claimed === false;
  const claims = useMyClaims(claimable && status === 'signedIn');

  if (!claimable || !place.id) return null;
  // Signed in, wait to hear about a pending claim rather than flash the link.
  if (status === 'signedIn' && claims.isLoading) return null;

  const pending = claims.data?.some((c) => c.status === 'pending' && c.business_id === place.business_id);
  if (status === 'signedIn' && pending) {
    return (
      <ThemedText type="small" themeColor="textSecondary" style={styles.row}>
        {t('claim.pending')}
      </ThemedText>
    );
  }

  return (
    <Pressable
      onPress={() => requireSignIn(() => router.push(`/target/${place.id}/claim`), 'claimPlace')}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Icon name="store" size={16} color="textSecondary" />
      <ThemedText type="small" themeColor="textSecondary">
        {t('claim.action')}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: Spacing.one,
  },
  pressed: {
    opacity: 0.6,
  },
});
