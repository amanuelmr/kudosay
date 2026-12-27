// The files the Go pages still own, until the cutover removes them.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { privacyNoticeVersion, termsVersion } from '../src/lib/legal.ts';

const root = new URL('../../server/internal/', import.meta.url);

test('copies match the Go originals', () => {
  for (const [copy, original] of [['public/static', 'pages/static'], ['assets/og', 'pages/ogassets'], ['src/i18n', 'pages/i18n']]) {
    const from = new URL(`${original}/`, root);
    const to = new URL(`../${copy}/`, import.meta.url);
    for (const name of readdirSync(from, { recursive: true }) as string[]) {
      if (statSync(new URL(name, from)).isDirectory()) continue;
      assert.ok(readFileSync(new URL(name, from)).equals(readFileSync(new URL(name, to))), `${copy}/${name}`);
    }
  }
});

test('privacy and terms versions match the API', () => {
  const go = readFileSync(new URL('users/models.go', root), 'utf8');
  assert.ok(go.includes(`PrivacyNoticeVersion = "${privacyNoticeVersion}"`));
  assert.ok(go.includes(`TermsVersion = "${termsVersion}"`));
});
