import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { NextConfig } from 'next';

// Put in the stylesheet's URL so a new deploy isn't hidden behind a day of
// browser cache.
const cssVersion = createHash('sha256').update(readFileSync('public/static/site.css')).digest('hex').slice(0, 12);


const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  // Photos come straight from storage; nothing is resized (or written) here.
  images: { unoptimized: true },
  env: { CSS_VERSION: cssVersion },
  // The share images read their fonts from disk at run time.
  outputFileTracingIncludes: { '/og/t/*': ['./assets/og/*'] },
  // Next's own redirect would go out without the security policy; src/proxy.ts
  // does it instead.
  skipTrailingSlashRedirect: true,
  async headers() {
    const security = [
      // A floor for anything that never reaches src/proxy.ts, which replaces
      // it with the page's policy.
      { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ...(process.env.APP_ENV === 'production'
        ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
        : []),
    ];
    return [
      { source: '/:path*', headers: security },
      { source: '/static/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }] },
    ];
  },
};

export default nextConfig;
