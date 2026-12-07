import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, formatMonthYear, weekdayNames } from '@/lib/format';
import { selectionFeedback } from '@/lib/haptics';
import { monthCells, monthOf, shiftMonth, toIsoDate } from './form-steps';

const CELL = 44;

/**
 * A month to tap a day in, instead of typing YYYY-MM-DD. Days after today
 * can't be chosen: a review is of a visit that already happened.
 */
export function DateCalendar({ value, onChange }: { value: string; onChange: (isoDate: string) => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [shown, setShown] = useState(() => monthOf(value));
  const today = new Date();
  const todayIso = toIsoDate(today);
  const atCurrentMonth = shown.year === today.getFullYear() && shown.month === today.getMonth();
  // Always six rows, so the form below doesn't jump between months.
  const days = monthCells(shown);
  const cells = [...days, ...Array<null>(42 - days.length).fill(null)];

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <NavButton
          icon="chevron-left"
          label={t('calendar.previousMonth')}
          onPress={() => setShown((m) => shiftMonth(m, -1))}
        />
        <ThemedText type="headline" accessibilityRole="header" accessibilityLiveRegion="polite">
          {formatMonthYear(shown.year, shown.month, i18n.language)}
        </ThemedText>
        <NavButton
          icon="chevron-right"
          label={t('calendar.nextMonth')}
          disabled={atCurrentMonth}
          onPress={() => setShown((m) => shiftMonth(m, 1))}
        />
      </View>

      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {weekdayNames(i18n.language).map((name, i) => (
          <View key={i} style={styles.weekday}>
            <ThemedText type="caption" themeColor="textSecondary">
              {name}
            </ThemedText>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((day, i) => {
          if (day == null) return <View key={`blank-${i}`} style={styles.cell} />;
          const date = new Date(shown.year, shown.month, day);
          const iso = toIsoDate(date);
          const selected = iso === value.trim();
          const isToday = iso === todayIso;
          const future = iso > todayIso;
          return (
            <View key={iso} style={styles.cell}>
              <Pressable
                onPress={() => {
                  if (!selected) selectionFeedback();
                  onChange(iso);
                }}
                disabled={future}
                accessibilityRole="button"
                accessibilityLabel={formatDate(date, i18n.language)}
                accessibilityState={{ selected, disabled: future }}
                style={({ pressed }) => [
                  styles.day,
                  isToday && !selected && { borderWidth: 1.5, borderColor: theme.borderStrong },
                  selected && { backgroundColor: theme.selected },
                  pressed && !selected && { backgroundColor: theme.backgroundElement },
                ]}>
                <ThemedText
                  type={selected || isToday ? 'smallBold' : 'small'}
                  themeColor={selected ? 'onSelected' : future ? 'textTertiary' : 'text'}>
                  {day}
                </ThemedText>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function NavButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'chevron-left' | 'chevron-right';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.nav, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    gap: Spacing.one,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nav: {
    width: CELL,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  week: {
    flexDirection: 'row',
  },
  weekday: {
    width: `${100 / 7}%`,
    alignItems: 'center',
    paddingVertical: Spacing.one,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: `${100 / 7}%`,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
