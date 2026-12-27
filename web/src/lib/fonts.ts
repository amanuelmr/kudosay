import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { coveredBy } from './cmap.ts';

const files = [
  { name: 'Figtree', weight: 800, file: 'figtree-800.ttf' },
  { name: 'Figtree', weight: 600, file: 'figtree-600.ttf' },
  { name: 'Benaiah', weight: 700, file: 'benaiah-700.ttf' },
  { name: 'Noto Ethiopic', weight: 600, file: 'noto-ethiopic-600.ttf' },
] as const;

const read = (file: string) => readFileSync(join(process.cwd(), 'assets/og', file));

let loaded: ReturnType<typeof load> | undefined;
function load() {
  const fonts = files.map((f) => ({ name: f.name, weight: f.weight, style: 'normal' as const, data: read(f.file) }));
  const covers = fonts.map((f) => coveredBy(f.data));
  return {
    fonts,
    covers: (cp: number) => covers.some((has) => has(cp)),
    wordmark: `data:image/png;base64,${read('wordmark.png').toString('base64')}`,
  };
}

export const previewFonts = () => (loaded ??= load());

/**
 * ok is false if a letter or digit can't be drawn; other characters no font
 * has (emoji, dingbats) are dropped.
 */
export function coverage(text: string, covers: (cp: number) => boolean): { text: string; ok: boolean } {
  let ok = true;
  let out = '';
  for (const c of text) {
    if (/\s/u.test(c) || covers(c.codePointAt(0)!)) out += c;
    else if (/[\p{L}\p{N}]/u.test(c)) ok = false;
  }
  return { text: out.split(/\s+/u).filter(Boolean).join(' '), ok };
}
