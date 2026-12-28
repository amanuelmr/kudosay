import type { Lang } from './language.ts';

export const clampStars = (n: number) => Math.min(Math.max(n, 0), 5);

/** How many of five stars an average fills, to the nearest. */
export const roundStars = (avg: number) => clampStars(Math.round(avg));

export const starText = (n: number) => '★'.repeat(clampStars(n)) + '☆'.repeat(5 - clampStars(n));

/**
 * One decimal, ties to even, as the Go server formats: toFixed would write
 * 4.25 as "4.3" where the API's own surfaces say "4.2". Only multiples of
 * 0.25 are exact ties in binary.
 */
export function formatOneDecimal(v: number): string {
  if (Number.isInteger(v * 4) && !Number.isInteger(v * 2)) {
    const down = Math.floor(v * 10);
    return ((down % 2 === 0 ? down : down + 1) / 10).toFixed(1);
  }
  return v.toFixed(1);
}

/** An amount with thousands separators and at most two decimals: 1500 -> "1,500". */
export function formatPrice(v: number): string {
  const [whole, frac] = String(Math.round(v * 100) / 100).split('.') as [string, string?];
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Gregorian, Western digits for everyone. Takes an ISO date or timestamp and
 * keeps the calendar day as written (in the timestamp's own offset).
 */
export function formatDate(lang: Lang, iso: string): string {
  const day = iso.slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m || lang === 'am') return day;
  return `${months[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

export function excerpt(s: string, max: number): string {
  const r = Array.from(s.trim());
  return r.length <= max ? r.join('') : `${r.slice(0, max).join('').trim()}…`;
}

export const nonEmpty = (...values: (string | undefined)[]) =>
  values.filter((v): v is string => !!v && v.trim() !== '');

/**
 * A reviewer's initials (two letters, or one Ethiopic syllable, which already
 * reads as a whole sound) and one of four tones.
 */
export function avatar(name: string): { initials: string; tone: number } {
  const initials: string[] = [];
  for (const word of name.split(/\s+/u).filter(Boolean)) {
    const r = String.fromCodePoint(word.codePointAt(0)!);
    if (!/\p{L}/u.test(r)) continue;
    initials.push(r.toUpperCase());
    if (/\p{Script=Ethiopic}/u.test(r) || initials.length === 2) break;
  }
  let sum = 0;
  for (const r of name) sum += r.codePointAt(0)!;
  return { initials: initials.join(''), tone: (sum % 4) + 1 };
}
