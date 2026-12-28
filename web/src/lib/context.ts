import { headers } from 'next/headers';
import type { Ctx } from './head.ts';
import { pickLanguage } from './language.ts';

/** The request as the proxy saw it (src/proxy.ts). */
export async function requestContext(): Promise<Ctx & { nonce: string }> {
  const h = await headers();
  const search = h.get('x-kd-search') ?? '';
  return {
    ...pickLanguage(new URLSearchParams(search).get('lang'), h.get('accept-language')),
    path: h.get('x-kd-path') ?? '/',
    search,
    nonce: h.get('x-nonce') ?? '',
  };
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Dynamic params arrive percent-encoded for non-ASCII names. */
export function decodeParam(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
