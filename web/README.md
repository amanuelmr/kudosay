# Kudosay web

The public website (home, category, place and review pages, the Trust Center,
privacy and terms) in Next.js and TypeScript, served from
`https://kudosay.amanuel.work` (Vercel; see `../docs/deploy.md`). The Go server
is only the API, and redirects the old page addresses here.

All data comes from the public HTTP API, fetched on the server. No component
of ours runs in the browser except the error page Next requires to.

## Run

    cp .env.example .env.local   # point API_BASE_URL at a running API
    npm ci
    npm run dev

`npm run lint`, `typecheck`, `test`, `build` and `test:site` (the built site
against a stub API) are what CI runs.
After changing `server/api/openapi.yaml`, run `npm run generate:api`.

## Kept in step with the server

The privacy and terms versions in `src/lib/legal.ts` must match the API's;
`tests/legal.test.ts` fails when they drift.

## Things to know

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
- Pages are not cacheable by browsers and have no ETag. Only categories are
  cached on the server (a minute); everything else is read on every request.
