import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avatar, excerpt, formatDate, formatOneDecimal, formatPrice } from '../src/lib/format.ts';

test('prices', () => {
  assert.deepEqual([0, 45, 1500, 1234567, 12.5, 999.999].map(formatPrice), ['0', '45', '1,500', '1,234,567', '12.5', '1,000']);
});

test('averages round as the Go pages did', () => {
  assert.deepEqual([4.27, 4.25, 4.75, 3, 4.33].map(formatOneDecimal), ['4.3', '4.2', '4.8', '3.0', '4.3']);
});

test('dates keep the day as written', () => {
  assert.equal(formatDate('en', '2026-12-05T23:30:00+03:00'), 'Dec 5, 2026');
  assert.equal(formatDate('am', '2026-12-05'), '2026-12-05');
});

test('excerpts count characters', () => {
  assert.equal(excerpt('  ቡና ቤት  ', 3), 'ቡና…');
  assert.equal(excerpt('short', 200), 'short');
});

test('avatar initials', () => {
  for (const [name, initials] of [['Hanna Tesfaye', 'HT'], ['dawit m.', 'DM'], ['Selam', 'S'], ['ሐና ተስፋዬ', 'ሐ'], ['  ', ''], ['@x Abel', 'A']]) {
    const got = avatar(name!);
    assert.equal(got.initials, initials, name);
    assert.ok(got.tone >= 1 && got.tone <= 4);
  }
  assert.equal(avatar('Hanna T.').tone, avatar('Hanna T.').tone);
});
