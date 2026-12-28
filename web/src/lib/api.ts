import { notFound } from 'next/navigation';
import { cache } from 'react';
import { config } from './config.ts';
import type { components } from './schema';

type S = components['schemas'];
export type Category = Required<S['Category']>;
export type Target = S['Target'] & { id: string; name: string; slug: string; category_id: string };
export type TrendingTarget = Target & { recent_review_count?: number };
export type ListedReview = S['ListedReview'] & { id: string; overall_rating: number; created_at: string };
export type Stats = S['TargetStats'];
export type PriceSummary = S['PriceSummary'];

export class ApiError extends Error {
  status: number;
  /** Set when the place was merged into another: the survivor's slug. */
  mergedInto?: string;
  constructor(status: number, path: string, mergedInto?: string) {
    super(`API ${status} for ${path}`);
    this.status = status;
    this.mergedInto = mergedInto;
  }
}

/** One path segment; "." and ".." would otherwise climb out of the route. */
export function segment(s: string): string {
  if (s === '' || s === '.' || s === '..') throw new ApiError(404, s);
  return encodeURIComponent(s);
}

type Page<T> = { data: T; meta?: { next_cursor?: string; has_more?: boolean } };

// Categories are reference data and may be a minute old. Everything else is
// read fresh, so a hidden review or place disappears at once.
const defaultRevalidate = (path: string) => (path === '/categories' || path.startsWith('/categories/') ? 60 : 0);

// Once per request per URL, however many components ask.
const read = cache(async (url: string, path: string, revalidate: number): Promise<unknown> => {
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    ...(revalidate > 0 ? { next: { revalidate } } : { cache: 'no-store' as const }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => undefined)) as { error?: { details?: { merged_into_slug?: string } } } | undefined;
    throw new ApiError(res.status, path, body?.error?.details?.merged_into_slug);
  }
  return res.json();
});

/** A public, anonymous GET. */
export async function getPage<T>(path: string, query: Record<string, string | number> = {}, revalidate = defaultRevalidate(path)): Promise<Page<T>> {
  const q = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]));
  const url = `${config().apiBaseUrl}/api/v1${path}${q.size ? `?${q}` : ''}`;
  return (await read(url, path, revalidate)) as Page<T>;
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
