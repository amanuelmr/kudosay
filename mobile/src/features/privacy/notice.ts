import * as Linking from 'expo-linking';

import { WEB_BASE_URL } from '@/features/share/share';

// The privacy notice and the terms live on the web (server/internal/pages, /privacy
// and /terms) so the same text is what the app links to, what search engines
// index, and what the server dates.
function webPageUrl(path: string, language: string): string {
  return `${WEB_BASE_URL}${path}?lang=${language === 'am' ? 'am' : 'en'}`;
}

export function privacyNoticeUrl(language: string): string {
  return webPageUrl('/privacy', language);
}

export function openPrivacyNotice(language: string): Promise<true> {
  return Linking.openURL(privacyNoticeUrl(language));
}

export function termsUrl(language: string): string {
  return webPageUrl('/terms', language);
}

export function openTerms(language: string): Promise<true> {
  return Linking.openURL(termsUrl(language));
}
