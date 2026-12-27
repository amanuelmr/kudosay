import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { FilterChip } from '@/features/search/filter-chip';
import { DAYS, draftRange, formatRanges, type Day, type DayDraft, type HoursDraft } from './opening-hours';

type Props = { value: HoursDraft; onChange: (value: HoursDraft) => void };

/** Each day: open with one range, closed, or (neither chip) not said. */
export function OpeningHoursEditor({ value, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const amharic = i18n.language === 'am';

  function set(day: Day, entry: DayDraft | undefined) {
    onChange({ ...value, [day]: entry });
  }

  function toggle(day: Day, open: boolean) {
    const current = value[day];
    if (current?.open === open) return set(day, undefined);
    // Most places keep the same hours, so start from a day already filled in.
    const like = DAYS.map((d) => value[d]).find((entry) => entry?.open);
    set(day, { open, from: like?.from ?? '08:00', to: like?.to ?? '18:00' });
  }

  return (
    <View style={styles.container}>
      {DAYS.map((day) => {
        const entry = value[day];
        const name = t(`hours.day.${day}`);
        const range = entry?.open ? draftRange(entry) : undefined;
        const preview = range && formatRanges([range], amharic);
        return (
          <View key={day} style={styles.day}>
            <View style={styles.row}>
              <ThemedText type="smallBold" style={styles.name}>
                {name}
              </ThemedText>
              <FilterChip
                label={t('hours.dayOpen')}
                accessibilityLabel={`${name}: ${t('hours.dayOpen')}`}
                selected={entry?.open === true}
                onPress={() => toggle(day, true)}
              />
              <FilterChip
                label={t('hours.dayClosed')}
                accessibilityLabel={`${name}: ${t('hours.dayClosed')}`}
                selected={entry?.open === false}
                onPress={() => toggle(day, false)}
              />
            </View>
            {entry?.open ? (
              <>
                <View style={styles.row}>
                  {(['from', 'to'] as const).map((key) => (
                    <View key={key} style={styles.input}>
                      <TextField
                        label={t(`hours.${key}`)}
                        value={entry[key]}
                        onChangeText={(text) => set(day, { ...entry, [key]: text })}
                        keyboardType="numbers-and-punctuation"
                        maxLength={5}
                        autoCorrect={false}
                      />
                    </View>
                  ))}
                </View>
                {preview ? (
                  <ThemedText type="caption" themeColor="textSecondary">
                    {preview.primary} · {preview.secondary}
                  </ThemedText>
                ) : null}
              </>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  day: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
  },
  input: {
    flex: 1,
  },
});
