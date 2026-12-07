import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { formatDate } from '@/lib/format';
import { ChipGroup } from '../chip-group';
import { DateCalendar } from '../date-calendar';
import { dateChoiceFor, daysAgo, type DateChoice } from '../form-steps';
import { DISCOVERY_SOURCES, EXPECTATION_MATCHES, SOCIAL_DISCOVERY_SOURCES } from '../types';
import { experienceDateError, parsePrice } from '../validation';

export function ContextStep({
  experienceDate,
  discoverySource,
  expectationMatch,
  pricePaid,
  onChangeExperienceDate,
  onChangeDiscoverySource,
  onChangeExpectationMatch,
  onChangePricePaid,
}: {
  experienceDate: string;
  discoverySource?: components['schemas']['DiscoverySource'];
  expectationMatch?: components['schemas']['ExpectationMatch'];
  pricePaid: string;
  onChangeExperienceDate: (value: string) => void;
  onChangeDiscoverySource: (value: components['schemas']['DiscoverySource']) => void;
  onChangeExpectationMatch: (value: components['schemas']['ExpectationMatch'] | undefined) => void;
  onChangePricePaid: (value: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const discoveryOptions = DISCOVERY_SOURCES.map((value) => ({ value, label: t(`review.discovery.${value}`) }));
  const expectationOptions = EXPECTATION_MATCHES.map((value) => ({ value, label: t(`review.expectation.${value}`) }));
  const dateError = experienceDateError(experienceDate);
  const priceError = parsePrice(pricePaid).error;
  const isSocial = discoverySource ? SOCIAL_DISCOVERY_SOURCES.has(discoverySource) : false;
  // While the calendar is open the choice stays "pick", even when the day
  // tapped is today or yesterday: otherwise those would close it under the
  // user's finger by selecting the Today/Yesterday chips instead. A draft
  // that comes back with an earlier date opens with the calendar showing.
  const [picking, setPicking] = useState(() => dateChoiceFor(experienceDate) === 'pick');
  const dateChoice = picking ? 'pick' : dateChoiceFor(experienceDate);
  const pickedDate = dateError ? undefined : localDate(experienceDate);
  const dateOptions: { value: DateChoice; label: string }[] = [
    { value: 'today', label: t('review.dateToday') },
    { value: 'yesterday', label: t('review.dateYesterday') },
    // Once a day is picked, the chip names it.
    {
      value: 'pick',
      label: dateChoice === 'pick' && pickedDate ? formatDate(pickedDate, i18n.language) : t('review.datePick'),
    },
  ];

  function chooseDate(choice: DateChoice) {
    // The date is optional: tapping the selected chip again clears it.
    if (choice === dateChoice) {
      setPicking(false);
      onChangeExperienceDate('');
      return;
    }
    setPicking(choice === 'pick');
    onChangeExperienceDate(choice === 'today' ? daysAgo(0) : choice === 'yesterday' ? daysAgo(1) : '');
  }

  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <ThemedText type="subtitle" accessibilityRole="header">
          {t('review.contextTitle')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('review.contextBody')}
        </ThemedText>
      </View>

      <View style={styles.field}>
        <ThemedText type="smallBold">{t('review.whenLabel')}</ThemedText>
        <ChipGroup options={dateOptions} value={dateChoice} onChange={chooseDate} />
        {dateChoice === 'pick' ? <DateCalendar value={experienceDate} onChange={onChangeExperienceDate} /> : null}
        {dateError ? (
          <ThemedText type="small" themeColor="danger">
            {t(dateError === 'future' ? 'review.dateFuture' : 'review.dateFormat')}
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.field}>
        <ThemedText type="smallBold">{t('review.discoveryLabel')}</ThemedText>
        <ChipGroup
          options={discoveryOptions}
          value={discoverySource}
          onChange={(value) => {
            onChangeDiscoverySource(value);
            if (!SOCIAL_DISCOVERY_SOURCES.has(value)) onChangeExpectationMatch(undefined);
          }}
        />
      </View>

      {isSocial ? (
        <View style={styles.field}>
          <ThemedText type="smallBold">{t('review.expectationLabel')}</ThemedText>
          <ChipGroup options={expectationOptions} value={expectationMatch} onChange={onChangeExpectationMatch} />
        </View>
      ) : null}

      <TextField
        label={t('review.priceLabel')}
        value={pricePaid}
        onChangeText={onChangePricePaid}
        placeholder={t('review.pricePlaceholder')}
        keyboardType="numeric"
        error={priceError ? t('review.priceInvalid') : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
  },
  heading: {
    gap: Spacing.one,
  },
  field: {
    gap: Spacing.twoHalf,
  },
});

/** A YYYY-MM-DD date as local midnight (new Date('…') would read it as UTC). */
function localDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}
