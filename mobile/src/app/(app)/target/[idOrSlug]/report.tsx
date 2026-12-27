import { useLocalSearchParams } from 'expo-router';

import { ReportForm } from '@/features/reviews/report-form';
import { PLACE_REPORT_REASONS, useReportPlace } from '@/features/reviews/report-queries';

export default function ReportPlaceScreen() {
  // The place page links here with the place's id, which is what the API takes.
  const { idOrSlug } = useLocalSearchParams<{ idOrSlug: string }>();
  return <ReportForm report={useReportPlace(idOrSlug)} reasons={PLACE_REPORT_REASONS} copy="report.place" />;
}
