# Deploying Kudosay

**Live:**

- Website: https://kudosay.amanuel.work
- API: https://api.kudosay.amanuel.work, and https://adera.amanuel.work for
  installed apps and old links. Render's own address is
  `adera-api-9cfb.onrender.com`.

Runs on free tiers with no credit card at any step. Day-to-day operations
(rollback, secrets, backups, takedowns, data requests) are in
[`docs/RUNBOOK.md`](RUNBOOK.md).

| Piece | Service | Notes |
| --- | --- | --- |
| Website | Vercel (project `kudosay`, Frankfurt) | Builds `web/` |
| Go API | Render (free web service, Frankfurt) | Builds `server/Dockerfile` |
| Postgres | Neon (free tier, Frankfurt) | Auto-suspends, resumes in <1s |
| Object storage | none | `STORAGE_ENABLED=false`; only evidence uploads need it |

Total cost: nothing. The one compromise is Render's idle spin-down (see
[Keeping it warm](#6-keep-it-warm)).

Two things about the current setup, before you change anything:

- Render deploys `main` automatically, so merging is deploying the API. If a
  merge doesn't start a deploy, use *Manual Deploy* in the dashboard.
- Render's free custom domains are capped at **2 per workspace**, and
  `api.kudosay.amanuel.work` and `adera.amanuel.work` use both.

---

## 1. Create the database

Sign up at [neon.tech](https://neon.tech) (GitHub login, no card) and create a
project. Copy the **pooled** connection string; it looks like:

```
postgresql://USER:PASSWORD@ep-xxx-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require
```

Keep the `sslmode=require`: in production the API refuses to start without
it (or `verify-ca` / `verify-full`), since an unset mode quietly falls back to
plaintext.

Use the pooled URL, not the direct one — Render's free instance opens and drops
connections as it sleeps and wakes, and the pooler absorbs that.

## 2. Apply migrations

Migrations are embedded in the binary, so nothing extra is needed locally.
Render's free plan has no pre-deploy hook, so with `MIGRATE_ON_START=true` (set
in `render.yaml`) the API applies pending migrations itself before it starts
listening. If they fail, or take over two minutes, it exits and Render keeps the
old instance live. The old instance serves while they run, so migrations must
stay compatible with the previous release.

If the service isn't synced with the blueprint, add `MIGRATE_ON_START=true` in
the dashboard.

Running them by hand is optional:

```sh
cd server
DATABASE_URL='<neon direct url>' go run ./cmd/api migrate
```

Prefer the **direct** (non-pooled) URL here: Neon's pooler is transaction-mode
PgBouncer, which session-level features do not reliably survive. The migrator's
own lock is held by a transaction, so startup migration works on the pooled URL.

**Do not run `seed` against this database.** It refuses to run when
`APP_ENV=production` by design, and its admin password falls back to the
documented development value — running it would put a known-password admin
account on a public instance. The live API is not empty regardless: categories
and cities load through `0010_reference_data`, which is a migration, not seed
data.

With `MIGRATE_ON_START` off, re-run `migrate` after any future migration is added.

## 3. Deploy the API

1. Push this branch to GitHub.
2. In Render, **New → Blueprint**, pick the `kudosay` repo. It reads `render.yaml`.
3. Approve the plan. The build runs the multi-stage `server/Dockerfile`; the runtime
   image is distroless, so expect a small image and a fast boot.

## 4. Set the secrets

In the service's **Environment** tab:

- `DATABASE_URL` — the Neon pooled string from step 1.
- `JWT_SECRET` — Render generates one. Config **rejects anything under 32
  bytes in production**, so check its length. If it's short, replace it:

  ```sh
  openssl rand -base64 48
  ```

- `SIGNAL_HASH_KEY` — also generated, also at least 32 bytes (same check, same
  fix). It keys the hashes of review fraud signals; set it once and leave it,
  since a new key stops new reviews matching older signals. Clearing it turns
  signal recording off.
- `METRICS_TOKEN` — generated too, at least 32 bytes. A Prometheus scrape
  sends it as a bearer token; without it, `/metrics` isn't served.

Changing any of these triggers a redeploy.

### Optional: email, push, and the version gate

These are declared in `render.yaml` but left empty; each feature stays off
until its variables are set.

- **Email** (verification codes, password reset): `SMTP_HOST`,
  `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_ADDRESS`. Until these are set,
  verification returns `503 verification_unavailable` and users who forget
  their password cannot reset it.
- **Push**: in Firebase, create a service-account key for the project the
  Android app is registered in. Upload it under **Environment → Secret
  Files** (e.g. as `fcm-service-account.json`), then set
  `FCM_CREDENTIALS_FILE=/etc/secrets/fcm-service-account.json`. Set the
  variable only after the file exists — the API won't start if it points at
  a missing file.
- **Version gate**: `APP_ANDROID_MIN_VERSION`, `APP_ANDROID_LATEST_VERSION`,
  `APP_ANDROID_STORE_URL`. Versions are plain semver (`1.2.0`, not `v1.2.0`).
- **App Links**: `ANDROID_CERT_SHA256`, the signing certificate fingerprint
  from EAS (`mobile/RELEASE.md`). Until it's set,
  `/.well-known/assetlinks.json` is a 404 and shared links open in the
  browser rather than the app. Set it here and on Vercel: each serves the file
  for its own domains.

### What the API still does for the website

The pages live in `web/`. Old page addresses on this service (`/`, `/c/`,
`/t/`, `/r/`, `/og/t/`, `/trust`, `/privacy`, `/terms`, `/sitemap.xml`,
`/static/`, `/favicon.ico`) redirect with a 301 to the same path on `BASE_URL`,
which must be `https://kudosay.amanuel.work`. With `BASE_URL` empty, or
pointing at the host that was asked, they are a 404 instead.

## 5. Deploy the website

The site is the Vercel project `kudosay`, with root directory `web`. Vercel
deploys `main` automatically and gives every pull request a preview.
`web/vercel.json` pins its functions to `fra1`, next to the API. Set these
under **Settings → Environment Variables** and redeploy after a change
(`web/.env.example` describes each):

| Variable | Production value |
| --- | --- |
| `API_BASE_URL` | `https://api.kudosay.amanuel.work` |
| `BASE_URL` | `https://kudosay.amanuel.work` |
| `APP_ENV` | `production` |
| `STORAGE_PUBLIC_BASE_URL` | the API's value; unset while storage is off |
| `APP_ANDROID_DOWNLOAD_URL`, `APP_ANDROID_DOWNLOAD_SIZE` | the APK and its size (`mobile/RELEASE.md`, "The website download") |
| `APP_ANDROID_STORE_URL` | optional; the download link's fallback |
| `APP_IOS_INVITE_URL` | optional; without it iPhone is by invite, with no link |
| `ANDROID_PACKAGE`, `ANDROID_CERT_SHA256` | as on Render, for App Links |
| `PRIVACY_CONTACT_EMAIL` | optional; shown on `/privacy` and `/terms` |

With no Android URL the pages show no download prompts. Without a privacy
contact, `/privacy` points people to the app's own Download my data and Delete
account. If a breach happens, follow `docs/incident-response.md`.

## Domains and DNS

At Porkbun (DNS Management for `amanuel.work`):

| Type | Host | Answer | Domain added in |
| --- | --- | --- | --- |
| CNAME | `kudosay` | the target Vercel shows | Vercel project `kudosay` |
| CNAME | `api.kudosay` | `adera-api-9cfb.onrender.com` | Render, **Settings → Custom Domains** |
| CNAME | `adera` | `adera-api-9cfb.onrender.com` | Render, **Settings → Custom Domains** |

Leave "Do not delete existing records" checked when submitting. Certificates
issue automatically once DNS resolves. Keep `adera`: installed apps and links
already shared use it.

## 6. Keep it warm

Free instances sleep after 15 minutes idle and take 30–50s to wake — bad for a
link someone clicks once.

This is handled by `.github/workflows/keepalive.yml`, which pings `/health`
every 10 minutes. No third-party uptime service and no extra account: public
repos get unlimited Actions minutes.

It deliberately runs **05:00–21:00 UTC only**, not around the clock. The free
allowance is 750 instance-hours per month **across the whole workspace**, and
staying awake 24/7 burns ~730 of them — 97% of everything, spent on one
service. The 16-hour window costs ~490 hours, still covers business hours in
Europe, Africa and the US, and leaves room for another free service later.

To go always-warm, change the cron to `*/10 * * * *` — but check the
free-hours gauge under Billing → Included Usage first.

One gotcha: GitHub disables scheduled workflows after **60 days without repo
activity**. If the API starts sleeping again, re-enable it under the Actions
tab.

## 7. Set the client address source

Requests reach the API through Render's proxy, so without this every caller
shares one rate-limit bucket: a handful of failed logins anywhere locks
everyone out, and every review gets the same fraud-signal network hash.

Sign in as an admin, then compare what the server sees with your own public
address (e.g. from `curl -s https://ifconfig.me`):

```sh
curl -s -H "Authorization: Bearer $ADMIN_ACCESS_TOKEN" \
  https://api.kudosay.amanuel.work/api/v1/admin/request-info
```

Pick the source that yields your address and that a caller can't forge:

- `header:CF-Connecting-IP` if that header is present and correct — the edge
  proxy overwrites it, so a value sent by the caller doesn't survive.
- otherwise `xff:N`, where N counts from the right of `x_forwarded_for` to
  your address (1 = the last entry). Entries further left are whatever the
  caller sent.

Set `CLIENT_IP_SOURCE` to it, redeploy, and call the endpoint again:
`client_ip` should now be your address. Re-check after any hosting or proxy
change.

## Verifying

```sh
curl -s https://api.kudosay.amanuel.work/health     # liveness
curl -s https://api.kudosay.amanuel.work/ready      # checks the DB connection
curl -s -H "Authorization: Bearer $METRICS_TOKEN" \
  https://api.kudosay.amanuel.work/metrics           # Prometheus metrics
```

`/metrics` answers 404 in production unless `METRICS_TOKEN` is set (Render
generates one), and then only to a scrape that sends it as a bearer token.

`/ready` is the one that matters: it returns unhealthy when `DATABASE_URL` is
wrong or Neon is unreachable, which is how a bad deploy shows up.

## If it won't start

Production refuses settings that are fine locally but unsafe with real users,
and says which in the deploy log:

- `DATABASE_URL` without `sslmode=require` (or `verify-ca`, `verify-full`);
- `BASE_URL` that isn't `https://`;
- `RATE_LIMIT_ENABLED=false`;
- with storage on, `STORAGE_USE_SSL=false` or an `http://` `STORAGE_PUBLIC_BASE_URL`;
- any value that doesn't parse, e.g. `ACCESS_TOKEN_TTL=15 minutes` (use
  `15m`) or `RATE_LIMIT_ENABLED=yes` (use `true`). Elsewhere too: a typo
  fails at startup rather than silently using the default.

`CORS_ALLOWED_ORIGINS` defaults to none in production. Neither the app nor the
website needs it (the site calls the API from its server); list an origin only for a browser client on another domain.

## Notes

- **Argon2 memory.** Password hashing needs ≥19 MiB per hash (OWASP minimum,
  enforced in config). Fine on a 512 MB instance for demo traffic, but many
  concurrent logins would pressure it.
- **Storage.** To enable uploads later, set `STORAGE_ENABLED=true` and supply
  `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY` plus bucket settings — config
  refuses to start otherwise. Any S3-compatible host works; Supabase Storage is
  already on your account.
- **Free tiers move.** Both Render's and Neon's terms have changed before.
  Re-check before relying on this for anything that matters.
