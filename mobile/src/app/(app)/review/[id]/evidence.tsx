import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema';
import { ApiError } from '@/api/client';
import { Badge, type BadgeTone } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { FormScreen } from '@/components/form-screen';
import { Icon, type IconName } from '@/components/icon';
import { PhotoViewer, type ViewerPhoto } from '@/components/photo-viewer';
import { QueryError } from '@/components/query-error';
import { Skeleton } from '@/components/skeleton';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ChipGroup } from '@/features/reviews/chip-group';
import { pickAndCompressPhoto } from '@/features/reviews/photos';
import {
  countsTowardEvidenceLimit,
  useEvidence,
  useSubmitEvidence,
  type EvidenceKind,
} from '@/features/reviews/evidence-queries';
import { formatDate } from '@/lib/format';

type Evidence = components['schemas']['Evidence'];
type Kind = NonNullable<EvidenceKind>;
type Status = NonNullable<Evidence['status']>;

const MAX_EVIDENCE = 5;

const KINDS: Record<Kind, { labelKey: string; icon: IconName }> = {
  receipt: { labelKey: 'evidence.kindReceipt', icon: 'receipt' },
  order_screenshot: { labelKey: 'evidence.kindOrderScreenshot', icon: 'smartphone' },
  product_photo: { labelKey: 'evidence.kindProductPhoto', icon: 'image' },
  service_result: { labelKey: 'evidence.kindServiceResult', icon: 'check' },
  location_qr: { labelKey: 'evidence.kindLocationQr', icon: 'qr-code' },
};

const STATUSES: Record<Status, { labelKey: string; tone: BadgeTone; icon?: IconName }> = {
  staged: { labelKey: 'evidence.statusStaged', tone: 'neutral', icon: 'clock' },
  submitted: { labelKey: 'evidence.statusSubmitted', tone: 'neutral', icon: 'clock' },
  accepted: { labelKey: 'evidence.statusAccepted', tone: 'verified' },
  rejected: { labelKey: 'evidence.statusRejected', tone: 'danger' },
};

