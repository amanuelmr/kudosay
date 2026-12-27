// Same variable names as the Go server (internal/platform/config). Read at
// request time, so one built image serves any environment.
export function config(env: Record<string, string | undefined> = process.env) {
  return {
    apiBaseUrl: (env.API_BASE_URL || 'http://localhost:8080').replace(/\/+$/, ''),
    baseUrl: (env.BASE_URL || '').replace(/\/+$/, ''),
    storagePublicBaseUrl: env.STORAGE_PUBLIC_BASE_URL || '',
    androidDownloadUrl: env.APP_ANDROID_DOWNLOAD_URL || env.APP_ANDROID_STORE_URL || '',
    androidDownloadSize: env.APP_ANDROID_DOWNLOAD_SIZE || '',
    iosInviteUrl: env.APP_IOS_INVITE_URL || '',
    androidPackage: env.ANDROID_PACKAGE || 'work.amanuel.kudosay',
    androidCertSha256s: (env.ANDROID_CERT_SHA256 || '').split(',').map((s) => s.trim()).filter(Boolean),
    privacyContact: env.PRIVACY_CONTACT_EMAIL || '',
    production: env.APP_ENV === 'production',
  };
}

export const absoluteUrl = (path: string) => config().baseUrl + path;
