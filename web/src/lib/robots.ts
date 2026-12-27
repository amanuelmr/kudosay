export function robotsTxt(baseUrl: string): string {
  const rules =
    'User-agent: *\nAllow: /$\nAllow: /c/\nAllow: /t/\nAllow: /r/\nAllow: /trust\nAllow: /privacy\nAllow: /terms\n' +
    'Disallow: /api/\nDisallow: /banner/\nDisallow: /docs\n';
  return baseUrl ? `${rules}\nSitemap: ${baseUrl}/sitemap.xml\n` : rules;
}
