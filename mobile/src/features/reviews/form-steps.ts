import type { components } from '@/api/schema';
import type { ReviewFormState } from './types';
import { experienceDateError, parsePrice } from './validation';

// Rating → criteria → text & photos → details (context + disclosure).
// Context and disclosure share the last step: disclosure stays on screen
// (it is trust-critical), but neither needs a page of its own.
export const REVIEW_STEP_NAMES = ['rating', 'criteria', 'text', 'details'] as const;
export const REVIEW_STEP_COUNT = REVIEW_STEP_NAMES.length;
export const MIN_BODY_LENGTH = 20;

export function canProceedFromStep(
  step: number,
  form: ReviewFormState,
  criteria: { pending: boolean; missingRequired: number }
): boolean {
  switch (step) {
    case 0:
      return form.overallRating != null;
    case 1:
      return !criteria.pending && criteria.missingRequired === 0;
    case 2:
      return form.body.trim().length >= MIN_BODY_LENGTH;
    case 3: {
      const detailsRequired = form.incentiveType === 'other' || form.materialConnection === 'other';
      return (
        !experienceDateError(form.experienceDate) &&
        !parsePrice(form.pricePaid).error &&
        (!detailsRequired || form.disclosureDetails.trim().length > 0)
      );
    }
    default:
      return false;
  }
}

type Criterion = components['schemas']['Criterion'];
type CriteriaQuery = { data?: Criterion[]; isError: boolean };

/**
 * What the criteria step shows. Cached criteria win over an error: a failed
 * background refetch keeps the old data, and the pickers must stay on screen
 * because required ones still have to be rated to go on.
 */
export function criteriaView(query: CriteriaQuery): 'loading' | 'pickers' | 'none' | 'error' {
  if (query.data) return query.data.length > 0 ? 'pickers' : 'none';
  return query.isError ? 'error' : 'loading';
}

/** The criteria step's input to canProceedFromStep, from the same view the step shows. */
export function criteriaGate(
  query: CriteriaQuery,
  scores: Record<string, number>
): { pending: boolean; missingRequired: number } {
  const view = criteriaView(query);
  const missing =
    view === 'pickers'
      ? (query.data ?? []).filter((criterion) => criterion.required && criterion.code && !scores[criterion.code])
      : [];
  return { pending: view === 'loading', missingRequired: missing.length };
}

/** A local calendar date as YYYY-MM-DD (the format experience_date takes). */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysAgo(days: number, today: Date = new Date()): string {
  return toIsoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - days));
}

export type DateChoice = 'today' | 'yesterday' | 'pick';

/** Which date chip a stored experience_date corresponds to, if any. */
export function dateChoiceFor(value: string, today: Date = new Date()): DateChoice | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed === daysAgo(0, today)) return 'today';
  if (trimmed === daysAgo(1, today)) return 'yesterday';
  return 'pick';
}

/** A calendar month: year, and month as 0–11 like Date. */
export type CalendarMonth = { year: number; month: number };

/**
 * The cells of a month grid whose weeks start on Sunday: null for the blanks
 * before the 1st, then each day of the month.
 */
export function monthCells({ year, month }: CalendarMonth): (number | null)[] {
  const leading = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  return [...Array<null>(leading).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

export function shiftMonth({ year, month }: CalendarMonth, by: number): CalendarMonth {
  const date = new Date(year, month + by, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

/** Months since year 0, for comparing two months. */
function monthIndex({ year, month }: CalendarMonth): number {
  return year * 12 + month;
}

/** True for this month and any later one: the calendar goes no further forward. */
export function isAtOrAfterMonth(shown: CalendarMonth, today: Date = new Date()): boolean {
  return monthIndex(shown) >= monthIndex({ year: today.getFullYear(), month: today.getMonth() });
}

/**
 * The month the calendar opens on: the experience_date's, but never later
 * than this month (an old draft can hold a typed future date), and this
 * month when there isn't a valid date.
 */
export function monthOf(value: string, today: Date = new Date()): CalendarMonth {
  const current = { year: today.getFullYear(), month: today.getMonth() };
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(value.trim());
  if (!match) return current;
  const month = { year: Number(match[1]), month: Number(match[2]) - 1 };
  return monthIndex(month) > monthIndex(current) ? current : month;
}

export type WritingPrompt = 'low' | 'mid' | 'high';

/** Prompts under the text box nudge toward specifics that fit the rating. */
export function writingPromptFor(rating: number | undefined): WritingPrompt | undefined {
  if (rating == null) return undefined;
  if (rating <= 2) return 'low';
  if (rating === 3) return 'mid';
  return 'high';
}
