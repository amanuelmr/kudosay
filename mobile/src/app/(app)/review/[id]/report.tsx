import { useLocalSearchParams } from 'expo-router';

import { ReportForm } from '@/features/reviews/report-form';
import { REPORT_REASONS, useReportReview } from '@/features/reviews/report-queries';

export default function ReportReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReportForm report={useReportReview(id)} reasons={REPORT_REASONS} copy="report" />;
}
