import { notFound } from 'next/navigation';
import { BackIcon, CategoryIcon } from '../../../components/icons.tsx';
import { Cards, Places } from '../../../components/places.tsx';
import { Band, Shell } from '../../../components/shell.tsx';
import { get, orNotFound, pageFrom, segment, type Category, type Target } from '../../../lib/api.ts';
import { decodeParam, first, requestContext, type SearchParams } from '../../../lib/context.ts';
import { link } from '../../../lib/head.ts';
import { translate } from '../../../lib/i18n.ts';
import { categoryName, placeItem } from '../../../lib/place.ts';

const topSize = 3;
const pageSize = 20;

export default async function CategoryPage(props: { params: Promise<{ code: string }>; searchParams: SearchParams }) {
  const code = decodeParam((await props.params).code);
  const ctx = await requestContext();
  const t = (key: string, params?: Record<string, string>) => translate(ctx.lang, key, params);
  const category = await orNotFound((async () => get<Category>(`/categories/${segment(code)}`))());
  // Only the code form is a page; a UUID would be a second URL for it.
  if (!category.active || category.code !== code) notFound();

  const path = `/c/${encodeURIComponent(category.code)}`;
  const name = categoryName(category, ctx.lang);
  const intro = category.description_translations?.[ctx.lang] || category.description || '';
  const filter = { category: category.id };
  const [all, places] = await Promise.all([
    get<Category[]>('/categories'),
    pageFrom<Target[] | null>('/targets', { ...filter, limit: pageSize }, first((await props.searchParams).cursor)),
  ]);
  // The ranking leads the first page only; later pages continue the full list.
  const top = places.first ? await get<Target[] | null>('/targets/top-rated', { ...filter, limit: topSize }) : [];
  const others = all.filter((o) => o.id !== category.id);
  const topRated = (top ?? []).map((p) => placeItem(ctx, p));
  const items = (places.data ?? []).map((p) => placeItem(ctx, p));
  const next = places.meta?.next_cursor;

  return (
    <Shell ctx={ctx} meta={{ path, title: name, description: intro.trim() ? intro : t('category.description', { name }) }}>
      <div className="glow glow-corner" aria-hidden="true" />
      <section className="wrap chero">
        <a className="back" href={`${link(ctx, '/')}#categories`}><BackIcon />{t('category.backHome')}</a>
        <div className="chead">
          <div>
            <h1 className="ph1">{name}</h1>
            {intro && <p className="lead">{intro}</p>}
          </div>
          <span className="cat-tile" aria-hidden="true"><CategoryIcon code={category.code} /></span>
        </div>
        {others.length > 0 && (
          <nav className="chips" aria-label={t('nav.categories')}>
            {others.map((o) => <a key={o.code} href={link(ctx, `/c/${encodeURIComponent(o.code)}`)}>{categoryName(o, ctx.lang)}</a>)}
          </nav>
        )}
      </section>

      {topRated.length > 0 && (
        <section className="wrap block" aria-labelledby="top-rated">
          <div className="block-head">
            <h2 id="top-rated">{t('category.topRated')}</h2>
            <p>{t('category.rankedNote')} <a href={`${link(ctx, '/trust')}#s1`}>{t('category.howRanking')}</a></p>
          </div>
          <Cards items={topRated} />
        </section>
      )}

      <section className="wrap block" aria-labelledby="all-places">
        <h2 id="all-places">{t('category.all')}</h2>
        {items.length > 0 ? <Places items={items} /> : <p className="empty">{t('category.empty')}</p>}
        {next && <p className="more more-center"><a className="btn-ghost" href={link(ctx, path, { cursor: next })}>{t('category.more')}</a></p>}
      </section>
      <Band ctx={ctx} title={`${t('category.beenToOne')} ${t('cta.sayHow')}`} body={t('cta.body')} />
    </Shell>
  );
}
