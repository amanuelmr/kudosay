import assert from 'node:assert/strict';
import { test } from 'node:test';
import { langSwitchUrl, link } from '../src/lib/head.ts';
import { pickLanguage } from '../src/lib/language.ts';
import { safeNext } from '../src/lib/safe-next.ts';

test('?lang= wins, then Accept-Language, then English', () => {
  assert.deepEqual(pickLanguage('am', 'en-US'), { lang: 'am', explicit: true });
  assert.deepEqual(pickLanguage(null, 'am-ET,am;q=0.9,en;q=0.8'), { lang: 'am', explicit: false });
  assert.deepEqual(pickLanguage(null, 'fr-FR, en;q=0.5'), { lang: 'en', explicit: false });
  assert.deepEqual(pickLanguage('xx', ''), { lang: 'en', explicit: false });
});

test('a chosen language is carried through links', () => {
  assert.equal(link({ lang: 'am', explicit: true }, '/trust'), '/trust?lang=am');
  assert.equal(link({ lang: 'am', explicit: false }, '/trust'), '/trust');
  assert.equal(link({ lang: 'en', explicit: true }, '/t/x', { rating: '4' }), '/t/x?lang=en&rating=4');
  assert.equal(langSwitchUrl({ lang: 'en', explicit: false, path: '/t/x', search: '?rating=4' }), '/t/x?lang=am&rating=4');
});

test('the banner redirect stays on this site', () => {
  for (const next of ['https://evil.example', '//evil.example', '/\\evil.example', '', 'javascript:alert(1)',
    '/\t/evil.example', '/\n/evil.example', '/\r//evil.example', '/\0/evil', '/\x7f/evil', '/t/\\\\evil.example', '/%zz']) {
    assert.equal(safeNext(next), '/trust', JSON.stringify(next));
  }
  for (const next of ['/t/tomoca', '/trust?lang=am', '/t/ቶሞካ', '/t/x?cursor=a%2Fb#reviews']) {
    assert.equal(safeNext(next), next);
  }
});
