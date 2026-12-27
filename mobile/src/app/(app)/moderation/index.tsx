import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/components/icon';
import { countLabel, QUEUES, type Queue } from '@/features/moderation/helpers';
import { ModerationScreen } from '@/features/moderation/moderation-screen';
import { useQueue } from '@/features/moderation/queries';

const ICONS: Record<Queue, IconName> = { reports: 'flag', places: 'map-pin', reviews: 'message', claims: 'building' };

export default function ModerationHubScreen() {
  const { t } = useTranslation();
  const queues = {
    reports: useQueue('reports'),
    places: useQueue('places'),
    reviews: useQueue('reviews'),
    claims: useQueue('claims'),
  };
  const { refetch: reports } = queues.reports;
  const { refetch: places } = queues.places;
  const { refetch: reviews } = queues.reviews;
  const { refetch: claims } = queues.claims;

  // Others file and decide items too, so look again on every visit.
  useFocusEffect(
    useCallback(() => {
      reports();
      places();
      reviews();
      claims();
    }, [reports, places, reviews, claims])
  );

  return (
    <ModerationScreen loads={Object.values(queues)}>
      {() => (
        <Card flush>
          {QUEUES.map((queue, index) => (
            <ListRow
              key={queue}
              icon={ICONS[queue]}
              label={t(`moderation.queues.${queue}`)}
              trailing={<ThemedText type="smallBold">{countLabel(queues[queue].data?.length ?? 0)}</ThemedText>}
              detail={t('moderation.waiting', { count: queues[queue].data?.length ?? 0 })}
              onPress={() => router.push(`/moderation/${queue}`)}
              divided={index > 0}
            />
          ))}
        </Card>
      )}
    </ModerationScreen>
  );
}
