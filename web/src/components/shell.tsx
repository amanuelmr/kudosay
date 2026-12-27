import { config } from '../lib/config.ts';
import { download } from '../lib/download.ts';
import { headData, langSwitchUrl, link, type Ctx, type PageMeta } from '../lib/head.ts';
import { translate } from '../lib/i18n.ts';
import { DownloadPrompt } from './download.tsx';
import { Head } from './head.tsx';
import { GlobeIcon, Mark } from './icons.tsx';

type Props = {
  ctx: Ctx;
  meta: PageMeta;
  /** The app's own deep link to what this page shows. */
  appLink?: string;
  children: React.ReactNode;
};

/** The head tags, header and footer every page shares. */
export function Shell({ ctx, meta, appLink, children }: Props) {
  const t = (key: string, params?: Record<string, string | number>) => translate(ctx.lang, key, params);
  const home = link(ctx, '/');
  const trust = link(ctx, '/trust');
  const switchUrl = langSwitchUrl(ctx);
  const other = ctx.lang === 'am' ? 'en' : 'am';
  return (
    <>
      <Head head={headData(ctx, config().baseUrl, meta)} />
      <a className="skip" href="#main">{t('nav.skip')}</a>
      <div className="page">
        <header className="site wrap">
          <a className="brand" href={home}><img src="/static/wordmark.png" width="108" height="28" alt={t('siteName')} /></a>
          <nav className="navlinks" aria-label={t('nav.main')}>
            <a href={trust}>{t('nav.howItWorks')}</a>
            <a href={`${home}#categories`}>{t('nav.categories')}</a>
            <a href={`${trust}#s5`}>{t('nav.forBusinesses')}</a>
          </nav>
          <div className="actions">
            <a className="lang" href={switchUrl} hrefLang={other}><GlobeIcon />{t('langSwitch')}</a>
            {download() && <a className="btn btn-sm" href={`${home}#download`}>{t('download.button')}</a>}
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="site-footer wrap">
          <div className="foot-top">
            <div>
              <img src="/static/wordmark.png" width="93" height="24" alt={t('siteName')} />
              <p>{t('tagline')}</p>
            </div>
            <nav aria-label={t('siteName')}>
              <a href={trust}>{t('footer.trust')}</a>
              <a href={`${trust}#s5`}>{t('footer.businesses')}</a>
              <a href={`${home}#categories`}>{t('footer.categories')}</a>
              <a href={link(ctx, '/privacy')}>{t('footer.privacy')}</a>
              <a href={link(ctx, '/terms')}>{t('footer.terms')}</a>
              {appLink && <a href={appLink}>{t('footer.openApp')}</a>}
            </nav>
          </div>
          <div className="foot-bottom">
            <span>{t('footer.madeIn', { year: new Date().getFullYear() })}</span>
            <a className="lang" href={switchUrl} hrefLang={other}>{t('langSwitch')}</a>
          </div>
        </footer>
      </div>
    </>
  );
}

/** The closing call to write a review: a title, a line, and the download. */
export function Band({ ctx, title, body }: { ctx: Ctx; title: string; body: string }) {
  if (!download()) return null;
  return (
    <section className="wrap band-wrap">
      <div className="band">
        <Mark />
        <div className="band-text">
          <h2>{title}</h2>
          <p>{body}</p>
        </div>
        <DownloadPrompt lang={ctx.lang} />
      </div>
    </section>
  );
}
