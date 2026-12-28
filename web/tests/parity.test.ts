// The files the Go pages still own, until the cutover removes them.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { privacyNoticeVersion, termsVersion } from '../src/lib/legal.ts';

const root = new URL('../../server/internal/', import.meta.url);

test('copies match the Go originals', () => {
  for (const [copy, original] of [['public/static', 'pages/static'], ['assets/og', 'pages/ogassets']]) {
    const from = new URL(`${original}/`, root);
    const to = new URL(`../${copy}/`, import.meta.url);
    for (const name of readdirSync(from, { recursive: true }) as string[]) {
      if (statSync(new URL(name, from)).isDirectory()) continue;
      assert.ok(readFileSync(new URL(name, from)).equals(readFileSync(new URL(name, to))), `${copy}/${name}`);
    }
  }
});

// The web has strings of its own (the "try again" page), so it may hold more
// than the Go dictionaries, but never anything different.
test('every Go string is the same here', () => {
  const json = (url: URL) => JSON.parse(readFileSync(url, 'utf8')) as unknown;
  const contains = (copy: unknown, original: unknown, key: string) => {
    if (typeof original !== 'object' || original === null) return assert.deepEqual(copy, original, key);
    for (const [k, v] of Object.entries(original)) contains((copy as Record<string, unknown> | undefined)?.[k], v, `${key}.${k}`);
  };
  for (const lang of ['en', 'am']) {
    contains(json(new URL(`../src/i18n/${lang}.json`, import.meta.url)), json(new URL(`pages/i18n/${lang}.json`, root)), lang);
  }
});

test('privacy and terms versions match the API', () => {
  const go = readFileSync(new URL('users/models.go', root), 'utf8');
  assert.ok(go.includes(`PrivacyNoticeVersion = "${privacyNoticeVersion}"`));
  assert.ok(go.includes(`TermsVersion = "${termsVersion}"`));
});
