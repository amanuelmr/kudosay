import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ethiopianTime, hoursView, internationalTime, openAt } from '../src/lib/hours.ts';

test('both clocks', () => {
  for (const [minutes, intl, en, am] of [
    [0, '12:00 AM', '6:00 night', 'ሌሊት 6:00'],
    [420, '7:00 AM', '1:00 morning', 'ጠዋት 1:00'],
    [750, '12:30 PM', '6:30 afternoon', 'ቀን 6:30'],
    [1080, '6:00 PM', '12:00 evening', 'ማታ 12:00'],
    [1440, '12:00 AM', '6:00 night', 'ሌሊት 6:00'],
    [1439, '11:59 PM', '5:59 evening', 'ማታ 5:59'],
    [305, '5:05 AM', '11:05 night', 'ሌሊት 11:05'],
  ] as const) {
    assert.deepEqual([internationalTime(minutes), ethiopianTime(minutes, 'en'), ethiopianTime(minutes, 'am')], [intl, en, am]);
  }
});

const hours = { mon: [['08:00', '12:00'], ['18:00', '02:00']], tue: [] };
// 2026-12-28 is a Monday; times are Addis, given as UTC.
const at = (day: number, hour: number) => new Date(Date.UTC(2026, 11, day, hour - 3));

test('open now, in Addis Ababa time', () => {
  for (const [now, open, known, lateEnd] of [
    [at(28, 8), true, true, undefined],
    [at(28, 12), false, true, undefined],
    [at(28, 23), true, true, undefined],
    [at(29, 1), true, true, '02:00'], // Monday's late range
    [at(29, 2), false, true, undefined],
    [at(30, 10), false, false, undefined], // Wednesday is not listed
  ] as const) {
    const got = openAt(hours, now);
    assert.deepEqual([got.open, got.known, got.lateEnd], [open, known, lateEnd], now.toISOString());
  }
  assert.deepEqual(hoursView('en', hours, at(29, 1))?.until, { primary: 'Open until 2:00 AM', secondary: '8:00 night (Ethiopian)' });
  assert.equal(hoursView('en', {}, at(29, 1)), undefined);
});
