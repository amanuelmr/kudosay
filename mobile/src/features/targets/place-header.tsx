import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { Icon, type IconName } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { VerifiedTick } from '@/components/verified-tick';
import { Radius, Spacing } from '@/constants/theme';
import { categoryIcon } from '@/features/categories/category-style';
import { useTheme } from '@/hooks/use-theme';
import { useSettings } from '@/lib/settings';
import { OpeningHoursCard } from './opening-hours-card';
import { dialablePhone, directionsUrl, websiteUrl } from './place-links';

type Target = components['schemas']['Target'];

export type PlaceHeaderProps = {
  target: Target;
  categoryLabel?: string;
  categoryCode?: string;
};

/** The top of a place's page: its photo, name, where it is, and ways to reach it. */
export function PlaceHeader({ target, categoryLabel, categoryCode }: PlaceHeaderProps) {
  const { t } = useTranslation();
  const verified = target.verification_status === 'verified';
  const actions = placeActions(target, t);
  const directions = [
    target.landmark ? t('place.landmarkLine', { landmark: target.landmark }) : '',
    target.floor ? t('place.floorLine', { floor: target.floor }) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={styles.container}>
      <Cover uri={target.cover_url} categoryCode={categoryCode} />

      <View style={styles.titleBlock}>
        <ThemedText type="title" accessibilityRole="header">
          {target.name ?? t('common.unnamed')}
        </ThemedText>
        {categoryLabel ? (
          <ThemedText type="small" themeColor="textSecondary">
            {categoryLabel}
          </ThemedText>
        ) : null}
        {verified ? (
          <View style={styles.inlineRow}>
            <VerifiedTick size={15} />
            <ThemedText type="smallBold" themeColor="verified">
              {t('places.verified')}
            </ThemedText>
          </View>
        ) : null}
        {target.address_text ? (
          <View style={styles.inlineRow}>
            <Icon name="map-pin" size={15} color="textSecondary" />
            <ThemedText type="small" themeColor="textSecondary" style={styles.address}>
              {target.address_text}
            </ThemedText>
          </View>
        ) : null}
        {directions ? (
          <View style={styles.inlineRow}>
            <Icon name="map-pin" size={15} color="textSecondary" />
            <ThemedText type="small" themeColor="textSecondary" style={styles.address}>
              {directions}
            </ThemedText>
          </View>
        ) : null}
      </View>

      {actions.length > 0 ? (
        <View style={styles.actions}>
          {actions.map((action) => (
            <ActionButton key={action.key} icon={action.icon} label={action.label} url={action.url} />
          ))}
        </View>
      ) : null}

      <OpeningHoursCard hours={target.opening_hours} />
    </View>
  );
}

type PlaceAction = { key: string; icon: IconName; label: string; url: string };

/** Only the ways to reach a place it has data for: no dead buttons. */
function placeActions(target: Target, t: (key: string) => string): PlaceAction[] {
  const actions: PlaceAction[] = [];
  const phone = dialablePhone(target.phone);
  if (phone) actions.push({ key: 'call', icon: 'phone', label: t('place.call'), url: `tel:${phone}` });
  if (target.latitude != null && target.longitude != null) {
    actions.push({
      key: 'directions',
      icon: 'navigation',
      label: t('place.directions'),
      url: directionsUrl(target.latitude, target.longitude, target.name ?? '', Platform.OS === 'ios' ? 'ios' : 'android'),
    });
  }
  const website = websiteUrl(target.website);
  if (website) actions.push({ key: 'website', icon: 'globe', label: t('place.website'), url: website });
  return actions;
}

function ActionButton({ icon, label, url }: Omit<PlaceAction, 'key'>) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <Pressable
      // Said out loud rather than swallowed: a phone with no dialer, maps or
      // browser app (a tablet, a locked-down work phone) can't open the link.
      onPress={() => Linking.openURL(url).catch(() => Alert.alert(label, t('place.openFailed')))}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <Icon name={icon} size={20} color="text" />
      <ThemedText type="smallBold">{label}</ThemedText>
    </Pressable>
  );
}

/**
 * The newest review photo, or the category icon on a quiet tint when there
 * is none yet or data saver is on.
 */
function Cover({ uri, categoryCode }: { uri?: string; categoryCode?: string }) {
  const theme = useTheme();
  const { dataSaver } = useSettings();
  if (uri && !dataSaver) {
    return (
      <Image
        source={{ uri }}
        style={[styles.cover, { backgroundColor: theme.backgroundElement }]}
        contentFit="cover"
        transition={150}
        accessible={false}
      />
    );
  }
  return (
    <View style={[styles.cover, styles.placeholder, { backgroundColor: theme.backgroundElement }]}>
      <Icon name={categoryIcon(categoryCode)} size={44} color="textTertiary" strokeWidth={1.4} />
    </View>
  );
}

/** The header's shape while the place loads. */
export function PlaceHeaderSkeleton() {
  const { t } = useTranslation();
  return (
    <View style={styles.container} accessibilityRole="progressbar" accessibilityLabel={t('common.loading')}>
      {/* The cover's own shape, so the page doesn't jump when the photo arrives. */}
      <Skeleton aspectRatio={16 / 9} radius={Radius.xl} />
      <View style={styles.titleBlock}>
        <Skeleton width="70%" height={30} />
        <Skeleton width="40%" height={16} />
        <Skeleton width="55%" height={16} />
      </View>
      <View style={styles.actions}>
        <Skeleton width="31%" height={64} radius={Radius.md} />
        <Skeleton width="31%" height={64} radius={Radius.md} />
        <Skeleton width="31%" height={64} radius={Radius.md} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: Radius.xl,
    overflow: 'hidden',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    gap: Spacing.one,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 2,
  },
  address: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    minHeight: 64,
    borderRadius: Radius.md,
    paddingVertical: Spacing.twoHalf,
  },
  pressed: {
    opacity: 0.6,
  },
});
