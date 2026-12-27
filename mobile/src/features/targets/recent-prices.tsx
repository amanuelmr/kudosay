import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { formatNumber, formatRelative } from '@/lib/format';

type PriceSummary = components['schemas']['PriceSummary'];

export function RecentPrices({ summary }: { summary: PriceSummary }) {
  const { t, i18n } = useTranslation();
  const number = (value: number) => formatNumber(value, i18n.language);
  const amount = (value: number) => t('price.amount', { value: number(value) });
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // A day with no time: compared midnight to midnight, in local time.
  function when(date: string) {
    const day = new Date(`${date}T00:00:00`);
    return day >= today ? t('price.today') : formatRelative(day, i18n.language, today);
  }

  return (
    <Card style={styles.card}>
      <ThemedText type="headline" accessibilityRole="header">
        {t('price.title')}
      </ThemedText>
      <ThemedText type="small">
        {t('price.typical', {
          median: amount(summary.median),
          min: number(summary.min),
          max: number(summary.max),
          count: summary.count,
        })}
      </ThemedText>
      {summary.recent.map((point, index) => (
        <View key={index} style={styles.row} accessible>
          <ThemedText type="small">{amount(point.price)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {when(point.date)}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
});
