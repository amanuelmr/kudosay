import { useMutation } from '@tanstack/react-query';

import { apiClient, unwrap } from '@/api/client';
import type { components } from '@/api/schema';

export type ReportReason = components['schemas']['ReportCreate']['reason'];

// Order shown to the user: the most common reasons first.
export const REPORT_REASONS: ReportReason[] = [
  'fake_experience',
  'conflict_of_interest',
  'spam',
  'irrelevant',
  'duplicate',
  'unsupported_accusation',
  'personal_information',
  'harassment',
  'hate_speech',
  'manipulated_evidence',
];

// A place takes the same API reasons, but only those that can be true of one.
// There is no "wrong info" reason, so "irrelevant" carries it for places.
export const PLACE_REPORT_REASONS: ReportReason[] = [
  'irrelevant',
  'duplicate',
  'spam',
  'personal_information',
  'hate_speech',
];

export const MAX_REPORT_DETAILS = 2000;

export function useReportReview(reviewId: string | undefined) {
  return useMutation({
    mutationFn: async ({ reason, details }: { reason: ReportReason; details: string }) =>
      unwrap(
        await apiClient.POST('/api/v1/reviews/{id}/reports', {
          params: { path: { id: reviewId! } },
          body: { reason, details: details.trim() || undefined },
        })
      ),
  });
}

export function useReportPlace(targetId: string | undefined) {
  return useMutation({
    mutationFn: async ({ reason, details }: { reason: ReportReason; details: string }) =>
      unwrap(
        await apiClient.POST('/api/v1/targets/{id}/reports', {
          params: { path: { id: targetId! } },
          body: { reason, details: details.trim() || undefined },
        })
      ),
  });
}
