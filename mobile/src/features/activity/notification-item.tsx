import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Icon } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import { describeEventType } from './event-copy';
import { eventIcon, type ActivitySection } from './presentation';

type Notification = components['schemas']['Notification'];

/**
 * One notification: an icon for what it's about, the message, and when.
 * Unread ones are tinted, set in bold and marked with a dot.
 */
export function NotificationItem({
  notification,
  section,
  onPress,
}: {
  notification: Notification;
  /** The day heading it's under: today's and yesterday's need only the time. */
  section: ActivitySection;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const unread = !notification.read_at;
  const message = describeEventType(notification.event_type, notification.data);
  const when = formatDateTime(notification.created_at, i18n.language);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? `${t('activity.unread')}. ` : ''}${message}, ${when}`}
      style={({ pressed }) => [
        styles.row,
        unread && { backgroundColor: theme.backgroundElement },
        pressed && { opacity: 0.7 },
      ]}>
      <View style={[styles.icon, { backgroundColor: unread ? theme.primaryContainer : theme.backgroundElement }]}>
        <Icon
          name={eventIcon(notification.event_type)}
          size={20}
          color={unread ? 'onPrimaryContainer' : 'textSecondary'}
          strokeWidth={1.9}
        />
      </View>
      <View style={styles.body}>
        <ThemedText type={unread ? 'smallBold' : 'small'}>{message}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {section === 'earlier'
            ? formatDate(notification.created_at, i18n.language)
            : formatTime(notification.created_at, i18n.language)}
        </ThemedText>
      </View>
      {unread ? <View style={[styles.dot, { backgroundColor: theme.primary }]} /> : null}
    </Pressable>
  );
}

/** A notification's shape while the list loads. */
export function NotificationItemSkeleton() {
  return (
    <View style={styles.row}>
      <Skeleton width={40} height={40} radius={20} />
      <View style={styles.body}>
        <Skeleton width="85%" height={14} />
        <Skeleton width="30%" height={12} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.twoHalf,
    minHeight: 64,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: Spacing.one,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
