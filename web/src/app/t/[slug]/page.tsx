import { notFound } from 'next/navigation';
import { DownloadPrompt } from '../../../components/download.tsx';
import { ArrowIcon, ChevronIcon, PinIcon, TickIcon } from '../../../components/icons.tsx';
import { Review } from '../../../components/review.tsx';
import { Band, Shell } from '../../../components/shell.tsx';
import { Stars } from '../../../components/stars.tsx';
import { get, orNotFound, pageFrom, segment, type Category, type ListedReview, type PriceSummary, type Stats, type Target } from '../../../lib/api.ts';
import { absoluteUrl, config } from '../../../lib/config.ts';
import { decodeParam, first, requestContext, type SearchParams } from '../../../lib/context.ts';
import { download } from '../../../lib/download.ts';
import { formatDate, formatOneDecimal, formatPrice, nonEmpty, roundStars, starText } from '../../../lib/format.ts';
import { link, safeJson } from '../../../lib/head.ts';
import { hoursView, type HoursLine, type OpeningHours } from '../../../lib/hours.ts';
import { translate } from '../../../lib/i18n.ts';
import { categoryName, directionsLine } from '../../../lib/place.ts';
import { placePreview } from '../../../lib/preview.ts';
import { structuredData } from '../../../lib/structured-data.ts';

const reviewsPerPage = 20;

function Line({ line }: { line: HoursLine }) {
  return <>{line.primary}{line.secondary && <> <span className="hours-alt">· {line.secondary}</span></>}</>;
}

