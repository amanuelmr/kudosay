import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dictionaries, lookup, translate } from '../src/lib/i18n.ts';
import { languages } from '../src/lib/language.ts';
import { paragraphs, type Section } from '../src/lib/legal.ts';

test('plurals, fallback and missing keys', () => {
  assert.equal(translate('en', 'target.reviews', { count: 1 }), '1 review');
  assert.equal(translate('en', 'target.reviews', { count: 12 }), '12 reviews');
  assert.equal(translate('am', 'target.reviews', { count: 12 }), '12 ግምገማዎች');
  assert.equal(translate('am', 'no.such.key'), 'no.such.key');
});

// Lists (the trust, privacy and terms sections) are compared by presence only.
function strings(node: unknown, prefix = '', out = new Map<string, string>()) {
  if (typeof node === 'object' && node !== null && !Array.isArray(node)) {
    for (const [k, v] of Object.entries(node)) strings(v, `${prefix}.${k}`, out);
  } else out.set(prefix, typeof node === 'string' ? node : '');
  return out;
}
const placeholders = (s: string) => [...s.matchAll(/\{\{\w+\}\}/g)].map((m) => m[0]).sort();

test('English and Amharic have the same keys and placeholders', () => {
  const en = strings(dictionaries.en);
  const am = strings(dictionaries.am);
  assert.deepEqual([...am.keys()].sort(), [...en.keys()].sort());
  for (const [key, value] of en) {
    // A singular may spell the number out in one language.
    if (!key.endsWith('_one')) assert.deepEqual(placeholders(am.get(key)!), placeholders(value), key);
  }
});

test('terms paragraph conditions are known ones', () => {
  for (const lang of languages) {
    const sections = lookup(lang, 'terms.sections') as Section[];
    assert.ok(sections.length > 0);
    for (const s of sections) {
      for (const p of s.paragraphs) if (typeof p !== 'string') assert.ok(p.text && (!p.if || p.if === 'contact'), lang);
      assert.ok(paragraphs(s, '').length <= paragraphs(s, 'a@b.example').length);
    }
  }
});
