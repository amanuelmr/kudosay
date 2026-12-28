import { config } from '../lib/config.ts';
import { formatDate } from '../lib/format.ts';
import { lookup, translate } from '../lib/i18n.ts';
import { paragraphs, privacyNoticeVersion, termsVersion, type Section } from '../lib/legal.ts';
import { requestContext } from '../lib/context.ts';
import { Shell } from './shell.tsx';

/** The privacy notice and the terms: dated sections of prose with a contact line. */
export async function LegalPage({ doc }: { doc: 'privacy' | 'terms' }) {
  const ctx = await requestContext();
  const contact = config().privacyContact;
  const t = (key: string, params?: Record<string, string>) => translate(ctx.lang, `${doc}.${key}`, params);
  const sections = lookup(ctx.lang, `${doc}.sections`) as Section[];
  const updated = doc === 'privacy' ? privacyNoticeVersion : termsVersion;
  const anchor = doc === 'privacy' ? 'p' : 't';
  return (
    <Shell ctx={ctx} meta={{ path: `/${doc}`, title: t('title'), description: t('intro') }}>
      <div className="glow glow-top" aria-hidden="true" />
      <section className="wrap rhero">
        <h1 className="ph1">{t('title')}</h1>
        <p className="lead">{t('intro')}</p>
        <p className="updated">{t('updated', { date: formatDate(ctx.lang, updated) })}</p>
      </section>
      <div className="wrap read">
        <nav className="toc" aria-labelledby="toc">
          <p id="toc">{translate(ctx.lang, 'trust.onThisPage')}</p>
          <ol>{sections.map((s, i) => <li key={s.title}><a href={`#${anchor}${i + 1}`}>{s.title}</a></li>)}</ol>
        </nav>
        <article className="prose">
          {sections.map((s, i) => (
            <section key={s.title} id={`${anchor}${i + 1}`}>
              <h2>{s.title}</h2>
              {paragraphs(s, contact).map((p) => <p key={p}>{p}</p>)}
            </section>
          ))}
          <section className="contact">
            <p>{contact ? t('contact', { email: contact }) : t('contactInApp')}</p>
          </section>
        </article>
      </div>
    </Shell>
  );
}
