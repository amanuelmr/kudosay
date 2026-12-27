import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverage, previewFonts } from '../src/lib/fonts.ts';

test('share images only draw what the fonts have', () => {
  const { covers } = previewFonts();
  assert.deepEqual(coverage('Abol ቡና 2 ☕', covers), { text: 'Abol ቡና 2', ok: true });
  assert.equal(coverage('東京', covers).ok, false, 'letters no font has mean the site-wide picture');
});
