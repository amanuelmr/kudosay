import assert from 'node:assert/strict';
import { test } from 'node:test';
import { download } from '../src/lib/download.ts';
import { headData, safeJson } from '../src/lib/head.ts';
import { robotsTxt } from '../src/lib/robots.ts';
import { structuredData } from '../src/lib/structured-data.ts';

const meta = { path: '/trust', title: 'T', description: 'D' };

test('canonical, hreflang and the site-wide picture', () => {
  const head = headData({ lang: 'en', explicit: false }, 'https://kudosay.example', meta);
  assert.equal(head.title, 'T · Kudosay');
  assert.equal(head.canonical, 'https://kudosay.example/trust');
  assert.equal(head.altAm, 'https://kudosay.example/trust?lang=am');
  assert.equal(head.altDefault, 'https://kudosay.example/trust');
  assert.equal(head.image, 'https://kudosay.example/static/og.png');
  assert.equal(headData({ lang: 'am', explicit: true }, 'https://kudosay.example', meta).canonical, 'https://kudosay.example/trust?lang=am');
});

const place = { id: '1', category_id: '2', name: 'Tomoca </script>', slug: 'tomoca', address_text: 'Piassa', phone: '+251111234567' };

test('structured data claims only a rating the page shows', () => {
  const stats = { review_count: 12, average: 4.27 };
  const shown = structuredData('https://kudosay.example', place, stats, true);
  assert.equal(shown.url, 'https://kudosay.example/t/tomoca');
  assert.equal(shown.aggregateRating?.ratingValue, '4.3');
  assert.equal(structuredData('', place, stats, false).aggregateRating, undefined);
  assert.equal(structuredData('', { ...place, online_only: true }, stats, false)['@type'], 'Organization');
  assert.ok(!safeJson(shown).includes('<'), 'API text cannot end the script element');
});

test('download prompts only when configured; only .apk files are called APKs', () => {
  assert.equal(download({}), undefined);
  assert.equal(download({ APP_ANDROID_DOWNLOAD_URL: 'https://d.example/Kudosay.APK?v=2' })?.apk, true);
  assert.equal(download({ APP_ANDROID_STORE_URL: 'https://play.example/kudosay' })?.apk, false);
});

test('robots names the sitemap only with a base URL', () => {
  assert.ok(!robotsTxt('').includes('Sitemap:'));
  assert.ok(robotsTxt('https://kudosay.example').includes('Sitemap: https://kudosay.example/sitemap.xml'));
});
