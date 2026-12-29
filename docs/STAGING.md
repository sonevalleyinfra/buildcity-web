# Staging: testing a change end to end

Design and reasons: [ADR 0002](adr/0002-staging-environment.md). This page is the how-to, and it is right where the two differ.

## Environments

| | Production | Staging | Local E2E |
|---|---|---|---|
| Web | `www.buildcity.in` | `staging.buildcity.in` (branch `main`) | `vite preview` on loopback |
| API | `api.buildcity.cloud` | `api-staging.buildcity.cloud` | `APP_ENV=test` API on loopback |
| `APP_ENV` | `production` | `staging` | `test` |
| DB marker (`buildcity.env`) | `production` (`buildcity-db`) | `staging` (`buildcity-db-staging`) | `test` |
| Branch | `production` | `main` | PR branch |
| SMS / push | real | never sent, recorded in the outbox | never sent |

Every non-prod host (PR previews, staging) proxies `/api/v1` to `api-staging.buildcity.cloud`, never prod (`vercel.json`). The API refuses to boot if `APP_ENV` and the DB marker disagree.

## Flow

1. Open a PR. `ci` (lint, build, server tests) and `e2e-local` (full stack on a throwaway Postgres) must pass.
2. Merge to `main`. This deploys **staging only**; prod is untouched.
3. Look at the change on `staging.buildcity.in`. One to three minutes after the merge, `https://api-staging.buildcity.cloud/api/v1/env` shows its commit.
4. Production moves only when the owner releases it (below).

## Release to production

A release is a pull request from `main` into `production`, opened when the owner asks for it and merged by the owner. Bots never merge into `production`, push to it, or deploy.

1. Staging runs the commit that is to go out: `https://api-staging.buildcity.cloud/api/v1/env` shows the newest commit of `main`, and the shop, an order and the partner screens were tried there.
2. Open the pull request. Say in it what is new, what the server changes in the database when it starts (it adds missing columns itself), and which settings it needs:
   ```bash
   gh pr create --base production --head main --title "Release: <what is new>"
   ```
3. When `ci` is green, the owner presses **Merge pull request**, the button that makes a merge commit. Not "Squash and merge": the next release would then list all of this again and may not merge.
4. Vercel and Coolify build it, which takes a few minutes. It is live when this shows the merge commit with `"env":"production","db":"production"`:
   ```bash
   curl -fsS https://www.buildcity.in/api/v1/env
   ```
   If the commit is still the old one after ten minutes, look at the last deployment of `buildcity-api` in Coolify and of the website in Vercel.
5. Look at the live site: the landing page, one product, today's rates, log in with your own number, put something into the cart and open the checkout. Partners and the admin sign in once.

The Android apps follow by themselves: the partner app shows the website, and the customer app downloads the new screens and uses them the next time it is opened. Only a change to the phone's own parts, such as a new plugin, needs a Play Store release ([android-release.md](android-release.md)).

## Test a PR preview

1. Confirm isolation first. This must print `"env":"staging","db":"staging"`:
   ```bash
   curl -fsS https://<preview-host>/api/v1/env
   ```
   If it says `production`, stop and tell the owner. (Previews are behind Vercel login; use a logged-in browser or the automation bypass header.)
2. Log in with a test number: `10000` + 5 digits, any such number, OTP `654321`. Only `10000xxxxx` numbers can log in on non-prod, so no real person is ever messaged.
3. Seeded partner accounts exist after a data refresh (passwords are held by the owner and in GitHub secrets, not here):
   - vendor `1000000001`
   - delivery rep (DR) `1000000002`
   - admin: the existing admin number's row, password only
   - product `E2E Test Cement 50kg`, region `E2E Varanasi`
4. Anything "sent" shows in the outbox (below).

## Run E2E locally

```bash
docker run -d --name bc-e2e-pg -p 127.0.0.1:5436:5432 -e POSTGRES_PASSWORD=DUMMYPASS -e POSTGRES_DB=buildcity_e2e postgres:17
npm ci && npm ci --prefix server
npx playwright install chromium
npm run e2e                  # extra args go to Playwright, e.g. -- --grep auth
npm run e2e:guard            # isolation guard unit tests
```

Chromium, one worker, serial. The DB must be on localhost; `npm run e2e` refuses one marked `production` or `staging`. The guard in `e2e/global-setup.mjs` aborts with 0 tests unless `/api/v1/env` reports `staging` or `test`. Stop the container when done. Details: [`e2e/README.md`](../e2e/README.md).

## Switch the assistant on

"Ask BuildCity" is off, and nothing on the site shows it, until the API has a key. The owner makes the key in the Claude Console (with a monthly spend limit), sets `ANTHROPIC_API_KEY` on the staging API in Coolify and restarts it. Then, from any machine with this repository:

```bash
node server/scripts/tryAssistant.js
```

It asks 22 typical questions, prints the answers and says which ones are not as expected. Production has its own key and is switched on the same way.

## Read the outbox

SMS and push that were not sent are kept in memory (last 200, lost on restart). ADMIN only; the route returns 404 in production:

```bash
curl -fsS -H "Authorization: Bearer <admin token>" https://api-staging.buildcity.cloud/api/v1/_staging/outbox
```

Entries have `kind` (`sms` or `push`) and `payload` (for SMS, the number and OTP).

## Request a data refresh

Staging data is an anonymised copy of prod, rebuilt only by the owner on the VPS: `bash scripts/staging/refresh.sh` from `server/`. It reads prod once, anonymises, verifies, seeds the test accounts, then swaps the database. Nothing flows from staging to prod. Until the first refresh, data routes on staging can return errors. To request one, ask the owner. Steps and refusals: [`server/scripts/staging/README.md`](../server/scripts/staging/README.md).

## Roll back

- Staging: merge a `revert:` PR to `main`.
- Production, in a hurry (owner): in Vercel choose the previous deployment and "Instant Rollback", in Coolify redeploy the previous deployment of `buildcity-api`. Do both, the website and the API belong together. New database columns may stay: older versions don't look at them.
- Production, for good: a `revert:` PR to `main`, looked at on staging, then a release. `production` is never force-pushed.
- After either, confirm with `/api/v1/env` on the host (`commit` is the running SHA).

## What staging never does

- Send SMS or push to real people. Sending needs `APP_ENV=production` **and** DB marker `production`.
- Accept real phone numbers, or tokens from prod (staging has its own `JWT_SECRET`).
- Write to prod. E2E aborts any request to a prod host.

## Mobile (phase 2, not built)

No staging Android build exists yet. Phase 1 covers the partner app through the website and the customer web build in Playwright. Plan: separate `*.staging` app IDs via Firebase App Distribution (ADR 0002, decision 6).

## Public-repo rules

The repo is public. A workflow that talks to staging must not upload artifacts or traces, and must not print passwords or the bypass secret.
