import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  addisNow,
  DAYS,
  ethiopianTime,
  formatRanges,
  internationalTime,
  isAllDay,
  isOpen,
  lateEnd,
  type OpeningHours,
} from './opening-hours';

/** Whether it's open, today's hours, and the week on demand. Nothing without hours. */
export function OpeningHoursCard({ hours }: { hours?: OpeningHours }) {
  const { t, i18n } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  if (!hours || Object.keys(hours).length === 0) return null;

  const open = isOpen(hours, now);
  const today = addisNow(now).day;
  const until = lateEnd(hours, now);
  const amharic = i18n.language === 'am';
  // A single time, in the same order formatRanges puts the clocks.
  const closing = until
    ? amharic
      ? { primary: ethiopianTime(until, true), secondary: internationalTime(until) }
      : {
          primary: internationalTime(until),
          secondary: `${ethiopianTime(until, false)} ${t('hours.ethiopian')}`,
        }
    : undefined;

  return (
    <Card>
      <View style={styles.header}>
        <ThemedText type="smallBold" accessibilityRole="header">
          {t('hours.title')}
        </ThemedText>
        {open === undefined ? null : (
          <ThemedText type="smallBold" themeColor={open ? 'verified' : 'textSecondary'}>
            {open ? t('hours.open') : t('hours.closedNow')}
          </ThemedText>
        )}
      </View>
      {closing ? (
        <View accessible>
          <ThemedText type="small">{t('hours.until', { time: closing.primary })}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {closing.secondary}
          </ThemedText>
        </View>
      ) : null}
      {(expanded ? DAYS : closing ? [] : [DAYS[today]]).map((day) => (
        <DayRow
          key={day}
          label={day === DAYS[today] ? t('hours.today') : t(`hours.day.${day}`)}
          ranges={hours[day]}
        />
      ))}
      <Pressable
        onPress={() => setExpanded(!expanded)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        hitSlop={8}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          {expanded ? t('hours.hideWeek') : t('hours.showWeek')}
        </ThemedText>
      </Pressable>
    </Card>
  );
}

function DayRow({ label, ranges }: { label: string; ranges?: string[][] }) {
  const { t, i18n } = useTranslation();
  const amharic = i18n.language === 'am';
  const times = ranges?.length && !isAllDay(ranges) ? formatRanges(ranges, amharic) : undefined;
  const primary =
    times?.primary ?? (!ranges ? t('hours.unknown') : ranges.length ? t('hours.allDay') : t('hours.closed'));

  return (
    <View style={styles.row} accessible>
      <ThemedText type="small" style={styles.day}>
        {label}
      </ThemedText>
      <View style={styles.times}>
        <ThemedText type="small">{primary}</ThemedText>
        {times ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {amharic ? times.secondary : `${times.secondary} ${t('hours.ethiopian')}`}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginVertical: Spacing.one,
  },
  day: {
    width: 88,
  },
  times: {
    flex: 1,
  },
});
