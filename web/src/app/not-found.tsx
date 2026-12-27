import { Shell } from '../components/shell.tsx';
import { requestContext } from '../lib/context.ts';
import { link } from '../lib/head.ts';
import { translate } from '../lib/i18n.ts';

export default async function NotFound() {
  const ctx = await requestContext();
  const t = (key: string) => translate(ctx.lang, `notFound.${key}`);
  return (
    <Shell ctx={ctx} meta={{ path: ctx.path, title: t('title'), description: '' }}>
      <div className="glow glow-top" aria-hidden="true" />
      <section className="wrap rhero nf">
        <h1 className="ph1">{t('title')}</h1>
        <p className="lead">{t('body')}</p>
        <p className="nf-links">
          <a className="btn" href={link(ctx, '/')}>{t('toHome')}</a>
          <a className="btn-ghost" href={link(ctx, '/trust')}>{t('home')}</a>
        </p>
      </section>
    </Shell>
  );
}
