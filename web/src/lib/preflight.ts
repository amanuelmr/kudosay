import { config } from './config.ts';

// Why this exists: when a Server Component calls notFound() or throws, Next
// sends an empty shell and draws the 404 or error page in the browser. Asking
// the API first, from the proxy, lets a missing page be rendered on the server
// with its 404, a merged place be redirected, and an unreachable API answer a
// "try again" page.
export type Preflight = { state: 'ok' | 'missing' | 'down' } | { state: 'moved'; to: string };

const uuid = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

// A sleeping API instance takes 30-50 s to wake (docs/deploy.md).
const wakeTimeoutMs = 60_000;

class Missing extends Error {
  mergedInto?: string;
  constructor(mergedInto?: string) {
    super('not found');
    this.mergedInto = mergedInto;
  }
}

async function read(path: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const res = await fetch(`${config().apiBaseUrl}/api/v1${path}`, { cache: 'no-store', signal });
  if (res.status === 404) {
    const body = (await res.json().catch(() => undefined)) as { error?: { details?: { merged_into_slug?: string } } } | undefined;
    throw new Missing(body?.error?.details?.merged_into_slug);
  }
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return ((await res.json()) as { data: Record<string, unknown> }).data;
}

const ok: Preflight = { state: 'ok' };
const missing: Preflight = { state: 'missing' };

export async function preflight(pathname: string): Promise<Preflight> {
  const [, kind, raw, ...rest] = pathname.split('/');
  const signal = AbortSignal.timeout(wakeTimeoutMs);
  try {
    if (pathname === '/') await read('/categories', signal);
    if (!raw || rest.length > 0 || (kind !== 'c' && kind !== 't' && kind !== 'r')) return ok;
    const param = decodeURIComponent(raw);
    if (param === '.' || param === '..') return missing;
    const segment = encodeURIComponent(param);
    if (kind === 'c') {
      const category = await read(`/categories/${segment}`, signal);
      return category.active && category.code === param ? ok : missing;
    }
    if (kind === 'r' && !uuid.test(param)) return missing;
    const id = kind === 'r' ? String((await read(`/reviews/${segment}`, signal)).target_id) : segment;
    return (await read(`/targets/${id}`, signal)).moderation_status === 'published' ? ok : missing;
  } catch (err) {
    if (err instanceof Missing) {
      return kind === 't' && err.mergedInto ? { state: 'moved', to: `/t/${encodeURIComponent(err.mergedInto)}` } : missing;
    }
    if (err instanceof URIError) return missing;
    console.error('preflight', pathname, err);
    return { state: 'down' };
  }
}
