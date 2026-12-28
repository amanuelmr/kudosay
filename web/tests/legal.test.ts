import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { privacyNoticeVersion, termsVersion } from '../src/lib/legal.ts';

test('privacy and terms versions match the API', () => {
  const go = readFileSync(new URL('../../server/internal/users/models.go', import.meta.url), 'utf8');
  assert.ok(go.includes(`PrivacyNoticeVersion = "${privacyNoticeVersion}"`));
  assert.ok(go.includes(`TermsVersion = "${termsVersion}"`));
});
