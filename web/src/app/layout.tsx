import type { Viewport } from 'next';
import { requestContext } from '../lib/context.ts';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0D1013',
  colorScheme: 'dark',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang } = await requestContext();
  return (
    <html lang={lang}>
      <head>
        <link rel="icon" href="/static/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/static/apple-touch-icon.png" />
        {[400, 800, 700].map((w) => (
          <link key={w} rel="preload" href={`/static/fonts/figtree-${w}.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
        <link rel="stylesheet" href={`/static/site.css?v=${process.env.CSS_VERSION}`} precedence="default" />
      </head>
      <body>{children}</body>
    </html>
  );
}
