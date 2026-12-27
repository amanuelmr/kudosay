import am from '../i18n/am.json' with { type: 'json' };
import en from '../i18n/en.json' with { type: 'json' };
import type { Lang } from './language.ts';

export const dictionaries: Record<Lang, unknown> = { en, am };

/** Walks a dotted key ("target.noReviews") through nested objects. */
export function lookup(lang: Lang, key: string): unknown {
  let node = dictionaries[lang];
  for (const part of key.split('.')) {
    if (typeof node !== 'object' || node === null || !Object.hasOwn(node, part)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

export type Params = Record<string, string | number>;

/** Fills {{name}} placeholders; a "count" param selects key_one or key_other. */
export function translate(lang: Lang, key: string, params: Params = {}): string {
  const plural = 'count' in params ? `${key}_${String(params.count) === '1' ? 'one' : 'other'}` : key;
  for (const l of [lang, 'en'] as const) {
    for (const k of [plural, key]) {
      let s = lookup(l, k);
      if (typeof s !== 'string') continue;
      for (const [name, value] of Object.entries(params)) {
        s = (s as string).replaceAll(`{{${name}}}`, () => String(value));
      }
      return s as string;
    }
  }
  return key;
}
