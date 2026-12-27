import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/badge';
import { Card } from '@/components/card';
import { QueryError } from '@/components/query-error';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useMyClaims, type Claim } from '@/features/businesses/queries';

const TONE: Record<Claim['status'], BadgeTone> = {
  pending: 'warning',
  approved: 'verified',
  rejected: 'neutral',
  revoked: 'neutral',
};

/** Claims you've sent and where each one stands; nothing if you've sent none. */
export function MyClaims() {
  const { t } = useTranslation();
  const claims = useMyClaims();

  if (claims.isError && !claims.data) {
    return <QueryError onRetry={() => claims.refetch()} retrying={claims.isRefetching} />;
  }
  if (!claims.data?.length) return null;

  return (
    <View style={styles.list}>
      <ThemedText type="headline" accessibilityRole="header">
        {t('claim.mine')}
      </ThemedText>
      {claims.data.map((claim) => (
        <Card key={claim.id} style={styles.row}>
          <ThemedText style={styles.name} numberOfLines={2}>
            {claim.business_name}
          </ThemedText>
          <Badge label={t(`claim.status.${claim.status}`)} tone={TONE[claim.status]} />
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  name: {
    flex: 1,
  },
});
