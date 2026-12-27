import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { ThemedText } from '@/components/themed-text';
import { isQueue, type Queue } from '@/features/moderation/helpers';
import { ModerationScreen } from '@/features/moderation/moderation-screen';
import { useQueue, type Claim, type Place, type Report, type Review } from '@/features/moderation/queries';

export default function ModerationQueueScreen() {
  const { queue } = useLocalSearchParams<{ queue: string }>();
  return isQueue(queue) ? <QueueList queue={queue} /> : <Redirect href="/moderation" />;
}

function QueueList({ queue }: { queue: Queue }) {
  const { t } = useTranslation();
  const items = useQueue(queue);

  function row(item: Report | Place | Review | Claim): { title: string; detail?: string } {
    if ('reason' in item) {
      const key = item.review_id ? `report.reasons.${item.reason}` : `report.place.reasons.${item.reason}`;
      return { title: t(key, { defaultValue: item.reason }), detail: item.details };
    }
    if ('claimant_name' in item) return { title: item.place_name, detail: item.claimant_name };
    if ('overall_rating' in item) {
      return { title: item.title || t('moderation.rating', { rating: item.overall_rating }), detail: item.body };
    }
    const place = item as Place;
    return { title: place.name ?? '', detail: place.address_text };
  }

  return (
    <>
      <Stack.Screen options={{ title: t(`moderation.queues.${queue}`) }} />
      <ModerationScreen loads={[items]}>
        {() =>
          items.data?.length ? (
            items.data.map((item) => {
              const { title, detail } = row(item);
              return (
                <Card
                  key={item.id}
                  accessibilityLabel={title}
                  onPress={() => router.push(`/moderation/${queue}/${item.id}`)}>
                  <ThemedText type="headline" numberOfLines={2}>
                    {title}
                  </ThemedText>
                  {detail ? (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                      {detail}
                    </ThemedText>
                  ) : null}
                </Card>
              );
            })
          ) : (
            <EmptyState icon="check" title={t('moderation.empty')} />
          )
        }
      </ModerationScreen>
    </>
  );
}
