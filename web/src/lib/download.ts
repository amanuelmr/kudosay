import { config } from './config.ts';

export type Download = { url: string; size: string; inviteUrl: string; apk: boolean };

// A store page (the APP_ANDROID_STORE_URL fallback) isn't labelled an APK.
export function isApk(link: string): boolean {
  return (link.split(/[?#]/)[0] ?? '').toLowerCase().endsWith('.apk');
}

/** Undefined hides every download prompt. */
export function download(env?: Record<string, string | undefined>): Download | undefined {
  const c = config(env);
  if (!c.androidDownloadUrl) return undefined;
  return {
    url: c.androidDownloadUrl,
    size: c.androidDownloadSize,
    inviteUrl: c.iosInviteUrl,
    apk: isApk(c.androidDownloadUrl),
  };
}
