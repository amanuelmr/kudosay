import { notFound } from 'next/navigation';
import { config } from './config.ts';
import type { components } from './schema';

type S = components['schemas'];
export type Category = Required<S['Category']>;
export type Target = S['Target'] & { id: string; name: string; slug: string; category_id: string };
export type TrendingTarget = Target & { recent_review_count?: number };
export type ListedReview = S['ListedReview'] & { id: string; overall_rating: number; created_at: string };
export type Review = S['Review'] & { id: string; target_id: string; overall_rating: number; created_at: string };
export type Stats = S['TargetStats'];
export type PriceSummary = S['PriceSummary'];

export class ApiError extends Error {
  status: number;
  constructor(status: number, path: string) {
    super(`API ${status} for ${path}`);
    this.status = status;
  }
}

/** One path segment; "." and ".." would otherwise climb out of the route. */
export function segment(s: string): string {
  if (s === '' || s === '.' || s === '..') throw new ApiError(404, s);
  return encodeURIComponent(s);
}

type Page<T> = { data: T; meta?: { next_cursor?: string; has_more?: boolean } };

/** A public, anonymous GET, cached for a short while on the server. */
export async function getPage<T>(path: string, query: Record<string, string | number> = {}, revalidate = 60): Promise<Page<T>> {
  const q = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]));
  const url = `${config().apiBaseUrl}/api/v1${path}${q.size ? `?${q}` : ''}`;
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    next: { revalidate },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new ApiError(res.status, path);
  return (await res.json()) as Page<T>;
}

export const get = async <T>(path: string, query?: Record<string, string | number>, revalidate?: number) =>
  (await getPage<T>(path, query, revalidate)).data;

export const statusOf = (err: unknown) => (err instanceof ApiError ? err.status : undefined);

/** For pages: an API 404 is the site's 404; anything else is an error. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (statusOf(err) === 404) notFound();
    throw err;
  }
}

/** A mangled ?cursor= just means the first page. */
export async function pageFrom<T>(path: string, query: Record<string, string | number>, cursor: string) {
  if (cursor) {
    try {
      return { ...(await getPage<T>(path, { ...query, cursor })), first: false };
    } catch (err) {
      if (statusOf(err) !== 422) throw err;
    }
  }
  return { ...(await getPage<T>(path, query)), first: true };
}
