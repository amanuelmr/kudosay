import { notFound } from 'next/navigation';
import { ArrowIcon, ChevronIcon, PinIcon } from '../../../components/icons.tsx';
import { Review } from '../../../components/review.tsx';
import { Band, Shell } from '../../../components/shell.tsx';
import { get, orNotFound, segment, type Category, type Stats, type Target } from '../../../lib/api.ts';
import { absoluteUrl } from '../../../lib/config.ts';
import { decodeParam, requestContext } from '../../../lib/context.ts';
import { excerpt, starText } from '../../../lib/format.ts';
import { link } from '../../../lib/head.ts';
import { translate } from '../../../lib/i18n.ts';
import { categoryName } from '../../../lib/place.ts';
import { placePreview } from '../../../lib/preview.ts';
import { findListedReview } from '../../../lib/listed-review.ts';

const uuid = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

export default async function ReviewPage(props: { params: Promise<{ id: string }> }) {
  const id = decodeParam((await props.params).id);
  if (!uuid.test(id)) notFound();
  const ctx = await requestContext();
  const t = (key: string, params?: Record<string, string>) => translate(ctx.lang, key, params);
  const review = await orNotFound(findListedReview(segment(id)));
  if (!review) notFound();
  const place = await orNotFound(get<Target>(`/targets/${review.target_id}`));
  if (place.moderation_status !== 'published') notFound();

  const [category, stats] = await Promise.all([
    get<Category>(`/categories/${place.category_id}`).catch(() => undefined),
    get<Stats>(`/targets/${place.id}/stats`).catch(() => undefined),
  ]);
  const categoryLabel = category ? categoryName(category, ctx.lang) : '';
  const preview = stats ? placePreview(place, categoryLabel, stats, ctx.lang) : undefined;
  const all = link(ctx, `/t/${encodeURIComponent(place.slug)}`);
  const summary = [review.title, review.body].find((s) => s?.trim()) ?? '';

  return (
    <Shell
      ctx={ctx}
      appLink={`kudosay://target/${encodeURIComponent(place.slug)}`}
      meta={{
        path: `/r/${review.id}`,
        title: `${starText(review.overall_rating)} ${t('review.reviewOf', { name: place.name })}`,
        description: excerpt(summary, 200),
        ogType: 'article',
        image: preview?.image ? { url: absoluteUrl(preview.image), alt: preview.alt } : undefined,
      }}
    >
      <div className="glow glow-corner" aria-hidden="true" />
      <div className="wrap single">
        <nav className="crumbs" aria-label={t('nav.breadcrumb')}>
          {category && <><a href={link(ctx, `/c/${encodeURIComponent(category.code)}`)}>{categoryLabel}</a><ChevronIcon /></>}
          <a href={all}>{place.name}</a>
        </nav>
        <h1 className="ph1 ph1-sm">{t('review.reviewOf', { name: place.name })}</h1>
        {place.address_text && <p className="paddr"><PinIcon />{place.address_text}</p>}
        <div className="single-review"><Review ctx={ctx} review={review} /></div>
        <p className="more"><a className="btn-ghost" href={all}>{t('review.seeAll', { name: place.name })}<ArrowIcon /></a></p>
      </div>
      <Band ctx={ctx} title={t('target.beenTo', { name: place.name })} body={t('target.beenToBody')} />
    </Shell>
  );
}
