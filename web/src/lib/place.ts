import type { Category, Target } from './api.ts';
import { formatOneDecimal, nonEmpty, roundStars } from './format.ts';
import { link } from './head.ts';
import { translate } from './i18n.ts';
import type { Lang } from './language.ts';

// The same rules as the Go pages: a list never shows a rating the place page
// would withhold.
export const minSample = 3;

export type PlaceItem = {
  name: string;
  url: string;
  area: string;
  rating: string;
  stars: number;
  few: boolean;
  fewNote: string;
  count: string;
  extra: string;
  summary: string;
};

export function placeItem(ctx: { lang: Lang; explicit: boolean }, t: Target, extra = ''): PlaceItem {
  const count = t.review_count ?? 0;
  const item: PlaceItem = {
    name: t.name,
    url: link(ctx, `/t/${encodeURIComponent(t.slug)}`),
    area: t.address_text ?? '',
    rating: '',
    stars: 0,
    few: false,
    fewNote: '',
    count: translate(ctx.lang, 'target.reviews', { count }),
    extra,
    summary: '',
  };
  if (count >= minSample && t.average_rating != null) {
    item.rating = formatOneDecimal(t.average_rating);
    item.stars = roundStars(t.average_rating);
    item.summary = translate(ctx.lang, 'target.ratedSummary', { rating: item.rating, count });
  } else {
    item.few = true;
    item.fewNote = translate(ctx.lang, 'target.notEnough');
    item.summary = translate(ctx.lang, 'target.fewSummary', { reviews: item.count });
  }
  return item;
}

export const categoryName = (c: Category, lang: Lang) => c.name_translations?.[lang] || c.name;

export function directionsLine(lang: Lang, t: Target): string {
  return nonEmpty(
    t.landmark ? translate(lang, 'target.landmark', { landmark: t.landmark }) : '',
    t.floor ? translate(lang, 'target.floor', { floor: t.floor }) : '',
  ).join(' · ');
}
