# Kudosay web

The public website (home, category, place and review pages, the Trust Center,
privacy and terms) in Next.js and TypeScript. It is a port of the Go pages in
`server/internal/pages`, which still serve the live site until the cutover.

All data comes from the public HTTP API, fetched on the server. No component
of ours runs in the browser except the error page Next requires to.

## Run

    cp .env.example .env.local   # point API_BASE_URL at a running API
    npm ci
    npm run dev

`npm run lint`, `typecheck`, `test`, `build` and `test:site` (the built site
against a stub API) are what CI runs.
After changing `server/api/openapi.yaml`, run `npm run generate:api`.

## Until the cutover

`public/static`, `assets/og`, `src/i18n` and the privacy and terms versions are
copies of the Go ones. `tests/parity.test.ts` fails when they drift.

## Where it differs from the Go pages

- The sitemap reads all places 50 at a time, and is the one listing cached (an
  hour).
- Next ships its runtime to the browser (about 137 KB gzipped, over the 100 KB
  JS budget in `docs/frontend-handoff.md` §5), and the CSP allows it by nonce
  (`script-src`, `connect-src 'self'`).
- Next draws `notFound()` and thrown errors in the browser only, so the proxy
  asks the API first (`src/lib/preflight.ts`): a missing page is rendered on the
  server with a 404, a merged place is redirected, and when the API doesn't
  answer within a minute (a sleeping instance takes 30-50 s to wake) the reader
  gets a "try again" page with a 503. That is one or two extra API requests per
  page.
- An unknown path shows the styled 404 page, where Go answered in plain text.
- Share images are drawn with `next/og`, so their version hashes differ.
- Pages are not cacheable by browsers and have no ETag. Only categories are
  cached on the server (a minute); everything else is read on every request.
