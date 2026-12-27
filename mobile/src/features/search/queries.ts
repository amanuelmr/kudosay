import { useQuery } from '@tanstack/react-query';

import { apiClient, unwrapList } from '@/api/client';
import type { SearchFilters } from './types';

/** One page of results; the API returns no total, so a full page means there may be more. */
export const SEARCH_PAGE_SIZE = 20;

export function useSearchTargets(query: string, filters: SearchFilters) {
  const trimmed = query.trim();
  return useQuery({
    // Spec minimum is 2 chars (server/api/openapi.yaml) — shorter queries are never sent.
    enabled: trimmed.length >= 2,
    queryKey: ['search', 'targets', trimmed, filters],
    queryFn: async () =>
      unwrapList(
        await apiClient.GET('/api/v1/search/targets', {
          params: {
            query: {
              q: trimmed,
              category: filters.category,
              type: filters.type,
              min_rating: filters.minRating,
              verified: filters.verified,
              limit: SEARCH_PAGE_SIZE,
            },
          },
        })
      ),
  });
}
