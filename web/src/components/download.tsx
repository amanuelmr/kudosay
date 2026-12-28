import { download } from '../lib/download.ts';
import { translate } from '../lib/i18n.ts';
import type { Lang } from '../lib/language.ts';
import { AppleIcon, DownloadIcon } from './icons.tsx';

export function DownloadPrompt({ lang }: { lang: Lang }) {
  const d = download();
  if (!d) return null;
  const t = (key: string, params?: Record<string, string>) => translate(lang, key, params);
  const meta = d.apk
    ? d.size ? t('download.metaSize', { size: d.size }) : t('download.meta')
    : d.size ? t('download.metaFreeSize', { size: d.size }) : t('download.metaFree');
  const iphone = <span className="muted">{t('download.iphone')}</span>;
  return (
    <div className="dl">
      <a className="btn-dl" href={d.url}>
        <DownloadIcon />
        <span><span className="dl-title">{t('download.android')}</span><span className="dl-meta">{meta}</span></span>
      </a>
      {d.inviteUrl ? (
        <a className="iphone" href={d.inviteUrl}><AppleIcon /><span>{iphone} <span className="link">{t('download.invite')}</span></span></a>
      ) : (
        <p className="iphone"><AppleIcon /><span>{iphone} {t('download.byInvite')}</span></p>
      )}
    </div>
  );
}
