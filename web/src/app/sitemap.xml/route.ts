import { connection } from 'next/server';
import { get, getPage, type Category, type Target } from '../../lib/api.ts';
import { absoluteUrl } from '../../lib/config.ts';
import { unavailableResponse } from '../../lib/unavailable.ts';

// The sitemap limit, less room for the fixed pages.
const maxPlaces = 50000 - 100;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const entry = (path: string, lastmod?: string) =>
  `<url><loc>${escape(absoluteUrl(path))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`;

export async function GET() {
  await connection();
  try {
    return await sitemap();
  } catch (err) {
    console.error('sitemap', err);
    return unavailableResponse();
  }
}

async function sitemap() {
  const urls = ['/', '/trust', '/privacy', '/terms'].map((p) => entry(p));
  for (const c of await get<Category[]>('/categories')) urls.push(entry(`/c/${encodeURIComponent(c.code)}`));

  // There is no sitemap endpoint, so the places are read a page at a time. The
  // one listing cached (an hour): it only names URLs, and reading it is costly.
  const places: Target[] = [];
  let cursor = '';
  do {
    const page = await getPage<Target[] | null>('/targets', { limit: 50, ...(cursor && { cursor }) }, 3600);
    places.push(...(page.data ?? []));
    cursor = page.meta?.next_cursor ?? '';
  } while (cursor && places.length < maxPlaces);
  places.sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  for (const p of places.slice(0, maxPlaces)) {
    const updated = p.updated_at ? new Date(p.updated_at).toISOString().slice(0, 10) : undefined;
    urls.push(entry(`/t/${encodeURIComponent(p.slug)}`, updated));
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
