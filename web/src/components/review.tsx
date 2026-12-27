import type { ListedReview } from '../lib/api.ts';
import { avatar, formatDate } from '../lib/format.ts';
import { link, type Ctx } from '../lib/head.ts';
import { translate } from '../lib/i18n.ts';
import { ReplyIcon, TagIcon, ThumbIcon, TickIcon, UserIcon } from './icons.tsx';
import { Stars } from './stars.tsx';

const verifiedLevels = ['receipt_submitted', 'location_verified', 'partner_verified'];

// Everything from the API here is untrusted text; React escapes it.
export function Review({ ctx, review: rv }: { ctx: Ctx; review: ListedReview }) {
  const t = (key: string, params?: Record<string, string | number>) => translate(ctx.lang, key, params);
  // Without a name (see the review page) only an erased account is labelled.
  const name = rv.reviewer_erased ? t('review.formerMember') : (rv.reviewer_name ?? '');
  const who = rv.reviewer_erased || !name ? undefined : avatar(name);
  // docs/moderation-policy.md §6: any disclosure other than none is labeled.
  const incentive = rv.incentive_type && rv.incentive_type !== 'none'
    ? t('disclosure.incentive', { value: t(`disclosure.incentiveValue.${rv.incentive_type}`) })
    : '';
  const connection = rv.material_connection && rv.material_connection !== 'none'
    ? t('disclosure.connection', { value: t(`disclosure.connectionValue.${rv.material_connection}`) })
    : '';
  const response = rv.business_response;
  const media = rv.media ?? [];
  const dot = <span className="dot" aria-hidden="true">·</span>;
  return (
    <article className="review">
      <header className="rv-head">
        {who ? (
          <span className={`avatar av${who.tone}`} aria-hidden="true">{who.initials}</span>
        ) : (
          <span className="avatar av-erased" aria-hidden="true"><UserIcon /></span>
        )}
        <div className="rv-who">
          <p className="rv-name">{name}</p>
          <p className="rv-meta">
            <a href={link(ctx, `/r/${rv.id}`)}>{formatDate(ctx.lang, rv.created_at)}</a>
            {!!rv.edit_count && <>{dot}<span>{t('review.edited')}</span></>}
            {verifiedLevels.includes(rv.verification_level ?? '') && (
              <>{dot}<span className="verified"><TickIcon />{t('review.verifiedBadge')}</span></>
            )}
          </p>
        </div>
        <span className="rv-stars" role="img" aria-label={t('review.ratedOutOf5', { rating: rv.overall_rating })}>
          <Stars n={rv.overall_rating} />
        </span>
      </header>
      {(incentive || connection) && (
        <div className="disclosure">
          <TagIcon />
          <p>
            {incentive && <strong>{incentive}</strong>}
            {incentive && connection && <br />}
            {connection && <strong>{connection}</strong>}
            {rv.disclosure_details && <><br /><span>{rv.disclosure_details}</span></>}
          </p>
        </div>
      )}
      {rv.title && <h2 className="rv-title">{rv.title}</h2>}
      <p className="rv-body">{rv.body}</p>
      {media.length > 0 && (
        <div className="rv-media">
          {media.map((m) => (
            <img key={m.id} src={m.thumb_url || m.url} width="132" height="132" loading="lazy" alt="" />
          ))}
        </div>
      )}
      {response && (
        <div className="response">
          <p className="resp-head">
            <ReplyIcon /><strong>{t('review.ownerResponse')}</strong><span aria-hidden="true">·</span>
            <span>{formatDate(ctx.lang, response.created_at ?? '')}</span>
          </p>
          <p>{response.body}</p>
        </div>
      )}
      {!!rv.helpful_count && <p className="rv-helpful"><ThumbIcon />{t('review.helpful', { count: rv.helpful_count })}</p>}
    </article>
  );
}
