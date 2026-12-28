// Versions of the privacy notice and terms (server/internal/users/models.go).
// The API doesn't publish them; tests/parity.test.ts fails if they drift.
export const privacyNoticeVersion = '2026-12-27';
export const termsVersion = '2026-12-25';

export type Section = { title: string; paragraphs: (string | { text: string; if?: string })[] };

/** Paragraphs marked "if": "contact" only make sense with an address to write to. */
export function paragraphs(section: Section, contact: string): string[] {
  return section.paragraphs.flatMap((p) => {
    if (typeof p === 'string') return [p];
    return p.if === 'contact' && !contact ? [] : [p.text];
  });
}
