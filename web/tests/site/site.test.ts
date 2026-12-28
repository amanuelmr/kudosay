// The built site (run `npm run build` first) against a stub API.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const reviewId = '33333333-3333-4333-8333-333333333333';
const place = { id: 'p1', category_id: 'c1', name: 'Stub Cafe', slug: 'stub-cafe', moderation_status: 'published' };
const review = { id: reviewId, target_id: 'p1', overall_rating: 4, body: 'Good coffee.', reviewer_name: 'Hana Bekele', created_at: '2026-01-02T00:00:00Z' };
const category = { id: 'c1', code: 'restaurant', name: 'Restaurant', active: true };
let hidden = false;
let api: Server;
let web: ChildProcess;
let base = '';

const stub = () => createServer((req, res) => {
  const path = new URL(req.url!, 'http://stub').pathname.replace('/api/v1', '');
  const send = (status: number, body: unknown) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const found: Record<string, unknown> = {
    '/categories': [category],
    '/categories/c1': category,
    ...(!hidden && {
      [`/reviews/${reviewId}`]: review,
      '/targets/p1': place,
      '/targets/stub-cafe': place,
      '/targets/p1/stats': { review_count: 1, confidence: 'none', distribution: [0, 0, 0, 1, 0] },
      '/targets/p1/reviews': [review],
      '/targets/p1/price-summary': null,
    }),
  };
  if (path in found) return send(200, { data: found[path] });
  send(404, { error: { code: 'not_found', ...(path === '/targets/old-cafe' && { details: { merged_into_slug: 'stub-cafe' } }) } });
});

const listen = (server: Server) => new Promise<number>((done) => server.listen(0, '127.0.0.1', () => done((server.address() as AddressInfo).port)));

before(async () => {
  api = stub();
  const apiPort = await listen(api);
  const probe = createServer();
  const port = await listen(probe);
  probe.close();
  base = `http://127.0.0.1:${port}`;
  const next = fileURLToPath(new URL('../../node_modules/next/dist/bin/next', import.meta.url));
  web = spawn(process.execPath, [next, 'start', '-H', '127.0.0.1', '-p', String(port)], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
    env: { ...process.env, API_BASE_URL: `http://127.0.0.1:${apiPort}` },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) return;
    await new Promise((wait) => setTimeout(wait, 200));
  }
  throw new Error('the site did not start: was it built?');
});

after(() => {
  web?.kill();
  api?.close();
});

const get = async (path: string, headers: Record<string, string> = {}) => {
  const res = await fetch(base + path, { headers, redirect: 'manual' });
  return { status: res.status, headers: res.headers, body: await res.text() };
};

const shareImage = '/og/t/stub-cafe.png?lang=en';

test('a review page shows what the review endpoint returns', async () => {
  const res = await get(`/r/${reviewId}`);
  assert.equal(res.status, 200);
  assert.ok(res.body.includes('Hana Bekele'));
});

test('a hidden review, place and share image are gone on the next request', async () => {
  for (const path of [`/r/${reviewId}`, '/t/stub-cafe', shareImage]) assert.equal((await get(path)).status, 200, path);
  hidden = true;
  try {
    for (const path of [`/r/${reviewId}`, '/t/stub-cafe', shareImage]) assert.equal((await get(path)).status, 404, path);
  } finally {
    hidden = false;
  }
});

test('a merged place redirects permanently to the survivor', async () => {
  const res = await get('/t/old-cafe');
  assert.equal(res.status, 301);
  assert.equal(new URL(res.headers.get('location')!, base).pathname, '/t/stub-cafe');
});

test("a merged place's share image redirects to the survivor's", async () => {
  const res = await get('/og/t/old-cafe.png?lang=am');
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), '/og/t/stub-cafe.png?lang=am');
});

test('every response carries the security headers', async () => {
  for (const path of ['/', '/trust', '/nope', '/static/nope.css', '/og/nope', '/og/t/nope.png', '/static/site.css', '/_next/static/nope.js', '/favicon.ico', '/trust/', '/health', '/t/old-cafe']) {
    const { headers } = await get(path);
    const csp = headers.get('content-security-policy') ?? '';
    assert.ok(csp.startsWith("default-src 'none'") && csp.includes("frame-ancestors 'none'"), `${path}: ${csp}`);
    assert.equal(csp.split('default-src').length, 2, `${path} has two policies`);
    assert.equal(headers.get('x-content-type-options'), 'nosniff', path);
    assert.equal(headers.get('x-frame-options'), 'DENY', path);
  }
});

test('internal headers from a client are ignored', async () => {
  const spoof = { 'x-kd-path': '/spoofed', 'x-kd-search': '?lang=am', 'x-nonce': 'spoofed', 'x-kd-rewrite': 'spoofed' };
  for (const path of ['/trust', '/nope', '/static/nope.css', '/og/nope', '/_missing']) {
    const { body } = await get(path, spoof);
    assert.ok(!body.includes('spoofed'), path);
    assert.ok(body.includes('<html lang="en"'), path);
  }
});

// Last: it stops the API.
test('without the API, a "try again" page in the reader\'s language', async () => {
  api.closeAllConnections();
  await new Promise((done) => api.close(done));
  for (const [path, lang, button] of [['/t/stub-cafe', 'en', 'Try again'], ['/?lang=am', 'am', 'እንደገና ይሞክሩ']] as const) {
    const res = await get(path);
    assert.equal(res.status, 503, path);
    assert.equal(res.headers.get('retry-after'), '30');
    assert.match(res.headers.get('content-security-policy')!, /default-src 'none'/);
    assert.ok(res.body.includes(`<html lang="${lang}"`) && res.body.includes(button), path);
  }
  for (const path of [shareImage, '/sitemap.xml']) assert.equal((await get(path)).status, 503, path);
});
