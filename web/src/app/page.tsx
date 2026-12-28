import { DownloadPrompt } from '../components/download.tsx';
import { ArrowIcon, CategoryIcon, CompassIcon, LockIcon, Mark, ReceiptIcon, TagIcon } from '../components/icons.tsx';
import { Places } from '../components/places.tsx';
import { Shell } from '../components/shell.tsx';
import { get, type Category, type Target, type TrendingTarget } from '../lib/api.ts';
import { requestContext } from '../lib/context.ts';
import { download } from '../lib/download.ts';
import { link } from '../lib/head.ts';
import { translate } from '../lib/i18n.ts';
import { categoryName, placeItem } from '../lib/place.ts';

const listSize = 6;

export default async function Home() {
  const ctx = await requestContext();
  const t = (key: string, params?: Record<string, string | number>) => translate(ctx.lang, key, params);
  const [categories, top, trending] = await Promise.all([
    get<Category[]>('/categories'),
    get<Target[] | null>('/targets/top-rated', { limit: listSize }),
    get<TrendingTarget[] | null>('/targets/trending', { limit: listSize }),
  ]);
  const topRated = (top ?? []).map((p) => placeItem(ctx, p));
  const recent = (trending ?? []).map((p) => placeItem(ctx, p, t('home.thisMonth', { count: p.recent_review_count ?? 0 })));
  const screen = (name: string) => `/static/screens/${name}-${ctx.lang}.webp`;
  const trust = link(ctx, '/trust');
  return (
    <Shell ctx={ctx} meta={{ path: '/', title: t('tagline'), description: t('home.description') }}>
      <div className="glow glow-hero" aria-hidden="true" />
      <section className="wrap hero">
        <p className="badge"><Mark />{t('tagline')}</p>
        <h1 className="hero-h1"><span>{t('home.hero1')}</span> <span>{t('home.hero2')}</span></h1>
        <p className="hero-lead">{t('home.lead')}</p>
        <DownloadPrompt lang={ctx.lang} />
        <div className="stage">
          <div className="stage-glow" aria-hidden="true" />
          <div className="phone phone-side phone-left" aria-hidden="true"><img src={screen('home')} width="280" height="630" alt="" loading="lazy" /></div>
          <div className="phone phone-main"><img src={screen('place')} width="280" height="630" alt={t('home.screens')} fetchPriority="high" /></div>
          <div className="phone phone-side phone-right" aria-hidden="true"><img src={screen('activity')} width="280" height="630" alt="" loading="lazy" /></div>
          <div className="stage-fade" aria-hidden="true" />
        </div>
      </section>

      <section className="facts" aria-label={t('siteName')}>
        <ul className="wrap">
          <li><strong>{t('home.factFree')}</strong>{t('home.factFreeRest')}</li>
          <li><strong className="mixed">{t('home.factLang')}</strong></li>
          <li><strong>{t('home.factPaid')}</strong>{t('home.factPaidRest')}</li>
          <li><strong>{t('home.factReceipts')}</strong>{t('home.factReceiptsRest')}</li>
        </ul>
      </section>

      <section className="wrap feat">
        <div className="feat-text">
          <h2>{t('home.ratingTitle')}</h2>
          <p>{t('home.ratingBody')}</p>
          <ul className="points">
            <li><CompassIcon /><span><strong>{t('home.fairTitle')}</strong> {t('home.fairBody')}</span></li>
            <li><TagIcon /><span><strong>{t('home.paidTitle')}</strong> {t('home.paidBody')}</span></li>
          </ul>
        </div>
        <div className="feat-art">
          <div className="phone phone-feat"><img src={screen('place')} width="280" height="630" alt={t('home.ratingScreen')} loading="lazy" /></div>
        </div>
      </section>

      <section className="wrap feat feat-flip">
        <div className="feat-text">
          <h2>{t('home.receiptTitle')}</h2>
          <p>{t('home.receiptBody')}</p>
          <ul className="points">
            <li><ReceiptIcon /><span><strong>{t('home.proofTitle')}</strong> {t('home.proofBody')}</span></li>
            <li><LockIcon /><span><strong>{t('home.privateTitle')}</strong> {t('home.privateBody')}</span></li>
          </ul>
        </div>
        <div className="feat-art">
          <div className="phone phone-feat"><img src={screen('write')} width="280" height="630" alt={t('home.receiptScreen')} loading="lazy" /></div>
        </div>
      </section>

      <section className="wrap statement">
        <h2>{t('home.replyTitle')} <span>{t('home.replyTitle2')}</span></h2>
        <p>{t('home.replyBody')} <a href={trust}>{t('footer.trust')}</a></p>
      </section>

      <section className="wrap bento">
        <div className="bento-card">
          <h2>{t('home.notifyTitle')}</h2>
          <p>{t('home.notifyBody')}</p>
          <div className="bento-art"><div className="phone phone-bento"><img src={screen('activity')} width="280" height="630" alt={t('home.notifyScreen')} loading="lazy" /></div></div>
        </div>
        <div className="bento-card">
          <h2>{t('home.nearTitle')}</h2>
          <p>{t('home.nearBody')}</p>
          <div className="bento-art"><div className="phone phone-bento"><img src={screen('home')} width="280" height="630" alt={t('home.nearScreen')} loading="lazy" /></div></div>
        </div>
      </section>

      {(topRated.length > 0 || recent.length > 0) && (
        <section className="wrap home-places">
          {topRated.length > 0 && <div><h2 id="top-rated">{t('home.topRated')}</h2><Places items={topRated} /></div>}
          {recent.length > 0 && <div><h2 id="trending">{t('home.trending')}</h2><Places items={recent} /></div>}
        </section>
      )}

      <section className="wrap home-cats" aria-labelledby="categories">
        <h2 id="categories">{t('home.categories')}</h2>
        <ul className="catgrid">
          {categories.map((c) => (
            <li key={c.code}>
              <a className="cat" href={link(ctx, `/c/${encodeURIComponent(c.code)}`)}>
                <span className="cat-icon"><CategoryIcon code={c.code} /></span>
                <span className="cat-name">{categoryName(c, ctx.lang)}</span>
                <ArrowIcon />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {download() && (
        <section className="wrap band-wrap" id="download">
          <div className="band band-home">
            <Mark />
            <div className="band-text">
              <h2>{t('home.ctaTitle')}</h2>
              <p>{t('home.ctaBody')}</p>
            </div>
            <DownloadPrompt lang={ctx.lang} />
            <p className="band-note">{t('download.install')}</p>
          </div>
        </section>
      )}
    </Shell>
  );
}
