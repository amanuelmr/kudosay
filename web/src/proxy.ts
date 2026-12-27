import { NextResponse, type NextRequest } from 'next/server';
import { config as settings } from './lib/config.ts';
import { preflight } from './lib/preflight.ts';

const missingPath = '/_missing';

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
  // A rewrite below runs the proxy again: keep what the reader asked for.
  const rewritten = request.nextUrl.pathname === missingPath;
  if (!rewritten) {
    headers.set('x-kd-path', request.nextUrl.pathname);
    headers.set('x-kd-search', request.nextUrl.search);
  }
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', csp);

  const state = await preflight(request.nextUrl.pathname);
  if (state === 'down') {
    return new NextResponse('Internal Server Error\n', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': csp },
    });
  }
  // A path no route matches: Next renders not-found on the server, with a 404.
  const response = state === 'missing'
    ? NextResponse.rewrite(new URL(missingPath, request.url), { request: { headers } })
    : NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: ['/((?!_next/|static/|og/|health$|robots\\.txt$|sitemap\\.xml$|favicon\\.ico$|banner/|\\.well-known/).*)'],
};
