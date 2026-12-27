import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient, unwrap, unwrapList } from '@/api/client';
import type { components } from '@/api/schema';

import { QUEUE_LIMIT, type Queue } from './helpers';

// The moderation endpoints answer with an untyped envelope, so their shapes
// are written out here.
export type Report = {
  id: string;
  review_id?: string;
  target_id?: string;
  reason: string;
  details?: string;
  status: string;
  created_at: string;
};

export type Claim = {
  id: string;
  place_name: string;
  claimant_name: string;
  method: string;
  message?: string;
  owner_count: number;
  created_at: string;
};

export type Place = components['schemas']['Target'];
export type Review = components['schemas']['Review'];

export type QueueItems = { reports: Report[]; places: Place[]; reviews: Review[]; claims: Claim[] };

const query = { limit: QUEUE_LIMIT };

const fetchers: { [Q in Queue]: () => Promise<QueueItems[Q]> } = {
  reports: async () =>
    unwrapList(await apiClient.GET('/api/v1/moderation/reports', { params: { query } })) as Report[],
  places: async () =>
    unwrapList(await apiClient.GET('/api/v1/moderation/targets', { params: { query } })) as Place[],
  reviews: async () =>
    unwrapList(await apiClient.GET('/api/v1/moderation/reviews', { params: { query } })) as Review[],
  claims: async () =>
    unwrapList(await apiClient.GET('/api/v1/moderation/claims', { params: { query } })) as Claim[],
};

export function useQueue<Q extends Queue>(queue: Q) {
  return useQuery({ queryKey: ['moderation', queue], queryFn: fetchers[queue] });
}

export function useReport(id: string) {
  return useQuery({
    queryKey: ['moderation', 'report', id],
    queryFn: async () =>
      unwrap(await apiClient.GET('/api/v1/moderation/reports/{id}', { params: { path: { id } } })).data as Report,
  });
}

export function usePlace(id: string | undefined) {
  return useQuery({
    queryKey: ['moderation', 'place', id],
    enabled: !!id,
    queryFn: async () =>
      unwrap(await apiClient.GET('/api/v1/targets/{idOrSlug}', { params: { path: { idOrSlug: id! } } }))
        .data as Place,
  });
}

export function useReview(id: string | undefined) {
  return useQuery({
    queryKey: ['moderation', 'review', id],
    enabled: !!id,
    queryFn: async () =>
      unwrap(await apiClient.GET('/api/v1/reviews/{id}', { params: { path: { id: id! } } })).data as Review,
  });
}

export type ModerationAction =
  | { type: 'review'; id: string; action: 'approve' | 'hide' | 'reject' | 'remove'; note: string; reportId?: string }
  | { type: 'place'; id: string; action: 'approve' | 'hide' | 'remove'; note: string; reportId?: string }
  | { type: 'dismiss'; id: string; note: string }
  | { type: 'claim'; id: string; decision: 'approved' | 'rejected'; note: string }
  | { type: 'suspend'; id: string; note: string };

async function resolveReport(id: string, status: 'resolved' | 'dismissed', note: string) {
  unwrap(
    await apiClient.POST('/api/v1/moderation/reports/{id}/resolve', {
      params: { path: { id } },
      body: { status, note: note || undefined },
    })
  );
}

export async function runModerationAction(input: ModerationAction) {
  const note = input.note.trim();
  const params = { path: { id: input.id } };
  switch (input.type) {
    case 'review':
    case 'place': {
      const body = { note: note || undefined };
      if (input.type === 'review') {
        unwrap(
          await apiClient.POST('/api/v1/moderation/reviews/{id}/decision', {
            params,
            body: { ...body, action: input.action },
          })
        );
      } else {
        unwrap(
          await apiClient.POST('/api/v1/moderation/targets/{id}/decision', {
            params,
            body: { ...body, action: input.action },
          })
        );
      }
      // Acting on a report's subject also closes the report. Both calls are
      // safe to repeat if the second one fails.
      if (input.reportId) await resolveReport(input.reportId, 'resolved', note);
      return;
    }
    case 'dismiss':
      return resolveReport(input.id, 'dismissed', note);
    case 'claim':
      unwrap(
        await apiClient.POST('/api/v1/moderation/claims/{id}/decision', {
          params,
          body: { decision: input.decision, note: note || undefined },
        })
      );
      return;
    case 'suspend': {
      const { error, response } = await apiClient.POST('/api/v1/admin/users/{id}/suspend', {
        params,
        body: { note: note || undefined },
      });
      if (error) unwrap({ error, response });
    }
  }
}

export function useModerationAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: runModerationAction,
    // Also after a failure: part of it may have gone through, and a 403 means
    // the roles on the profile are out of date.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
      queryClient.invalidateQueries({ queryKey: ['users', 'me'] });
    },
  });
}
