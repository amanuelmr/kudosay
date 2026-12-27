import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { Card } from '@/components/card';
import { ListRow } from '@/components/list-row';
import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/components/icon';
import { countLabel, isForbidden, QUEUES, type Queue } from '@/features/moderation/helpers';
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
  const queryClient = useQueryClient();

  // Others file and decide items too, so look again on every visit.
  useFocusEffect(
    useCallback(() => {
      queryClient.refetchQueries({ queryKey: ['moderation'], type: 'active' });
    }, [queryClient])
  );

  return (
    <ModerationScreen loads={Object.values(queues).filter((queue) => isForbidden(queue.error))}>
      {() => (
        <Card flush>
          {QUEUES.map((queue, index) => {
            const { data, isError, refetch } = queues[queue];
            return (
              <ListRow
                key={queue}
                icon={ICONS[queue]}
                label={t(`moderation.queues.${queue}`)}
                trailing={data ? <ThemedText type="smallBold">{countLabel(data.length)}</ThemedText> : null}
                detail={
                  isError
                    ? t('moderation.rowFailed')
                    : data
                      ? t('moderation.waiting', { count: data.length })
                      : t('common.loading')
                }
                // A failed row retries; the others still open.
                onPress={() => (isError ? void refetch() : router.push(`/moderation/${queue}`))}
                divided={index > 0}
              />
            );
          })}
        </Card>
      )}
    </ModerationScreen>
  );
}
