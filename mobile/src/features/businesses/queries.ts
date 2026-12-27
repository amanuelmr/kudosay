import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiClient, unwrap } from '@/api/client';
import type { components } from '@/api/schema';
import { claimBody, type ClaimDetails } from '@/features/businesses/claim-message';

export function useMyBusinesses() {
  return useQuery({
    queryKey: ['businesses', 'mine'],
    queryFn: async () => unwrap(await apiClient.GET('/api/v1/businesses/mine')).data,
  });
}

export function useBusinessTargets(businessId: string | undefined) {
  return useInfiniteQuery({
    enabled: !!businessId,
    queryKey: ['targets', 'by-business', businessId],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      unwrap(
        await apiClient.GET('/api/v1/targets', { params: { query: { business: businessId!, cursor: pageParam } } })
      ),
    getNextPageParam: (lastPage) => (lastPage.meta?.has_more ? lastPage.meta.next_cursor : undefined),
  });
}

// The list endpoint's items are untyped in the spec.
export type Claim = {
  id: string;
  business_id: string;
  business_name?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
};

const MY_CLAIMS_KEY = ['claims', 'mine'];

export function useMyClaims(enabled = true) {
  return useQuery({
    enabled,
    queryKey: MY_CLAIMS_KEY,
    queryFn: async () =>
      ((unwrap(await apiClient.GET('/api/v1/claims/mine')) as components['schemas']['DataEnvelope']).data ??
        []) as unknown as Claim[],
  });
}

export function useClaimPlace(targetId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (details: ClaimDetails) =>
      unwrap(
        await apiClient.POST('/api/v1/targets/{id}/claims', {
          params: { path: { id: targetId } },
          body: claimBody(details),
        })
      ),
    // Either outcome means there is now a claim the place page should know about.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: MY_CLAIMS_KEY });
      void queryClient.invalidateQueries({ queryKey: ['targets'] });
    },
  });
}
