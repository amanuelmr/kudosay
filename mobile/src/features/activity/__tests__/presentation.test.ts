import { activitySection, eventIcon, withSections } from '../presentation';

const NOW = new Date(2026, 11, 22, 15, 0); // Dec 22, 3pm local

test('picks an icon from the event type prefix', () => {
  expect(eventIcon('response.created')).toBe('reply');
  expect(eventIcon('review.received')).toBe('star');
  expect(eventIcon('target.approve')).toBe('store');
  expect(eventIcon('something.new')).toBe('bell');
  expect(eventIcon(undefined)).toBe('bell');
});

test('groups by the local calendar day', () => {
  expect(activitySection(new Date(2026, 11, 22, 0, 5).toISOString(), NOW)).toBe('today');
  expect(activitySection(new Date(2026, 11, 21, 23, 59).toISOString(), NOW)).toBe('yesterday');
  expect(activitySection(new Date(2026, 11, 21, 0, 0).toISOString(), NOW)).toBe('yesterday');
  expect(activitySection(new Date(2026, 11, 20, 23, 59).toISOString(), NOW)).toBe('earlier');
  expect(activitySection(undefined, NOW)).toBe('earlier');
  expect(activitySection('not a date', NOW)).toBe('earlier');
});

test('puts a heading before each day group', () => {
  const items = [
    { id: 'a', created_at: new Date(2026, 11, 22, 9).toISOString() },
    { id: 'b', created_at: new Date(2026, 11, 22, 8).toISOString() },
    { id: 'c', created_at: new Date(2026, 11, 10).toISOString() },
  ];
  expect(withSections(items, NOW).map((row) => (row.kind === 'section' ? row.section : row.item.id))).toEqual([
    'today',
    'a',
    'b',
    'earlier',
    'c',
  ]);
  expect(withSections([], NOW)).toEqual([]);
});
