import { config } from './config.ts';

// Why this exists: when a Server Component calls notFound() or throws, Next
// sends an empty shell and draws the 404 or error page in the browser. Asking
// the API first, from the proxy, lets a missing page be rendered on the server
// with its 404, and an unreachable API answer a plain 500, as the Go pages do.
export type Preflight = 'ok' | 'missing' | 'down';

const uuid = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

class Missing extends Error {}

async function read(path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${config().apiBaseUrl}/api/v1${path}`, { signal: AbortSignal.timeout(8000) });
  if (res.status === 404) throw new Missing();
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return ((await res.json()) as { data: Record<string, unknown> }).data;
}

export async function preflight(pathname: string): Promise<Preflight> {
  const [, kind, raw, ...rest] = pathname.split('/');
  try {
    if (pathname === '/') await read('/categories');
    if (!raw || rest.length > 0 || (kind !== 'c' && kind !== 't' && kind !== 'r')) return 'ok';
    const param = decodeURIComponent(raw);
    if (param === '.' || param === '..') return 'missing';
    const segment = encodeURIComponent(param);
    if (kind === 'c') {
      const category = await read(`/categories/${segment}`);
      return category.active && category.code === param ? 'ok' : 'missing';
    }
    if (kind === 'r' && !uuid.test(param)) return 'missing';
    const id = kind === 'r' ? String((await read(`/reviews/${segment}`)).target_id) : segment;
    return (await read(`/targets/${id}`)).moderation_status === 'published' ? 'ok' : 'missing';
  } catch (err) {
    if (err instanceof Missing || err instanceof URIError) return 'missing';
    console.error('preflight', pathname, err);
    return 'down';
  }
}
