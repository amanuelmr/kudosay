import { defineConfig, globalIgnores } from 'eslint/config';
import nextTs from 'eslint-config-next/typescript';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Plain <img> and <a>: the images are already sized for slow connections,
  // and full page loads ship no prefetching.
  { rules: { '@next/next/no-img-element': 'off', '@next/next/no-html-link-for-pages': 'off' } },
  globalIgnores(['.next/**', 'next-env.d.ts', 'src/lib/schema.d.ts']),
]);
