import { get, getPage, type ListedReview, type Review } from './api.ts';

const maxPages = 10;

/**
 * GET /reviews/{id} has no reviewer name, photos, reply or helpful count, so
 * the review is looked up in its place's listing (50 a page). Past maxPages
 * it is shown without them; absent from a complete listing, it isn't public.
 */
export async function findListedReview(id: string): Promise<ListedReview | undefined> {
  const review = await get<Review>(`/reviews/${id}`);
  const query = { rating: review.overall_rating, limit: 50 };
  let cursor = '';
  for (let page = 0; page < maxPages; page++) {
    const res = await getPage<ListedReview[] | null>(`/targets/${review.target_id}/reviews`, cursor ? { ...query, cursor } : query);
    const found = res.data?.find((r) => r.id === review.id);
    if (found) return found;
    cursor = res.meta?.next_cursor ?? '';
    if (!cursor) return undefined;
  }
  return review as ListedReview;
}