export default async function PlacePage(props: { params: Promise<{ slug: string }>; searchParams: SearchParams }) {
  const slug = decodeParam((await props.params).slug);
  const query = await props.searchParams;
  const ctx = await requestContext();
  const t = (key: string, params?: Record<string, string | number>) => translate(ctx.lang, key, params);
  const place = await orNotFound((async () => get<Target>(`/targets/${segment(slug)}`))());
  // The API hides unpublished places, merged ones included, so the Go site's
  // redirect to the surviving place can't be reproduced (web/README.md).
  if (place.moderation_status !== 'published') notFound();

  const path = `/t/${encodeURIComponent(place.slug)}`;
  const n = /^\d+$/.test(first(query.rating)) ? Number(first(query.rating)) : 0;
  const rating = n >= 1 && n <= 5 ? n : 0;

  const [category, stats, prices, reviews] = await Promise.all([
    get<Category>(`/categories/${place.category_id}`).catch(() => undefined),
    orNotFound(get<Stats>(`/targets/${place.id}/stats`)),
    get<PriceSummary | null>(`/targets/${place.id}/price-summary`),
    pageFrom<ListedReview[] | null>(
      `/targets/${place.id}/reviews`,
      { limit: reviewsPerPage, ...(rating && { rating }) },
      first(query.cursor),
    ),
  ]);

  const count = stats.review_count ?? 0;
  // Same rule as the app: below 3 reviews there's no aggregate to show.
  const show = stats.confidence !== 'none' && stats.average != null;
  const average = show ? formatOneDecimal(stats.average!) : '';
  const verified = show && stats.verified_count && stats.verified_average != null ? formatOneDecimal(stats.verified_average) : '';
  const categoryLabel = category ? categoryName(category, ctx.lang) : '';
  const directions = directionsLine(ctx.lang, place);
  const hours = hoursView(ctx.lang, place.opening_hours as OpeningHours | undefined, new Date());
  const preview = placePreview(place, categoryLabel, stats, ctx.lang);
  const next = reviews.meta?.next_cursor;
  const home = link(ctx, '/');
  const amount = (v: number) => t('price.amount', { value: formatPrice(v) });
  const title = show ? `${place.name} — ${average}★ (${count})` : place.name;
  const items = reviews.data ?? [];

  return (
    <Shell
      ctx={ctx}
      appLink={`kudosay://target/${encodeURIComponent(place.slug)}`}
      meta={{
        path,
        title,
        description: nonEmpty(categoryLabel, place.address_text, t('tagline')).join(' · '),
        image: preview.image ? { url: absoluteUrl(preview.image), alt: preview.alt } : undefined,
      }}
    >
      <script type="application/ld+json">{safeJson(structuredData(config().baseUrl, place, stats, show))}</script>
      <div className="glow glow-corner" aria-hidden="true" />
      <div className="wrap">
        <section className="phero">
          <div>
            <nav className="crumbs" aria-label={t('nav.breadcrumb')}>
              <a href={`${home}#categories`}>{t('nav.categories')}</a>
              {category && <><ChevronIcon /><a href={link(ctx, `/c/${encodeURIComponent(category.code)}`)}>{categoryLabel}</a></>}
            </nav>
            <h1 className="ph1">{place.name}</h1>
            {place.address_text && <p className="paddr"><PinIcon />{place.address_text}</p>}
            {directions && <p className="paddr"><PinIcon />{directions}</p>}
            {hours && (
              <div className="hours">
                <p className="hours-today">
                  {hours.badge && <span className={`open-badge${hours.open ? ' is-open' : ''}`}>{hours.badge}</span>}
                  <span>{hours.until ? <Line line={hours.until} /> : <>{t('hours.today')}: <Line line={hours.today} /></>}</span>
                </p>
                <details>
                  <summary>{t('hours.week')}</summary>
                  <dl>
                    {hours.week.map((d) => (
                      <div key={d.day} className={d.isToday ? 'is-today' : undefined}><dt>{d.day}</dt><dd><Line line={d.line} /></dd></div>
                    ))}
                  </dl>
                </details>
              </div>
            )}
          </div>
          {show ? (
            <div className="score">
              <span className="bignum" aria-hidden="true">{average}</span>
              <span className="score-side">
                <span className="sr">{t('target.ratedSummary', { rating: average, count })}</span>
                <Stars n={roundStars(stats.average!)} />
                <span className="score-count" aria-hidden="true">{t('target.reviews', { count })}</span>
                {verified && <span className="score-verified"><TickIcon />{t('target.verified', { rating: verified })}</span>}
              </span>
            </div>
          ) : (
            <p className="score-few">{t('target.notEnough')} {t('target.reviews', { count })}</p>
          )}
        </section>

        <div className="cols">
          <aside className="aside">
            {show && (
              <section className="panel">
                <h2>{t('target.everyStar')}</h2>
                <ol className="hist">
                  {[5, 4, 3, 2, 1].map((stars) => {
                    const c = stats.distribution?.[stars - 1] ?? 0;
                    // The CSP forbids inline styles: widths are classes in site.css.
                    const width = count > 0 ? Math.floor((Math.floor((c * 100) / count) + 2) / 5) * 5 : 0;
                    return (
                      <li key={stars}>
                        <a href={link(ctx, path, { rating: String(stars) })} aria-current={rating === stars ? 'true' : undefined}>
                          <span className="sr">{t('target.histogramRow', { stars: starText(stars), count: c })}</span>
                          <span className="hist-n" aria-hidden="true">{stars}<span> ★</span></span>
                          <span className="bar" aria-hidden="true"><span className={`w${width}`} /></span>
                          <span className="hist-c" aria-hidden="true">{c}</span>
                        </a>
                      </li>
                    );
                  })}
                </ol>
                <p className="hint">{t('target.chooseRow')}</p>
                <p className="panel-note">{t('target.plainAverage')} <a href={link(ctx, '/trust')}>{t('footer.trust')}</a></p>
              </section>
            )}
            {prices && (
              <section className="panel">
                <h2>{t('price.title')}</h2>
                <p className="price-typical">
                  {t('price.typical', { median: amount(prices.median), min: formatPrice(prices.min), max: formatPrice(prices.max), count: prices.count })}
                </p>
                <ul className="prices">
                  {prices.recent.map((p, i) => (
                    <li key={i}><span>{amount(p.price)}</span><time dateTime={p.date}>{formatDate(ctx.lang, p.date)}</time></li>
                  ))}
                </ul>
              </section>
            )}
            {download() && (
              <>
                <section className="panel panel-cta">
                  <h2>{t('target.beenHere')}</h2>
                  <p>{t('target.beenHereBody')}</p>
                  <DownloadPrompt lang={ctx.lang} />
                </section>
                {place.claimed === false && <p className="claim-line"><a href={`${home}#download`}>{t('target.claim')}</a></p>}
              </>
            )}
          </aside>

          <section className="reviews" aria-labelledby="reviews">
            <div className="rv-top"><h2 id="reviews">{t('target.reviewsTitle')}</h2><span>{t('target.newestFirst')}</span></div>
            {rating > 0 && (
              <p className="filter">{t('target.showingRating', { stars: starText(rating) })} · <a href={link(ctx, path)}>{t('target.filterAll')}</a></p>
            )}
            {items.length > 0
              ? items.map((rv) => <Review key={rv.id} ctx={ctx} review={rv} />)
              : <p className="empty">{t(rating ? 'target.noReviewsAtRating' : 'target.noReviews')}</p>}
            {next && (
              <p className="more">
                <a className="btn-ghost" href={link(ctx, path, { cursor: next, ...(rating && { rating: String(rating) }) })}>
                  {t('target.older')}<ArrowIcon />
                </a>
              </p>
            )}
          </section>
        </div>
      </div>
      <Band ctx={ctx} title={t('target.beenTo', { name: place.name })} body={t('target.beenToBody')} />
    </Shell>
  );
}
