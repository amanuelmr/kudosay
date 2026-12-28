import { NextResponse, type NextRequest } from 'next/server';
import { config as settings } from './lib/config.ts';
import { pickLanguage } from './lib/language.ts';
import { preflight } from './lib/preflight.ts';
import { unavailablePage } from './lib/unavailable.ts';

const missingPath = '/_missing';
// Marks this process's own rewrite; a client can't know it.
const rewriteKey = crypto.randomUUID();

// Per request: what the pages need to know about the URL, and the security
// headers the Go server sent (internal/platform/web SecureHeaders, pages.go).
export async function proxy(request: NextRequest) {
  const c = settings();
  const nonce = btoa(crypto.randomUUID());
  let storage = '';
  try {
    const u = new URL(c.storagePublicBaseUrl);
    storage = ` ${u.protocol}//${u.host}`;
  } catch {
    // Not configured: photos aren't served from another origin.
  }
  const dev = process.env.NODE_ENV === 'development';
  // Looser than the Go pages' policy only where Next needs it: it ships
  // scripts, allowed here by nonce, and may fetch from its own origin.
  const csp =
    `default-src 'none'; script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}; ` +
    `style-src 'self'${dev ? " 'unsafe-inline'" : ''}; font-src 'self'; img-src 'self'${storage}; connect-src 'self'; ` +
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

  const headers = new Headers(request.headers);
  // The pages trust these, so whatever a client sent is dropped. Only our own
  // rewrite below, should it run the proxy again, keeps what the reader asked.
  const rewritten = headers.get('x-kd-rewrite') === rewriteKey;
  for (const name of [...headers.keys()]) {
    if (name === 'x-nonce' || (name.startsWith('x-kd-') && !rewritten)) headers.delete(name);
  }
  const { pathname, search } = request.nextUrl;
  if (!rewritten) {
    headers.set('x-kd-path', pathname);
    headers.set('x-kd-search', search);
  }
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);

  // One slash in front: "//host" would leave the site.
  const bare = `/${pathname.replace(/^\/+|\/+$/g, '')}`;
  const moveTo = pathname === '/favicon.ico' ? '/static/favicon.svg' : bare !== pathname ? bare + search : '';
  const result = moveTo ? { state: 'ok' as const } : await preflight(pathname);
  let response: Response;
  if (moveTo) {
    response = NextResponse.redirect(new URL(moveTo, request.url), pathname === '/favicon.ico' ? 301 : 308);
  } else if (result.state === 'down') {
    const { lang } = pickLanguage(request.nextUrl.searchParams.get('lang'), request.headers.get('accept-language'));
    response = unavailablePage(lang, pathname, search);
  } else if (result.state === 'moved') {
    response = NextResponse.redirect(new URL(result.to, request.url), 301);
  } else if (result.state === 'missing') {
    // A path no route matches: Next renders not-found on the server, with a 404.
    headers.set('x-kd-rewrite', rewriteKey);
    response = NextResponse.rewrite(new URL(missingPath, request.url), { request: { headers } });
  } else {
    response = NextResponse.next({ request: { headers } });
  }
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

// Everything, so no response goes without the policy and no page reads an
// internal header the client wrote. Only page routes are preflighted.
export const config = { matcher: ['/:path*'] };
