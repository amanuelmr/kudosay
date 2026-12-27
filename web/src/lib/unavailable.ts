import { translate } from './i18n.ts';
import type { Lang } from './language.ts';

// Sent when the API doesn't answer. A free instance takes under a minute to
// wake, so another try soon is likely to work.
export const retryAfterSeconds = 30;

const headers = { 'Retry-After': String(retryAfterSeconds), 'Cache-Control': 'no-store' };

/** For what isn't a page: share images and the sitemap. */
export const unavailableResponse = () => new Response('503 service unavailable\n', { status: 503, headers });

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The "try again" page, written by the proxy: there is nothing to render. */
export function unavailablePage(lang: Lang, path: string, search: string): Response {
  const t = (key: string) => escape(translate(lang, key));
  const other = new URLSearchParams(search);
  other.set('lang', lang === 'am' ? 'en' : 'am');
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t('unavailable.title')} · ${t('siteName')}</title>
<link rel="icon" href="/static/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/static/site.css?v=${process.env.CSS_VERSION ?? ''}">
</head>
<body>
<main class="page wrap rhero nf">
<h1 class="ph1">${t('unavailable.title')}</h1>
<p class="lead">${t('unavailable.body')}</p>
<p class="nf-links">
<a class="btn" href="${escape(path + search)}">${t('unavailable.retry')}</a>
<a class="btn-ghost" href="${escape(`${path}?${other}`)}">${t('langSwitch')}</a>
</p>
</main>
</body>
</html>
`;
  return new Response(html, { status: 503, headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' } });
}
