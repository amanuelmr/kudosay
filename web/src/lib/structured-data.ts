import type { Stats, Target } from './api.ts';
import { excerpt, formatOneDecimal } from './format.ts';

/**
 * schema.org data for a place. The rating is included only when the page shows
 * one: it must not claim an aggregate the reader can't see.
 */
export function structuredData(baseUrl: string, t: Target, stats: Stats, showAggregate: boolean) {
  const description = excerpt(t.description ?? '', 300);
  return {
    '@context': 'https://schema.org',
    '@type': t.online_only ? 'Organization' : 'LocalBusiness',
    name: t.name,
    url: `${baseUrl}/t/${t.slug}`,
    ...(description && { description }),
    ...(t.phone && { telephone: t.phone }),
    ...(!t.online_only && {
      address: {
        '@type': 'PostalAddress',
        ...(t.address_text && { streetAddress: t.address_text }),
        addressCountry: 'ET',
      },
    }),
    ...(showAggregate &&
      stats.average != null && {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: formatOneDecimal(stats.average),
          reviewCount: stats.review_count ?? 0,
          bestRating: 5,
          worstRating: 1,
        },
      }),
  };
}
