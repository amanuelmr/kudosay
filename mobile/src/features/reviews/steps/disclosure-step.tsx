import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { ChipGroup } from '../chip-group';
import { INCENTIVE_TYPES, MATERIAL_CONNECTIONS } from '../types';

// Trust-critical (docs/moderation-policy.md §6), so it gets its own card
// rather than reading as two more optional questions.
export function DisclosureStep({
  incentiveType,
  materialConnection,
  disclosureDetails,
  onChangeIncentiveType,
  onChangeMaterialConnection,
  onChangeDisclosureDetails,
}: {
  incentiveType: components['schemas']['IncentiveType'];
  materialConnection: components['schemas']['MaterialConnection'];
  disclosureDetails: string;
  onChangeIncentiveType: (value: components['schemas']['IncentiveType']) => void;
  onChangeMaterialConnection: (value: components['schemas']['MaterialConnection']) => void;
  onChangeDisclosureDetails: (value: string) => void;
}) {
  const { t } = useTranslation();
  const incentiveOptions = INCENTIVE_TYPES.map((value) => ({ value, label: t(`disclosure.incentiveOption.${value}`) }));
  const connectionOptions = MATERIAL_CONNECTIONS.map((value) => ({
    value,
    label: t(`disclosure.connectionOption.${value}`),
  }));
  const needsDetails = incentiveType !== 'none' || materialConnection !== 'none';
  const detailsRequired = incentiveType === 'other' || materialConnection === 'other';

  return (
    <Card style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.titleRow}>
          <Icon name="shield" size={20} color="text" />
          <ThemedText type="headline" accessibilityRole="header" style={styles.title}>
            {t('disclosure.title')}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('disclosure.body')}
        </ThemedText>
      </View>

      <View style={styles.field}>
        <ThemedText type="smallBold">{t('disclosure.incentiveQuestion')}</ThemedText>
        <ChipGroup options={incentiveOptions} value={incentiveType} onChange={onChangeIncentiveType} />
      </View>

      <View style={styles.field}>
        <ThemedText type="smallBold">{t('disclosure.relationshipQuestion')}</ThemedText>
        <ChipGroup options={connectionOptions} value={materialConnection} onChange={onChangeMaterialConnection} />
      </View>

      {needsDetails ? (
        <TextField
          label={t(detailsRequired ? 'disclosure.details' : 'disclosure.detailsOptional')}
          value={disclosureDetails}
          onChangeText={onChangeDisclosureDetails}
          placeholder={t('disclosure.detailsPlaceholder')}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.four,
  },
  heading: {
    gap: Spacing.one,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flex: 1,
  },
  field: {
    gap: Spacing.twoHalf,
  },
});
