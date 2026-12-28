import { translate } from './i18n.ts';
import type { Lang } from './language.ts';

export type Ctx = {
  lang: Lang;
  /** The reader chose ?lang=, so internal links keep it. */
  explicit: boolean;
  path: string;
  search: string;
};

/** Adds ?lang= to internal links when the reader chose a language. */
export function link(ctx: Pick<Ctx, 'lang' | 'explicit'>, path: string, query: Record<string, string> = {}): string {
  const q = new URLSearchParams(query);
  if (ctx.explicit) q.set('lang', ctx.lang);
  q.sort();
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

export function langSwitchUrl(ctx: Ctx): string {
  const q = new URLSearchParams(ctx.search);
  q.set('lang', ctx.lang === 'am' ? 'en' : 'am');
  q.sort();
  return `${ctx.path}?${q}`;
}

export type PageMeta = {
  path: string;
  title: string;
  description: string;
  ogType?: 'website' | 'article';
  image?: { url: string; alt: string };
};

export type HeadData = {
  title: string;
  description: string;
  canonical: string;
  altEn: string;
  altAm: string;
  altDefault: string;
  siteName: string;
  ogType: string;
  ogTitle: string;
  image: string;
  imageAlt: string;
};

export function headData(ctx: Pick<Ctx, 'lang' | 'explicit'>, baseUrl: string, meta: PageMeta): HeadData {
  const abs = baseUrl + meta.path;
  const siteName = translate(ctx.lang, 'siteName');
  return {
    title: `${meta.title} · ${siteName}`,
    description: meta.description,
    // A page chosen by ?lang= is its own language version; the bare URL
    // negotiates and is the x-default.
    canonical: ctx.explicit ? `${abs}?lang=${ctx.lang}` : abs,
    altEn: `${abs}?lang=en`,
    altAm: `${abs}?lang=am`,
    altDefault: abs,
    siteName,
    ogType: meta.ogType ?? 'website',
    ogTitle: meta.title,
    image: meta.image?.url ?? `${baseUrl}/static/og.png`,
    imageAlt: meta.image?.alt ?? `${siteName} — ${translate(ctx.lang, 'tagline')}`,
  };
}

/** JSON for a <script> data block: "<" can't end the element. */
export const safeJson = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');
