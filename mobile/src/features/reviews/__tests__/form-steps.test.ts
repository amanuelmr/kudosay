import {
  canProceedFromStep,
  criteriaGate,
  criteriaView,
  dateChoiceFor,
  daysAgo,
  isAtOrAfterMonth,
  monthCells,
  monthOf,
  REVIEW_STEP_COUNT,
  shiftMonth,
  writingPromptFor,
} from '../form-steps';
import { INITIAL_REVIEW_FORM, type ReviewFormState } from '../types';

const today = new Date(2026, 9, 1); // Oct 1, 2026, local
const criteriaOk = { pending: false, missingRequired: 0 };

function form(overrides: Partial<ReviewFormState>): ReviewFormState {
  return { ...INITIAL_REVIEW_FORM, ...overrides };
}

it('has four steps', () => {
  expect(REVIEW_STEP_COUNT).toBe(4);
});

it.each([
  [0, form({}), criteriaOk, false],
  [0, form({ overallRating: 4 }), criteriaOk, true],
  [1, form({}), { pending: true, missingRequired: 0 }, false],
  [1, form({}), { pending: false, missingRequired: 1 }, false],
  [1, form({}), criteriaOk, true],
  [2, form({ body: '   too short   ' }), criteriaOk, false],
  [2, form({ body: 'Long enough to tell people something.' }), criteriaOk, true],
  [3, form({}), criteriaOk, true],
  [3, form({ experienceDate: '2026-13-01' }), criteriaOk, false],
  [3, form({ pricePaid: 'abc' }), criteriaOk, false],
  [3, form({ incentiveType: 'other' }), criteriaOk, false],
  [3, form({ materialConnection: 'other', disclosureDetails: 'I know the owner' }), criteriaOk, true],
  [3, form({ incentiveType: 'discount' }), criteriaOk, true],
  [4, form({ overallRating: 5 }), criteriaOk, false],
] as const)('step %p with %o → %p', (step, value, criteria, expected) => {
  expect(canProceedFromStep(step, value, criteria)).toBe(expected);
});

it('formats relative days as local calendar dates, across month boundaries', () => {
  expect(daysAgo(0, today)).toBe('2026-10-01');
  expect(daysAgo(1, today)).toBe('2026-09-30');
  expect(daysAgo(1, new Date(2026, 0, 1))).toBe('2025-12-31');
});

it.each([
  ['', undefined],
  ['  ', undefined],
  ['2026-10-01', 'today'],
  ['2026-09-30', 'yesterday'],
  ['2026-09-20', 'pick'],
  ['not a date', 'pick'],
])('date %p → chip %p', (value, expected) => {
  expect(dateChoiceFor(value, today)).toBe(expected);
});

it.each([
  [undefined, undefined],
  [1, 'low'],
  [2, 'low'],
  [3, 'mid'],
  [4, 'high'],
  [5, 'high'],
])('rating %p → prompt %p', (rating, expected) => {
  expect(writingPromptFor(rating)).toBe(expected);
});

describe('the date calendar', () => {
  it('pads a month to start on its weekday', () => {
    // October 2026 starts on a Thursday: four blanks, then 31 days.
    const cells = monthCells({ year: 2026, month: 9 });
    expect(cells.slice(0, 5)).toEqual([null, null, null, null, 1]);
    expect(cells).toHaveLength(4 + 31);
  });

  it('knows how long February is', () => {
    expect(monthCells({ year: 2028, month: 1 }).filter(Boolean)).toHaveLength(29);
    expect(monthCells({ year: 2026, month: 1 }).filter(Boolean)).toHaveLength(28);
  });

  it('moves between months across a year end', () => {
    expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
  });

  it('opens on the chosen date’s month, or this month', () => {
    expect(monthOf('2026-03-15', today)).toEqual({ year: 2026, month: 2 });
    expect(monthOf('', today)).toEqual({ year: 2026, month: 9 });
    expect(monthOf('15/03/2026', today)).toEqual({ year: 2026, month: 9 });
  });

  it('never opens on a month after this one', () => {
    // An old draft can hold a typed future date.
    expect(monthOf('2027-03-10', today)).toEqual({ year: 2026, month: 9 });
  });

  it('stops going forward at this month, across a year boundary too', () => {
    expect(isAtOrAfterMonth({ year: 2026, month: 8 }, today)).toBe(false);
    expect(isAtOrAfterMonth({ year: 2026, month: 9 }, today)).toBe(true);
    expect(isAtOrAfterMonth({ year: 2027, month: 0 }, today)).toBe(true);
    expect(isAtOrAfterMonth({ year: 2025, month: 11 }, today)).toBe(false);
  });
});

describe('the criteria step', () => {
  const taste = { code: 'taste', name: 'Taste', required: true };
  const value = { code: 'value', name: 'Value', required: false };

  it('keeps the pickers when a refetch fails but required criteria are cached', () => {
    const query = { data: [taste, value], isError: true };
    expect(criteriaView(query)).toBe('pickers');
    // Not skippable: the cached required criterion still has to be rated...
    expect(canProceedFromStep(1, form({}), criteriaGate(query, {}))).toBe(false);
    // ...and once it is, Next opens.
    const scores = { taste: 4 };
    expect(canProceedFromStep(1, form({ criterionScores: scores }), criteriaGate(query, scores))).toBe(true);
  });

  it('lets the step be skipped when the criteria never loaded', () => {
    const query = { data: undefined, isError: true };
    expect(criteriaView(query)).toBe('error');
    expect(criteriaGate(query, {})).toEqual({ pending: false, missingRequired: 0 });
  });

  it('waits while the criteria first load', () => {
    const query = { data: undefined, isError: false };
    expect(criteriaView(query)).toBe('loading');
    expect(criteriaGate(query, {}).pending).toBe(true);
  });

  it('has nothing to rate for a category without criteria', () => {
    expect(criteriaView({ data: [], isError: false })).toBe('none');
    expect(criteriaGate({ data: [], isError: false }, {})).toEqual({ pending: false, missingRequired: 0 });
  });

  it('only counts required criteria that are still unrated', () => {
    expect(criteriaGate({ data: [taste, value], isError: false }, {}).missingRequired).toBe(1);
    expect(criteriaGate({ data: [taste, value], isError: false }, { taste: 2 }).missingRequired).toBe(0);
  });
});
