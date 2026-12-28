import { translate } from './i18n.ts';
import type { Lang } from './language.ts';

// Opening hours are Africa/Addis_Ababa wall-clock time.
export const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type OpeningHours = Partial<Record<(typeof weekdays)[number], string[][]>>;

export type HoursLine = { primary: string; secondary?: string };
export type HoursView = {
  /** Empty when we can't tell whether the place is open. */
  badge: string;
  open: boolean;
  /** Replaces the today line while yesterday's late range still runs. */
  until?: HoursLine;
  today: HoursLine;
  week: { day: string; isToday: boolean; line: HoursLine }[];
};

export const minutesOf = (s: string) => {
  const [h, m] = s.split(':');
  return Number(h) * 60 + Number(m);
};

const pad = (n: number) => String(n).padStart(2, '0');

/** 1080 -> "6:00 PM". */
export function internationalTime(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  return `${((h + 11) % 12) + 1}:${pad(minutes % 60)} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** Counts hours from 6:00: 07:00 is 1:00 in the morning. */
export function ethiopianTime(minutes: number, lang: Lang): string {
  const h = Math.floor(minutes / 60) % 24;
  const words = lang === 'am' ? ['ሌሊት', 'ጠዋት', 'ቀን', 'ማታ'] : ['night', 'morning', 'afternoon', 'evening'];
  const clock = `${((h + 5) % 12) + 1}:${pad(minutes % 60)}`;
  const word = words[Math.floor(h / 6)]!;
  return lang === 'am' ? `${word} ${clock}` : `${clock} ${word}`;
}

// English leads with the international clock and Amharic with the Ethiopian one.
function formatDay(lang: Lang, ranges: string[][] | undefined): HoursLine {
  if (!ranges) return { primary: translate(lang, 'hours.unknown') };
  if (ranges.length === 0) return { primary: translate(lang, 'hours.closed') };
  if (ranges.length === 1 && ranges[0]![0] === '00:00' && ranges[0]![1] === '24:00') {
    return { primary: translate(lang, 'hours.allDay') };
  }
  const join = (clock: (m: number) => string) =>
    ranges.map((r) => `${clock(minutesOf(r[0]!))} – ${clock(minutesOf(r[1]!))}`).join(', ');
  const intl = join(internationalTime);
  const eth = join((m) => ethiopianTime(m, lang));
  return lang === 'am'
    ? { primary: eth, secondary: intl }
    : { primary: intl, secondary: `${eth} ${translate(lang, 'hours.ethiopian')}` };
}

function formatUntil(lang: Lang, end: string): HoursLine {
  const intl = internationalTime(minutesOf(end));
  const eth = ethiopianTime(minutesOf(end), lang);
  return lang === 'am'
    ? { primary: translate(lang, 'hours.until', { time: eth }), secondary: intl }
    : {
        primary: translate(lang, 'hours.until', { time: intl }),
        secondary: `${eth} ${translate(lang, 'hours.ethiopian')}`,
      };
}

// Addis Ababa is UTC+3 all year, so shifting the instant needs no tz data.
function addisClock(now: Date) {
  const d = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return { today: (d.getUTCDay() + 6) % 7, minute: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/**
 * Whether the place is open at now. known is false when the hours don't say;
 * lateEnd is set when it is open only because yesterday's range runs past
 * midnight.
 */
export function openAt(hours: OpeningHours, now: Date): { open: boolean; known: boolean; lateEnd?: string } {
  const { today, minute } = addisClock(now);
  for (const [start, end] of hours[weekdays[(today + 6) % 7]!] ?? []) {
    if (minutesOf(end!) < minutesOf(start!) && minute < minutesOf(end!)) {
      return { open: true, known: true, lateEnd: end! };
    }
  }
  const ranges = hours[weekdays[today]!];
  for (const [start, end] of ranges ?? []) {
    const [a, b] = [minutesOf(start!), minutesOf(end!)];
    if (minute >= a && (minute < b || b < a)) return { open: true, known: true };
  }
  return { open: false, known: ranges !== undefined };
}

/** Undefined for a place without hours. */
export function hoursView(lang: Lang, hours: OpeningHours | undefined, now: Date): HoursView | undefined {
  if (!hours || Object.keys(hours).length === 0) return undefined;
  const { open, known, lateEnd } = openAt(hours, now);
  const { today } = addisClock(now);
  const week = weekdays.map((day, i) => ({
    day: translate(lang, `hours.day.${day}`),
    isToday: i === today,
    line: formatDay(lang, hours[day]),
  }));
  return {
    badge: open ? translate(lang, 'hours.open') : known ? translate(lang, 'hours.closedNow') : '',
    open,
    until: lateEnd ? formatUntil(lang, lateEnd) : undefined,
    today: week[today]!.line,
    week,
  };
}
