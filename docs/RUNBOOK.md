# Runbook

Short operating notes for one maintainer. Setup is in [deploy.md](deploy.md);
breaches are in [incident-response.md](incident-response.md).

Live: the website is `https://kudosay.amanuel.work` (Vercel project `kudosay`, `web/`);
the API is `https://api.kudosay.amanuel.work` (Render service `adera-api`, database
on Neon).

## Deploy and roll back

- **Deploy:** merge to `main`; Render deploys it. If nothing starts, use
  *Manual Deploy -> Deploy latest commit* and check the auto-deploy setting.
- **Check:** `curl -s https://api.kudosay.amanuel.work/ready`, then read the deploy log.
  A deploy that fails to start leaves the old instance serving.
- **Roll back:** Render -> service -> *Events* -> *Rollback* on the last good
  deploy. A rollback turns auto-deploy off; turn it back on once `main` is
  fixed (or `git revert` on `main` instead).
- **Website:** Vercel deploys `web/` from `main` too. Roll back with *Instant
  Rollback* on the project page.
- A rollback does **not** undo migrations. The older binary runs against the
  newer schema, so each migration must work with the previous release.
- `render.yaml` is synced to the live service. Changing a value there changes
  production.

## Migrations

`MIGRATE_ON_START=true` applies pending migrations before the new instance
listens. On error, or after two minutes, it exits and the old instance stays.
There are no down migrations: fix forward, or restore (below).

By hand, with Neon's **direct** (non-pooled) URL:

```sh
cd server
DATABASE_URL='postgresql://...?sslmode=require' go run ./cmd/api migrate
```

For SQL without copying a password, `psql -h pg.neon.tech` prints a sign-in
link, then lets you pick the project and branch. Check you picked the right
branch before writing anything.

## Rotating secrets

Change the value in Render -> *Environment*; saving redeploys. Generate one with
`openssl rand -base64 48` (at least 32 bytes).

| Variable | Effect on users |
| --- | --- |
| `JWT_SECRET` | Access tokens stop working; the app refreshes them, so people **stay signed in**. Email verification and password-reset codes in flight stop working. |
| `SIGNAL_HASH_KEY` | Nothing visible. New reviews no longer match fraud signals recorded under the old key (kept 90 days). |
| `METRICS_TOKEN` | Nothing. Update whatever scrapes `/metrics`. |

Refresh tokens do not depend on `JWT_SECRET`. To sign **everyone** out (for
example after a leak), also run:

```sql
UPDATE auth_sessions SET revoked_at = now(), revoked_reason = 'secret_rotation'
WHERE revoked_at IS NULL;
```

## Backups and restore (Neon)

- **Before a risky migration or manual SQL:** Neon console -> *Branches* ->
  *Create branch* from `main`, named for the date and change. Delete it later.
- **Point-in-time:** *Restore* on the `main` branch, pick a time just before the
  damage. The history window is short on the free plan; check it in the console
  and act quickly.
- **From a branch:** restore `main` from it, or set `DATABASE_URL` on Render to
  the branch's pooled URL.
- A restore loses writes made after that point, including erasure requests, and
  brings back accounts erased since then.

**Before restoring**, save this list (`<restore point>` is a timestamp such as
`2027-05-01 12:00+00`):

```sql
SELECT user_id, status FROM data_erasure_requests
WHERE status = 'scheduled' OR completed_at >= '<restore point>';
```

**After restoring**, re-insert any missing request for those user IDs:

```sql
BEGIN;
INSERT INTO data_erasure_requests (id, user_id, reason, status, scheduled_for)
SELECT gen_random_uuid(), u.id, 're-applied after restore', 'scheduled', now()
FROM users u
WHERE u.id IN ('<uuid>', '<uuid>')
  AND NOT EXISTS (SELECT 1 FROM data_erasure_requests r
                  WHERE r.user_id = u.id
                    AND r.status IN ('pending', 'in_review', 'approved', 'scheduled'));
UPDATE users SET status = 'deactivated'
WHERE id IN ('<uuid>', '<uuid>') AND status = 'active';
UPDATE auth_sessions SET revoked_at = now(), revoked_reason = 'erasure_requested'
WHERE revoked_at IS NULL AND user_id IN ('<uuid>', '<uuid>');
DELETE FROM device_tokens WHERE user_id IN ('<uuid>', '<uuid>');
COMMIT;
```

Requests that the restore brought back as `scheduled` and overdue, like the
re-inserted ones, run within about 15 minutes of the API reaching the database.

## Admins and moderators

The first admin needs SQL (the person registers in the app first):

