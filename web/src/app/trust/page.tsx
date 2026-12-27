import { Fragment } from 'react';
import { Mark, TagIcon } from '../../components/icons.tsx';
import { Band, Shell } from '../../components/shell.tsx';
import { Stars } from '../../components/stars.tsx';
import { requestContext } from '../../lib/context.ts';
import { lookup, translate } from '../../lib/i18n.ts';

export default async function Trust() {
  const ctx = await requestContext();
  const t = (key: string) => translate(ctx.lang, key);
  const sections = lookup(ctx.lang, 'trust.sections') as { title: string; paragraphs: string[] }[];
  return (
    <Shell ctx={ctx} meta={{ path: '/trust', title: t('trust.title'), description: t('trust.intro') }}>
      <div className="glow glow-top" aria-hidden="true" />
      <section className="wrap rhero">
        <h1 className="ph1">{t('trust.title')}</h1>
        <p className="lead">{t('trust.intro')}</p>
      </section>
      <div className="wrap read">
        <nav className="toc" aria-labelledby="toc">
          <p id="toc">{t('trust.onThisPage')}</p>
          <ol>{sections.map((s, i) => <li key={s.title}><a href={`#s${i + 1}`}>{s.title}</a></li>)}</ol>
        </nav>
        <article className="prose">
          {sections.map((s, i) => (
            <Fragment key={s.title}>
              <section id={`s${i + 1}`}>
                <h2>{s.title}</h2>
                {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
              </section>
              {i === 0 && <figure className="pq"><Mark /><blockquote>{t('trust.pullQuote')}</blockquote></figure>}
              {i === 3 && (
                <figure className="sample">
                  <div className="sample-card" aria-hidden="true">
                    <div className="sample-top">
                      <span className="sample-who"><span className="sample-av">{t('trust.sample.initials')}</span>{t('trust.sample.name')}</span>
                      <Stars n={3} />
                    </div>
                    <p><span className="sample-label"><TagIcon />{t('trust.sample.label')}</span></p>
                    <p>{t('trust.sample.body')}</p>
                  </div>
                  <figcaption>{t('trust.sample.caption')}</figcaption>
                </figure>
              )}
            </Fragment>
          ))}
        </article>
      </div>
      <Band ctx={ctx} title={`${t('cta.lately')} ${t('cta.sayHow')}`} body={t('cta.body')} />
    </Shell>
  );
}
