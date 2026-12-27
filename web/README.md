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

`npm run lint`, `typecheck`, `test` and `build` are what CI runs.
After changing `server/api/openapi.yaml`, run `npm run generate:api`.

## Until the cutover

`public/static`, `assets/og`, `src/i18n` and the privacy and terms versions are
copies of the Go ones. `tests/parity.test.ts` fails when they drift.

## Where it differs from the Go pages

- A merged place's old URL is a 404: the API doesn't say where it went.
- `GET /reviews/{id}` has no reviewer name, photos or reply, so the review page
  finds the review in its place's listing (at most 500 reviews of one rating).
- The sitemap reads all places 50 at a time (cached for an hour).
- Next ships its runtime to the browser (about 137 KB gzipped, over the 100 KB
  JS budget in `docs/frontend-handoff.md` §5), and the CSP allows it by nonce
  (`script-src`, `connect-src 'self'`).
- Next draws `notFound()` and thrown errors in the browser only, so the proxy
  asks the API first (`src/lib/preflight.ts`): a missing page is rendered on the
  server with a 404, and an unreachable API is a plain 500. That is one or two
  extra API requests per page.
- An unknown path shows the styled 404 page, where Go answered in plain text.
- Share images are drawn with `next/og`, so their version hashes differ.
- Pages are not cacheable by browsers and have no ETag; API responses are
  cached on the server for a minute instead.
