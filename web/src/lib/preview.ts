import { createHash } from 'node:crypto';
import type { Stats, Target } from './api.ts';
import { coverage, previewFonts } from './fonts.ts';
import { formatOneDecimal, nonEmpty } from './format.ts';
import { translate } from './i18n.ts';
import type { Lang } from './language.ts';

// Changes whenever the drawing changes, so chat apps fetch previews again.
// Version 1 was the API's own renderer.
const drawingVersion = '2';

export type PreviewData = {
  name: string;
  context: string;
  showAggregate: boolean;
  average: number;
  count: number;
  distribution: number[];
  countLabel: string;
  fewLabel: string;
  lang: Lang;
  unsupported: boolean;
};

export function previewData(t: Target, category: string, stats: Stats, lang: Lang): PreviewData {
  const { covers } = previewFonts();
  const count = stats.review_count ?? 0;
  const show = stats.confidence !== 'none' && stats.average != null;
  const name = coverage(t.name, covers);
  const context = coverage(nonEmpty(category, t.address_text).join(' · '), covers);
  return {
    name: name.text,
    context: context.text,
    showAggregate: show,
    average: show ? stats.average! : 0,
    count,
    distribution: stats.distribution ?? [0, 0, 0, 0, 0],
    countLabel: count === 0 ? translate(lang, 'target.noReviews') : translate(lang, 'target.reviews', { count }),
    fewLabel: count > 0 && !show ? translate(lang, 'target.notEnough') : '',
    lang,
    unsupported: !name.ok || !context.ok || !name.text,
  };
}

/** Changes exactly when the picture would. */
export const previewVersion = (d: PreviewData) =>
  createHash('sha256').update(JSON.stringify([drawingVersion, d])).digest('hex').slice(0, 12);

/** A page's og:image; image is undefined to keep the site-wide picture. */
export function placePreview(t: Target, category: string, stats: Stats, lang: Lang): { image?: string; alt: string } {
  const d = previewData(t, category, stats, lang);
  if (d.unsupported) return { alt: '' };
  const image = `/og/t/${encodeURIComponent(t.slug)}.png?lang=${lang}&v=${previewVersion(d)}`;
  const alt = d.showAggregate
    ? `${translate(lang, 'target.ratedSummary', { rating: formatOneDecimal(d.average), count: d.count })} · ${t.name}`
    : nonEmpty(t.name, d.countLabel).join(' · ');
  return { image, alt };
}
