import type { components } from '@/api/schema';

// Keep in step with the website's copy of this logic (server/internal/pages/hours.go).

export type OpeningHours = components['schemas']['OpeningHours'];
export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Day = (typeof DAYS)[number];

/** Minutes after midnight for "HH:MM"; "24:00" gives 1440. */
function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "18:00" → "6:00 PM". */
export function internationalTime(time: string): string {
  const total = minutes(time);
  const h = Math.floor(total / 60) % 24;
  return `${((h + 11) % 12) + 1}:${pad(total % 60)} ${h >= 12 ? 'PM' : 'AM'}`;
}

// By international hour, six hours each from midnight.
const PERIODS = {
  en: ['night', 'morning', 'afternoon', 'evening'],
  am: ['ሌሊት', 'ጠዋት', 'ከሰዓት', 'ማታ'],
};

/** The Ethiopian clock counts from 6:00, so "07:00" is 1:00 in the morning. */
export function ethiopianTime(time: string, amharic: boolean): string {
  const total = minutes(time);
  const h = Math.floor(total / 60) % 24;
  const clock = `${((h + 5) % 12) + 1}:${pad(total % 60)}`;
  const period = PERIODS[amharic ? 'am' : 'en'][Math.floor(h / 6)];
  return amharic ? `${period} ${clock}` : `${clock} ${period}`;
}

export function isAllDay(ranges: string[][]): boolean {
  return ranges.length === 1 && ranges[0][0] === '00:00' && ranges[0][1] === '24:00';
}

/** One day's ranges in both clocks: Amharic leads with the Ethiopian one. */
export function formatRanges(ranges: string[][], amharic: boolean): { primary: string; secondary: string } {
  const join = (format: (time: string) => string) =>
    ranges.map(([start, end]) => `${format(start)} – ${format(end)}`).join(', ');
  const international = join(internationalTime);
  const ethiopian = join((time) => ethiopianTime(time, amharic));
  return amharic
    ? { primary: ethiopian, secondary: international }
    : { primary: international, secondary: ethiopian };
}

/** The day and minute in Africa/Addis_Ababa: UTC+3 all year. */
export function addisNow(now: Date): { day: number; minute: number } {
  const local = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return {
    day: (local.getUTCDay() + 6) % 7, // Monday first
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** The closing time when yesterday's range is still running past midnight. */
export function lateEnd(hours: OpeningHours, now: Date): string | undefined {
  const { day, minute } = addisNow(now);
  return (hours[DAYS[(day + 6) % 7]] ?? []).find(
    ([start, end]) => minutes(end) < minutes(start) && minute < minutes(end)
  )?.[1];
}

/** Whether the place is open; undefined when the hours don't say. */
export function isOpen(hours: OpeningHours, now: Date): boolean | undefined {
  const { day, minute } = addisNow(now);
  if (lateEnd(hours, now)) return true;
  return hours[DAYS[day]]?.some(([start, end]) => {
    const from = minutes(start);
    const to = minutes(end);
    return minute >= from && (minute < to || to < from);
  });
}

/** What the add-place form holds for a day; a day it lacks is left unknown. */
export type DayDraft = { open: boolean; from: string; to: string };
export type HoursDraft = Partial<Record<Day, DayDraft>>;

/** Reads "8:00", "0800" or "800" as "08:00"; undefined if it isn't a time. */
export function parseTime(input: string, isEnd = false): string | undefined {
  const match = /^(\d{1,2}):?(\d{2})$/.exec(input.trim());
  if (!match) return undefined;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (m > 59 || h > 24 || (h === 24 && (m !== 0 || !isEnd))) return undefined;
  return `${pad(h)}:${pad(m)}`;
}

/** The range an open day's inputs spell, if they spell one. */
export function draftRange({ from, to }: DayDraft): [string, string] | undefined {
  const start = parseTime(from);
  const end = parseTime(to, true);
  return start && end && start !== end ? [start, end] : undefined;
}

/** null when an open day has bad times; undefined hours when no day is set. */
export function draftToHours(draft: HoursDraft): { hours?: OpeningHours } | null {
  const hours: OpeningHours = {};
  for (const day of DAYS) {
    const entry = draft[day];
    if (!entry) continue;
    const range = entry.open ? draftRange(entry) : undefined;
    if (entry.open && !range) return null;
    hours[day] = range ? [range] : [];
  }
  return { hours: Object.keys(hours).length ? hours : undefined };
}
