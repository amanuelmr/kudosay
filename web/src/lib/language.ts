// An explicit ?lang= wins (and is what the language switch sets), then the
// browser's Accept-Language, then English. Mirrors the Go pickLanguage.
export const languages = ['en', 'am'] as const;
export type Lang = (typeof languages)[number];

export const isLanguage = (s: string): s is Lang => (languages as readonly string[]).includes(s);

export function pickLanguage(query: string | null, accept: string | null): { lang: Lang; explicit: boolean } {
  if (query !== null && isLanguage(query)) return { lang: query, explicit: true };
  for (const part of (accept ?? '').split(',')) {
    const base = part.split(';')[0]!.trim().toLowerCase().split('-')[0]!;
    if (isLanguage(base)) return { lang: base, explicit: false };
  }
  return { lang: 'en', explicit: false };
}