export default function EvidenceScreen() {
  const { id: reviewId } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const evidence = useEvidence(reviewId);
  const submitEvidence = useSubmitEvidence(reviewId);

  const [kind, setKind] = useState<Kind>('receipt');
  const [pickError, setPickError] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [viewing, setViewing] = useState<number>();

  const items = evidence.data ?? [];
  const counted = items.filter(countsTowardEvidenceLimit).length;
  const atLimit = counted >= MAX_EVIDENCE;
  // Only what the server gave a link for can be opened full screen.
  const viewable: ViewerPhoto[] = items.flatMap((item) =>
    item.id && item.access_url ? [{ id: item.id, url: item.access_url }] : []
  );

  async function addEvidence() {
    setPickError(undefined);
    submitEvidence.reset();
    setPicking(true);
    try {
      const picked = await pickAndCompressPhoto();
      if ('error' in picked) {
        setPickError(t('photos.permissionDenied'));
        return;
      }
      if ('canceled' in picked) return;
      submitEvidence.mutate({ kind, localUri: picked.uri });
    } catch {
      // Compressing or keeping the picked copy failed: nothing was sent.
      setPickError(t('errors.generic'));
    } finally {
      setPicking(false);
    }
  }

  const submitError = submitEvidence.error
    ? submitEvidence.error instanceof ApiError
      ? submitEvidence.error.message
      : t('errors.generic')
    : undefined;

  return (
    <>
      <Stack.Screen options={{ headerShadowVisible: false, headerStyle: { backgroundColor: theme.background } }} />
      <FormScreen
        error={pickError ?? submitError}
        footer={
          <Button
            title={t('evidence.addButton')}
            icon="image"
            onPress={addEvidence}
            // Without the list, the limit isn't known.
            disabled={atLimit || !evidence.isSuccess}
            loading={picking || submitEvidence.isPending}
            style={styles.add}
          />
        }>
        <View style={styles.container}>
          <Card style={styles.privacy}>
            <View style={[styles.privacyIcon, { backgroundColor: theme.primaryContainer }]}>
              <Icon name="lock" size={20} color="onPrimaryContainer" />
            </View>
            <View style={styles.privacyText}>
              <ThemedText type="smallBold">{t('evidence.privacyNotice')}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {t('evidence.body')}
              </ThemedText>
            </View>
          </Card>

          <View style={styles.field}>
            <ThemedText type="smallBold">{t('evidence.kindLabel')}</ThemedText>
            <ChipGroup
              options={(Object.keys(KINDS) as Kind[]).map((value) => ({ value, label: t(KINDS[value].labelKey) }))}
              value={kind}
              onChange={setKind}
            />
          </View>

          <View style={styles.field}>
            <View style={styles.sectionHeader}>
              <ThemedText type="smallBold" accessibilityRole="header">
                {t('evidence.listTitle')}
              </ThemedText>
              {evidence.isSuccess ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {t('photos.count', { added: counted, max: MAX_EVIDENCE })}
                </ThemedText>
              ) : null}
            </View>

            {evidence.isPending ? (
              <Card flush>
                {[0, 1].map((i) => (
                  <View key={i} style={[styles.row, i > 0 && { borderTopColor: theme.border, ...styles.divided }]}>
                    <Skeleton width={56} height={56} radius={Radius.sm} />
                    <View style={styles.rowText}>
                      <Skeleton width="50%" height={14} />
                      <Skeleton width="30%" height={12} />
                    </View>
                  </View>
                ))}
              </Card>
            ) : evidence.isError ? (
              <QueryError onRetry={() => evidence.refetch()} retrying={evidence.isRefetching} />
            ) : items.length === 0 ? (
              <View style={[styles.empty, { borderColor: theme.borderStrong }]}>
                <Icon name="receipt" size={24} color="textSecondary" strokeWidth={1.8} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
                  {t('evidence.empty')}
                </ThemedText>
              </View>
            ) : (
              <Card flush>
                {items.map((item, i) => (
                  <EvidenceRow
                    key={item.id ?? i}
                    item={item}
                    divided={i > 0}
                    onOpen={
                      item.id && item.access_url
                        ? () => setViewing(viewable.findIndex((p) => p.id === item.id))
                        : undefined
                    }
                  />
                ))}
              </Card>
            )}
            {atLimit ? (
              <ThemedText type="small" themeColor="textSecondary">
                {t('evidence.limitReached')}
              </ThemedText>
            ) : null}
          </View>
        </View>
      </FormScreen>
      {viewing != null && viewing >= 0 ? (
        <PhotoViewer photos={viewable} initialIndex={viewing} onClose={() => setViewing(undefined)} />
      ) : null}
    </>
  );
}

function EvidenceRow({ item, divided, onOpen }: { item: Evidence; divided: boolean; onOpen?: () => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const kind = item.kind ? KINDS[item.kind] : undefined;
  const status = item.status ? STATUSES[item.status] : undefined;
  const kindLabel = kind ? t(kind.labelKey) : (item.kind ?? '');
  return (
    <View style={[styles.row, divided && { borderTopColor: theme.border, ...styles.divided }]}>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessible={!!onOpen}
        accessibilityRole={onOpen ? 'imagebutton' : undefined}
        accessibilityLabel={onOpen ? t('evidence.open', { kind: kindLabel }) : undefined}
        style={({ pressed }) => [
          styles.thumb,
          { backgroundColor: theme.backgroundElement },
          pressed && styles.pressed,
        ]}>
        {item.access_url ? (
          <Image source={{ uri: item.access_url }} contentFit="cover" style={StyleSheet.absoluteFill} />
        ) : (
          <Icon name={kind?.icon ?? 'file'} size={22} color="textSecondary" />
        )}
      </Pressable>
      <View style={styles.rowText}>
        <ThemedText type="smallBold">{kindLabel}</ThemedText>
        {item.created_at ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {formatDate(item.created_at, i18n.language)}
          </ThemedText>
        ) : null}
        {status ? <Badge label={t(status.labelKey)} tone={status.tone} icon={status.icon} /> : null}
        {item.status === 'rejected' && item.note ? (
          <ThemedText type="small" themeColor="textSecondary">
            {item.note}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
  },
  privacy: {
    flexDirection: 'row',
    gap: Spacing.twoHalf,
  },
  privacyIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyText: {
    flex: 1,
    gap: Spacing.half,
  },
  field: {
    gap: Spacing.twoHalf,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoHalf,
    padding: Spacing.twoHalf,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  rowText: {
    flex: 1,
    gap: Spacing.one,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: Radius.lg,
  },
  center: {
    textAlign: 'center',
  },
  add: {
    flex: 1,
  },
});
