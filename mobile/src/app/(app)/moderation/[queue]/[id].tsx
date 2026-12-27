import { Redirect, useLocalSearchParams } from 'expo-router';

import { ClaimDetail, PlaceDetail, ReportDetail, ReviewDetail } from '@/features/moderation/details';
import { isQueue } from '@/features/moderation/helpers';

const DETAILS = { reports: ReportDetail, places: PlaceDetail, reviews: ReviewDetail, claims: ClaimDetail };

export default function ModerationDetailScreen() {
  const { queue, id } = useLocalSearchParams<{ queue: string; id: string }>();
  if (!isQueue(queue) || !id) return <Redirect href="/moderation" />;
  const Detail = DETAILS[queue];
  return <Detail key={id} id={id} />;
}