```sql
INSERT INTO user_roles (user_id, role)
SELECT id, 'admin' FROM users WHERE email = 'you@example.com'
ON CONFLICT DO NOTHING;
```

After that, an admin can grant `moderator`, `admin` or `business_owner`:
`POST /api/v1/admin/users/{id}/roles` with `{"role":"moderator"}`. Admins can do
everything moderators can. A new role applies at the next token refresh (15
minutes at most) or sign-in. There is no revoke endpoint:

```sql
DELETE FROM user_roles WHERE user_id = '<uuid>' AND role = 'moderator';
UPDATE auth_sessions SET revoked_at = now(), revoked_reason = 'role_removed'
WHERE user_id = '<uuid>' AND revoked_at IS NULL;
```

## Takedowns and suspensions

Use the app: *Account -> Moderation*. Open the report or queued item, then
*Hide* or *Remove*; admins also see *Suspend* on a reported review. The rules
are in [moderation-policy.md](moderation-policy.md). Content nobody has reported
is not in the queue: report it yourself, or use the API.

API fallback (get `data.tokens.access_token` by signing in):

```sh
API=https://api.kudosay.amanuel.work/api/v1
curl -s "$API/auth/login" -H 'Content-Type: application/json' \
  -d '{"identifier":"you@example.com","password":"..."}'
AUTH="Authorization: Bearer $ADMIN_ACCESS_TOKEN"

# review: approve | restore | under_review | hide | reject | remove
curl -s -X POST "$API/moderation/reviews/$ID/decision" -H "$AUTH" \
  -H 'Content-Type: application/json' -d '{"action":"hide","note":"why"}'
# place: approve | restore | hide | remove
curl -s -X POST "$API/moderation/targets/$ID/decision" -H "$AUTH" \
  -H 'Content-Type: application/json' -d '{"action":"hide","note":"why"}'
# account: suspend or reinstate (admin only)
curl -s -X POST "$API/admin/users/$USER_ID/suspend" -H "$AUTH" \
  -H 'Content-Type: application/json' -d '{"note":"why"}'
```

Suspension takes effect at once and revokes the person's sessions.

## Data export and erasure requests

Both are self-service, and that is the preferred route: *Download my data*
(`GET /api/v1/users/me/data-export`) and *Delete account*
(`POST /api/v1/users/me/erasure-requests`). Someone who has forgotten their
password can reset it first (needs SMTP). Erasure locks the account, runs after
a grace period, and is cancelled if they sign in again. Admins can list requests
with `GET /api/v1/admin/privacy/erasure-requests`.

If someone emails and cannot use the app, first confirm they control the
account's email or phone. There is no admin endpoint, so schedule the erasure in
SQL (the running API carries it out within 15 minutes of being due):

```sql
BEGIN;
INSERT INTO data_erasure_requests (id, user_id, reason, status, scheduled_for)
SELECT gen_random_uuid(), id, 'requested by email', 'scheduled', now()
FROM users WHERE email = 'person@example.com';
UPDATE users SET status = 'deactivated'
WHERE email = 'person@example.com' AND status = 'active';
UPDATE auth_sessions SET revoked_at = now(), revoked_reason = 'erasure_requested'
WHERE revoked_at IS NULL
  AND user_id = (SELECT id FROM users WHERE email = 'person@example.com');
DELETE FROM device_tokens
WHERE user_id = (SELECT id FROM users WHERE email = 'person@example.com');
COMMIT;
```

For a phone-only account, use `phone = '+251...'` (E.164) in place of
`email = '...'` in all four statements. The first statement should report
`INSERT 0 1`; on anything else, run `ROLLBACK` instead of `COMMIT`.

There is no admin export. For an export, help them sign in.

## Keepalive

`.github/workflows/keepalive.yml` pings `/health` every 10 minutes, 05:00-21:00
UTC. GitHub disables scheduled workflows after 60 days without repo activity;
the API then sleeps and the first request takes 30-50s. Re-enable it under
*Actions -> keepalive*, or `gh workflow enable keepalive`.

## Yearly upgrade window (May)

Do this in May, leaving room before 31 August, when Google Play raises the
required Android target API (this matters once the app is on Play).

1. In `mobile/`: upgrade the Expo SDK one version at a time
   (`npx expo install expo@^<next> --fix`, then `npx expo-doctor`), following
   each SDK's release notes. Confirm the new `targetSdkVersion` meets that
   year's Play requirement.
2. Test a real build and release it ([mobile/RELEASE.md](../mobile/RELEASE.md)).
3. Update Go, Go modules, the Docker images and GitHub Actions; run `make check` in `server/`.
4. Re-check the Render and Neon free-tier terms.

Security updates arrive as Dependabot PRs all year (`.github/dependabot.yml`).
