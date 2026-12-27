import { ApiError, get, segment, statusOf, type Category, type Stats, type Target } from '../../../../lib/api.ts';
import { decodeParam } from '../../../../lib/context.ts';
import { isLanguage } from '../../../../lib/language.ts';
import { categoryName } from '../../../../lib/place.ts';
import { previewData, previewVersion, type PreviewData } from '../../../../lib/preview.ts';
import { unavailableResponse } from '../../../../lib/unavailable.ts';
import { drawPreview } from './draw.tsx';

// Chat apps keep what they fetch, so this only absorbs bursts. Each version is
// drawn once, two at a time, so a burst of crawlers can't tie up the CPU.
const cacheSize = 64;
const cache = new Map<string, Promise<ArrayBuffer>>();
let drawing = 0;
const waiting: (() => void)[] = [];

async function limited(d: PreviewData) {
  while (drawing >= 2) await new Promise<void>((next) => waiting.push(next));
  drawing++;
  try {
    return await drawPreview(d);
  } finally {
    drawing--;
    waiting.shift()?.();
  }
}

function cached(version: string, d: PreviewData) {
  let image = cache.get(version);
  if (!image) {
    image = limited(d);
    cache.set(version, image);
    image.catch(() => cache.delete(version));
    if (cache.size > cacheSize) cache.delete(cache.keys().next().value!);
  }
  return image;
}

const notFound = () => new Response('404 page not found\n', { status: 404 });

/**
 * The language comes only from ?lang= (never the request headers), so one URL
 * always draws one picture.
 */
export async function GET(request: Request, context: { params: Promise<{ file: string }> }) {
  const file = decodeParam((await context.params).file);
  const slug = file.endsWith('.png') ? file.slice(0, -4) : '';
  if (!slug) return notFound();
  const query = new URL(request.url).searchParams;
  const q = query.get('lang') ?? '';
  const lang = isLanguage(q) ? q : 'en';
  try {
    const place = await get<Target>(`/targets/${segment(slug)}`);
    if (place.moderation_status !== 'published') return notFound();
    const [category, stats] = await Promise.all([
      get<Category>(`/categories/${place.category_id}`).catch(() => undefined),
      get<Stats>(`/targets/${place.id}/stats`),
    ]);
    const d = previewData(place, category ? categoryName(category, lang) : '', stats, lang);
    if (d.unsupported) return new Response(null, { status: 302, headers: { Location: '/static/og.png' } });

    const version = previewVersion(d);
    const etag = `"og-${version}"`;
    // A URL carrying the current version always draws this picture; any other
    // is re-checked hourly.
    const headers = {
      ETag: etag,
      'Cache-Control': query.get('v') === version ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    };
    const match = (request.headers.get('if-none-match') ?? '').split(',').map((s) => s.trim().replace(/^W\//, ''));
    if (match.includes(etag) || match.includes('*')) return new Response(null, { status: 304, headers });
    return new Response(await cached(version, d), { headers: { ...headers, 'Content-Type': 'image/png' } });
  } catch (err) {
    if (err instanceof ApiError && err.mergedInto) {
      const location = `/og/t/${encodeURIComponent(err.mergedInto)}.png?lang=${lang}`;
      return new Response(null, { status: 301, headers: { Location: location } });
    }
    if (statusOf(err) === 404) return notFound();
    console.error('drawing preview', slug, err);
    return unavailableResponse();
  }
}
