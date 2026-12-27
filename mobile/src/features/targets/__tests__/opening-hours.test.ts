import {
  addisNow,
  draftToHours,
  ethiopianTime,
  formatRanges,
  internationalTime,
  isOpen,
  lateEnd,
  parseTime,
} from '../opening-hours';

describe('clocks', () => {
  it.each([
    ['00:00', '12:00 AM', '6:00 night', 'ሌሊት 6:00'],
    ['05:05', '5:05 AM', '11:05 night', 'ሌሊት 11:05'],
    ['06:00', '6:00 AM', '12:00 morning', 'ጠዋት 12:00'],
    ['07:00', '7:00 AM', '1:00 morning', 'ጠዋት 1:00'],
    ['12:30', '12:30 PM', '6:30 afternoon', 'ከሰዓት 6:30'],
    ['18:00', '6:00 PM', '12:00 evening', 'ማታ 12:00'],
    ['23:59', '11:59 PM', '5:59 evening', 'ማታ 5:59'],
    ['24:00', '12:00 AM', '6:00 night', 'ሌሊት 6:00'],
  ])('formats %s', (time, international, english, amharic) => {
    expect(internationalTime(time)).toBe(international);
    expect(ethiopianTime(time, false)).toBe(english);
    expect(ethiopianTime(time, true)).toBe(amharic);
  });

  it('leads with the clock of the language', () => {
    expect(formatRanges([['08:00', '18:00']], false)).toEqual({
      primary: '8:00 AM – 6:00 PM',
      secondary: '2:00 morning – 12:00 evening',
    });
    expect(formatRanges([['08:00', '18:00']], true)).toEqual({
      primary: 'ጠዋት 2:00 – ማታ 12:00',
      secondary: '8:00 AM – 6:00 PM',
    });
  });
});

describe('isOpen', () => {
  const hours = {
    mon: [
      ['08:00', '12:00'],
      ['18:00', '02:00'],
    ],
    tue: [],
  };
  // 2026-12-28 is a Monday; times are Addis, built from UTC.
  const at = (day: number, hour: number) => new Date(Date.UTC(2026, 11, day, hour - 3));

  it('works in Addis Ababa time', () => {
    expect(addisNow(new Date(Date.UTC(2026, 11, 27, 22)))).toEqual({ day: 0, minute: 60 });
  });

  it.each([
    [28, 8, true],
    [28, 12, false],
    [28, 23, true],
    [29, 1, true], // Monday's late range
    [29, 2, false],
    [30, 10, undefined], // Wednesday is not listed
  ])('on %i December at %i:00 is %s', (day, hour, open) => {
    expect(isOpen(hours, at(day, hour))).toBe(open);
  });

  it("gives the closing time only while yesterday's range runs", () => {
    expect(lateEnd(hours, at(29, 1))).toBe('02:00');
    expect(lateEnd(hours, at(28, 23))).toBeUndefined();
    expect(lateEnd(hours, at(29, 2))).toBeUndefined();
  });
});

describe('form input', () => {
  it('reads times with or without a colon', () => {
    expect(['8:00', '0830', '800'].map((v) => parseTime(v))).toEqual(['08:00', '08:30', '08:00']);
    expect(['', '8', '25:00', '08:60', '24:00'].map((v) => parseTime(v))).toEqual(Array(5).fill(undefined));
    expect(parseTime('2400', true)).toBe('24:00');
  });

  it('keeps unset days unknown and closed days empty', () => {
    expect(draftToHours({})).toEqual({ hours: undefined });
    expect(
      draftToHours({ mon: { open: true, from: '800', to: '1800' }, sun: { open: false, from: '', to: '' } })
    ).toEqual({ hours: { mon: [['08:00', '18:00']], sun: [] } });
    expect(draftToHours({ mon: { open: true, from: '08:00', to: '08:00' } })).toBeNull();
  });
});
