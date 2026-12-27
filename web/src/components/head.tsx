import type { HeadData } from '../lib/head.ts';

// React moves these into <head>. Written out by hand, not through the Metadata
// API, so the tags match the Go pages and are never streamed into <body>.
export function Head({ head }: { head: HeadData }) {
  return (
    <>
      <title>{head.title}</title>
      <meta name="description" content={head.description} />
      <link rel="canonical" href={head.canonical} />
      <link rel="alternate" hrefLang="en" href={head.altEn} />
      <link rel="alternate" hrefLang="am" href={head.altAm} />
      <link rel="alternate" hrefLang="x-default" href={head.altDefault} />
      <meta property="og:site_name" content={head.siteName} />
      <meta property="og:type" content={head.ogType} />
      <meta property="og:title" content={head.ogTitle} />
      <meta property="og:description" content={head.description} />
      <meta property="og:url" content={head.canonical} />
      <meta property="og:image" content={head.image} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={head.imageAlt} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:image" content={head.image} />
    </>
  );
}
