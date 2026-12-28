import { Stack, useLocalSearchParams } from 'expo-router';

import { QueryError } from '@/components/query-error';
import { ReportForm } from '@/features/reviews/report-form';
import { PLACE_REPORT_REASONS, useReportPlace } from '@/features/reviews/report-queries';
import { useTarget } from '@/features/targets/queries';

export default function ReportPlaceScreen() {
  // An id from the place page, a slug from a deep link; reports take only the id.
  const { idOrSlug } = useLocalSearchParams<{ idOrSlug: string }>();
  const place = useTarget(idOrSlug);
  const report = useReportPlace(place.data?.id);

  if (place.isError && !place.data) {
    return (
      <>
        <Stack.Screen options={{ headerShadowVisible: false }} />
        <QueryError onRetry={() => place.refetch()} retrying={place.isRefetching} />
      </>
    );
  }

  return <ReportForm report={report} reasons={PLACE_REPORT_REASONS} copy="report.place" disabled={!place.data?.id} />;
}
