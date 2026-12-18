# Walkthrough 01: tooling, build and deploy

Scope: everything outside `src/` and `server/`. Read `docs/architecture.md`, `docs/STAGING.md` and
`docs/android-release.md` alongside this; nothing from them is repeated here except where the code disagrees
with them (those places are marked **DRIFT**).

Line references are `file:line` as of the commit this was written on.

---

## 1. From a commit to staging and production

There are four things that get shipped. They travel by different routes.

| Thing | Where it runs | What ships it |
|---|---|---|
| Website (React app) | Vercel | A push to a branch |
| API server (`server/`) | Coolify on the VPS, built from `server/Dockerfile` | A push to a branch (wired in Coolify, not in this repo) |
| Android apps (2) | Google Play | A person, by hand, on a PC with Android Studio |
| OTA bundles (new screens for installed apps) | Static files on Vercel | A side effect of every website build |

### 1.1 Before anything ships: the commit and the PR

1. `git commit` runs `.husky/pre-commit`. It scans the lines being added for something that looks like
   `password = "..."`, `token: "..."` etc. and blocks the commit if found (`.husky/pre-commit:2-5`). It is a
   simple pattern check, not a real secret scanner.
2. Opening a PR starts two GitHub workflows, `ci` and `e2e-local` (section 3). Both also run on every push to
   `main` (`.github/workflows/ci.yml:3-6`, `.github/workflows/e2e-local.yml:3-6`).
3. Neither workflow deploys anything. There is no deploy step anywhere in `.github/`. Deploys are done by
   Vercel and Coolify watching the branches.

### 1.2 Website on Vercel

1. Vercel sees the push and runs `npm run build` (`vercel.json:2`), which is
   `vite build && node scripts/ota-bundle.mjs` (`package.json:9`).
2. `vite build` reads `vite.config.js`. The first thing it does is decide whether this is a **production** or
   a **staging** build (`vite.config.js:9` calls `resolveTarget` in `scripts/bc-target.mjs:6-14`):
   - On Vercel, a "production" deployment gives `production`; a "preview" deployment gives `staging`; anything
     else stops the build.
   - Off Vercel (your PC, CI), it is `production` unless you pass `--mode staging` or set
     `BUILDCITY_TARGET=staging`.
3. That answer is baked into the JavaScript as `__BC_TARGET__` (`vite.config.js:22`). `src/config/api.js:5-8`
   uses it to choose `www.buildcity.in` + `api.buildcity.cloud` or `staging.buildcity.in` +
   `api-staging.buildcity.cloud`.
4. A safety check (`assertOverrides`, `scripts/bc-target.mjs:24-33`, called at `vite.config.js:11-14`) stops
   the build if an environment variable points a staging build at a production host, or the other way round.
5. The output lands in `dist/`. Vercel serves it and applies the rules in `vercel.json`:
   - `/api/sms` goes to the small function `api/sms.js` (`vercel.json:7-10`).
   - `/api/v1/...` is forwarded to the **production** API only when the request came in on
     `www.buildcity.in`, `buildcity.in` or `buildcity-web-part-2.vercel.app` (`vercel.json:11-40`).
   - `/api/v1/...` on any other host (staging, PR previews) is forwarded to the **staging** API
     (`vercel.json:41-44`). This is the rule that keeps previews away from real data.
   - Every other path that does not start with `api/` returns `index.html`, so React Router can handle it
     (`vercel.json:45-48`).
   - `staging.buildcity.in` is marked "do not index" for search engines (`vercel.json:50-66`).
6. Which branch counts as Vercel "production" is a setting in the Vercel dashboard, not a file here. Per
   `docs/STAGING.md`: branch `production` is the production deployment (`www.buildcity.in`), branch `main` is
   a preview deployment given the name `staging.buildcity.in`.

So: **merge to `main` = staging website updates. Fast-forward `production` to that commit = production
website updates.**

**DRIFT:** `docs/STAGING.md` describes `scripts/promote.sh` and an `e2e-staging` workflow. Neither file exists
in this checkout (`scripts/` has five `.mjs` files; `.github/workflows/` has `ci.yml` and `e2e-local.yml`).
The doc says they arrive with PR #32.

### 1.3 API server

1. The recipe is `server/Dockerfile`: Node 22, `npm ci`, `prisma generate`, then `node src/index.js` on port
   5000 with a `/health` check (`server/Dockerfile:1-17`).
2. Coolify builds that image and runs it. Which branch feeds `api.buildcity.cloud` and which feeds
   `api-staging.buildcity.cloud` is set in Coolify and cannot be checked from this repo.
   `docs/STAGING.md` says `production` and `main` respectively.
3. The server refuses to start if its `APP_ENV` and the database's own marker disagree (README, "Server
   environment"). That check lives in `server/` and is covered in the server walkthrough.

### 1.4 Android apps

Nothing automatic. A person does this (full steps in `docs/android-release.md`):

1. Bump `versionCode` / `versionName` for the app in `android/app/build.gradle:21-40`.
2. `npm run android:customer` or `npm run android:partner` runs `scripts/android.mjs`, which:
   - builds the web app (`scripts/android.mjs:81`; the partner build adds `--mode vendor`, which loads
     `.env.vendor`),
   - copies it into the Android project with `npx cap sync android` (`:84`),
   - rewrites the copied `capacitor.config.json` so it has the right app id and name (`:87-90`).
3. `./gradlew bundleCustomerRelease` or `bundlePartnerRelease` in `android/` produces a signed `.aab`
   (signing: `android/app/build.gradle:42-56`).
4. The `.aab` is uploaded by hand in the Play Console.

A locally built app is always a **production** build (step 2 of 1.2: off Vercel, default is production).
There is no staging Android app.

**DRIFT, important:** `docs/android-release.md` says the Partner app is "a window to the website" by default
and `--bundled` is the opt-in. The code is the opposite: `scripts/android.mjs:59` is
`const bundled = !process.argv.includes("--live")`, so the Partner app is **bundled by default** and `--live`
is the opt-in. The script's own header (`:7`) and usage message (`:61`) still say `--bundled`, a flag the code
never reads.

### 1.5 OTA bundles (new screens without a Play Store release)

1. Every `npm run build` ends with `scripts/ota-bundle.mjs`. It zips `dist/` (`:32-48`) and writes, for each
   of two channels (`:14-17`), `dist/ota/<channel>/<version>.zip` and `dist/ota/<channel>/latest.json`
   (`:51-61`). Channels are `vendor` and `customer`. Version is `<package.json version>-<first 7 chars of the
   commit>` (`:29`).
2. Those are plain static files, so they go live with the website deploy.
3. An installed app, on launch and each time it comes back to the foreground, POSTs its current bundle version
   and native version to `/api/ota-customer` or `/api/ota-vendor` (`src/utils/otaUpdater.js:59-68`).
4. Those two Vercel functions are one shared handler (`api/_ota-handler.js`) pointed at two different
   `latest.json` files (`api/ota-customer.js:4`, `api/ota-vendor.js:4`). It answers "up to date" if the
   versions match, or if the app's native version is older than `minNativeVersion`
   (`api/_ota-handler.js:52-55`); otherwise it returns the zip URL and checksum (`:58`).
5. The app downloads the zip and uses it on next launch (`src/utils/otaUpdater.js:80-88`).

Two facts worth knowing:

- The download URL is hard-coded to `https://www.buildcity.in/ota` (`scripts/ota-bundle.mjs:18`,
  `api/ota-*.js:4`), and the apps are production builds. So installed apps only receive an OTA when the
  **`production`** branch deploys. A merge to `main` builds a bundle too, but no installed app asks for it.
  **DRIFT:** `docs/android-release.md` says "every time `main` is deployed".
- **DRIFT:** the doc tells you to edit `const MIN_NATIVE_VERSION` in `scripts/ota-bundle.mjs`. That constant
  no longer exists; the values are now per channel in `CHANNELS` (`scripts/ota-bundle.mjs:14-17`). The file's
  header comment (`:2-6`) also still describes only the vendor channel.

---

## 2. What each file and folder is for

### 2.1 `package.json` and its scripts

Root `package.json` describes the website and the build tooling. `server/` has its own separate
`package.json`.

| Script | Command | What it does |
|---|---|---|
| `start` | `node server/src/index.js` | Starts the API from the repo root. Only works if `server/`'s packages are installed too. Not used by Docker (see 5.2). |
| `dev` | `vite` | Local website with live reload. `/api` calls are forwarded to a local or configured backend (`vite.config.js:24-32`). |
| `build` | `vite build && node scripts/ota-bundle.mjs` | The Vercel build: website, then OTA zips. |
| `build:vendor` | `vite build --mode vendor` | Website built in vendor-only mode. Nothing calls this script (`scripts/android.mjs:81` runs vite directly). |
| `android:customer` / `android:partner` | `node scripts/android.mjs <app>` | Prepare the Android project for one app (1.4). |
| `apk:customer` / `apk:partner` | the above, then `cd android && gradlew.bat assemble...Release` | Build an installable `.apk` on Windows. See 5.6: `gradlew.bat` is not in the repo. |
| `cap:sync` | `cap sync android` | Copy `dist/` and plugin wiring into `android/`. |
| `cap:open` | `cap open android` | Open the Android project in Android Studio. |
| `lint` | `node scripts/check-vercel-routes.mjs && oxlint` | First prove `vercel.json` still routes safely, then lint the code. |
| `preview` | `vite preview` | Serve the already-built `dist/` locally. |
| `prepare` | `husky` | Runs automatically after `npm install`; installs the git pre-commit hook. |
| `e2e` | `node scripts/e2e-local.mjs` | Full browser test run on a throwaway local stack (section 4). |
| `e2e:guard` | `node --test e2e/guard.test.mjs` | Tests of the "never touch production" guard. |
| `test:unit` | `node --test "src/**/*.test.js"` | Runs the one unit test file, `src/utils/priceDisplay.test.js` (3 tests, passing). **Not run by CI.** |

### 2.2 Root config files

| File | Purpose |
|---|---|
| `vite.config.js` | Build config: React + Tailwind plugins, the production/staging decision, dev proxy. |
| `vercel.json` | Vercel build command, region (`bom1`, Mumbai), routing rules (1.2 step 5). |
| `capacitor.config.json` | Default settings for the Android wrapper: customer app id, `dist` as web folder, push/status-bar settings, automatic Capgo updates off (the app does its own check). `scripts/android.mjs` overrides a copy of this per app. |
| `Procfile` | One line, `web: node server/src/index.js`. A start instruction for hosts like Railway/Render/Heroku. See 5.2. |
| `.env.example` | Template listing the variables a developer must set. No values. Line 8 still names an old `onrender.com` URL. |
| `.env.vendor` | One line, `VITE_APP_MODE=vendor`. Loaded by `vite build --mode vendor`; read at `src/config/appMode.js:8`. A mode flag, not a secret. |
| `.oxlintrc.json` | Linter rules: React hook rules are errors; one warning rule. |
| `.husky/pre-commit` | The commit-time secret pattern check (1.1). |
| `.gitignore` | What git must not track: `node_modules`, `dist`, `.env*`, `*.apk`, `*.aab`, `*.bat`, `scratch_*`, Firebase key files, e2e output. |
| `skills-lock.json` | A list of 14 AI-agent "skills" with checksums. Only one of them, `ui-ux-pro-max`, exists in the repo. |
| `index.html` | The single HTML page the React app loads into; favicon, SEO tags, Google font. |
| `package-lock.json` | Exact versions of every installed package. Generated; never edit by hand. |
| `README.md` | Top: real notes on Android and server variables. Bottom half (from "# React + Vite"): untouched Vite template text. |

### 2.3 `scripts/`

| File | Purpose |
|---|---|
| `bc-target.mjs` | The production/staging decision and the host lists. Used by `vite.config.js` and `check-vercel-routes.mjs`. |
| `check-vercel-routes.mjs` | Reads `vercel.json` and fails unless: each production host routes to the production API, everything else to staging, exactly four `/api/v1` rules exist, and staging has the noindex header. Part of `npm run lint`. |
| `android.mjs` | Prepares `android/` for one of the two apps (1.4). |
| `ota-bundle.mjs` | Builds the OTA zips (1.5). |
| `e2e-local.mjs` | Boots database schema, seed data, API and website locally, then runs Playwright (section 4). |

### 2.4 `api/` (Vercel serverless functions, separate from the Express server)

| File | Purpose |
|---|---|
| `_ota-handler.js` | Shared OTA "is there an update?" logic. The leading `_` stops Vercel exposing it as a URL. |
| `ota-customer.js`, `ota-vendor.js` | Two-line files binding the handler to each channel. |
| `sms.js` | Relay that forwards the server's OTP SMS request to the SMS gateway. Answers 404 unless it is the production deployment (`:10-12`); optional shared secret (`:19-22`). Called from `server/src/smsService.js:120`. |

### 2.5 `android/`

Hand-written or hand-edited:

| File | Purpose |
|---|---|
| `app/build.gradle` | The important one. Defines the two apps ("flavors") with their ids and version numbers (`:19-41`), release signing (`:42-56`), and turns on Firebase push only if `google-services.json` is present (`:79-86`). |
| `build.gradle`, `variables.gradle`, `settings.gradle`, `gradle.properties` | Android build tool versions and SDK levels (min 24, target 36). |
| `app/src/main/AndroidManifest.xml` | App entry point, permissions (internet, vibrate, notifications, wake lock), default push icon/colour/channel. |
| `app/src/main/java/com/buildcity/app/MainActivity.java` | One line. Starts the Capacitor web view. No custom native code exists. |
| `app/src/main/res/values/*.xml`, `res/xml/file_paths.xml`, `res/layout/activity_main.xml` | Colours, themes, strings (app name comes from the flavor), file-sharing paths. |
| `app/proguard-rules.pro` | Template file, all comments. Referenced by `build.gradle:54`. |

Generated by Capacitor (do not edit): `app/capacitor.build.gradle`, `capacitor.settings.gradle`.
Generated by Gradle: `gradlew`, `gradle/wrapper/*`.
Binary assets: 32 icon and splash images under `res/mipmap-*` and `res/drawable*`.
Other: `app/buildcity-release.keystore` (the signing key, see 5.1) and two template test files (see 5.3).

Not in the repo on purpose: `app/google-services.json` (`.gitignore:49`).

### 2.6 `public/`

Copied as-is into the website root.

- `categories/*.png`: category tiles. `images/services/*.jpg`: used by `src/pages/public/ServiceBooking.jsx`.
- `favicon.ico`, `buildcity-roof-logo.png`: used by `index.html`.
- `robots.txt`, `sitemap.xml`: read by search engines by convention; nothing in the code refers to them.
- `offline.html`: shown by the Partner app when the site is unreachable. Only used in the `--live` build
  (`scripts/android.mjs:44-45`).
- Others: see 5.4.

### 2.7 `play_store_assets/` and stray root files

`play_store_assets/` holds the Play Store listing images (icon, feature graphic, two screenshots). They are
uploaded by hand in the Play Console; no code uses them. The stray files are covered in 5.3.

### 2.8 `.claude/skills/ui-ux-pro-max/`

A third-party AI design-advice skill (73 files, 3.6 MB). The `.py` files are its search tool
(`scripts/search.py`, `core.py`, `design_system.py`, `reasoning_contract.py`, `validate_data.py`, plus tests);
the `.csv`/`.json` files under `data/` are the tables that tool searches (styles, colours, fonts, icons,
per-framework tips). `SKILL.md` calls `scripts/search.py`, and `core.py` loads the CSVs by name. None of it is
part of the product: nothing in `src/`, `server/`, `scripts/` or CI refers to it.

---

## 3. CI: what each workflow checks

Both run on every PR and every push to `main`, on Node 22, with a throwaway Postgres 17 beside them.

### `ci` (`.github/workflows/ci.yml`, one job, 20 min limit)

| Step | Checks |
|---|---|
| Install (web), Install (server) | Both lockfiles install cleanly. |
| Lint (`:52-53`) | `vercel.json` routing is still safe, then oxlint on the code. |
| Build (`:54-55`) | The website builds and the OTA zips are produced. |
| Server security tests (`:56-58`) | `server/tests/run.js`: auth, roles, isolation between vendors/districts. |
| Migration tests (`:59-61`) | The database-move scripts in `server/scripts/migration`. |
| Staging refresh tests (`:62-66`) | The anonymise-and-seed scripts that build staging data. |

### `e2e-local` (`.github/workflows/e2e-local.yml`, one job, 8 min limit)

| Step | Checks |
|---|---|
| Install Chromium (`:57-58`) | Browser for Playwright. |
| Isolation guard tests (`:59-60`) | `npm run e2e:guard`: the suite refuses to run against production. |
| E2E (local stack) (`:61-62`) | `npm run e2e`: the full customer-to-delivery journey (section 4). |
| Upload report (`:63-72`) | Keeps the HTML report for 7 days, even on failure. |

Not checked by CI: `npm run test:unit`; any Android build; staging itself (no `e2e-staging` workflow yet).

---

## 4. e2e: how the suite runs and what it covers

### How it runs

`npm run e2e` = `scripts/e2e-local.mjs`. In order:

1. Refuses unless `DATABASE_URL` is on `localhost`/`127.0.0.1` (`:38`).
2. Reads the database's `buildcity.env` marker. Refuses `production` or `staging`, refuses an unmarked
   database that already has tables, then marks it `test` (`:71-100`).
3. Pushes the Prisma schema and seeds the test accounts (`:117-118`).
4. Starts the API with `APP_ENV=test` and waits for `/health` (`:121-123`).
5. Builds the website as a staging-target build into `e2e/.build` and serves it with `vite preview`
   (`:126-140`).
6. Runs Playwright with `e2e/playwright.config.mjs`, then stops everything (`:143-149`).

Playwright settings (`e2e/playwright.config.mjs`): Chromium only, one worker, no parallelism, no retries,
60 s per test, trace kept only on failure.

Before any test, `e2e/global-setup.mjs` calls the guard (`e2e/guard.mjs`): it asks the target
`GET /api/v1/env` and aborts the whole run unless both `env` and `db` say `staging` or `test`; a production
hostname is refused without sending anything. As a second layer, `e2e/fixtures.mjs:5-13` makes the browser
abort any request to a production host.

Support files: `state.mjs` (run id, test phone number `10000xxxxx`, shared state between specs),
`api.mjs` (logins and read-only API checks for the seeded vendor, DR and admin), `fixtures.mjs` (the blocking
rule and a helper that auto-picks the delivery region popup).

### What it covers

Specs run in filename order and each depends on the one before.

| Spec | Covers |
|---|---|
| `00-guard-sentinel` | Nothing by itself. Writes a marker file so `guard.test.mjs` can prove whether any test ran. Skipped in normal runs. |
| `01-customer-auth` | Customer registers with OTP, logs out, logs back in. |
| `02-browse-cart-cod` | Home, category, product, cart, new address, cash-on-delivery order. |
| `03-vendor-accepts` | Vendor (with the Partner app's user agent) accepts the order; the customer push shows in the outbox. |
| `04-dr-delivers-returns` | Delivery rep dispatches, marks delivered, records a 1-item return. |
| `05-wallet` | Wallet balance equals the ledger, cashback credited, order shows delivered with its return. |

`e2e/guard.test.mjs` (10 tests) is separate: unit tests of the guard, plus real Playwright launches against a
fake server proving that "production" answers lead to zero tests run.

Not covered: admin dashboard screens, coupons, service booking, the native Android shells, OTA.

---

## 5. Refactor notes (verified findings)

Every "nothing references it" below was checked with `git grep` across the whole repo (lockfiles and
`.claude/` excluded). The repo here is a shallow clone, so "when/why was this added" could not be checked.

### 5.1 Secrets

| Finding | Verdict |
|---|---|
| `.env.vendor`: one line, a mode flag. **No secret.** | Keep. Needed by the partner build. |
| `.env.example`: names only, no values. | Keep. |
| CI and e2e passwords (`DUMMYPASS`, `local-…`, `ci-…`) are for throwaway databases. | Keep. Not secrets. |
| Android release signing configuration (`android/app/build.gradle` `signingConfigs`). | **Ask owner.** Reported to the owner directly; details are kept out of this document. |
| `BuildCity-Partner-Release.aab` is signed with that key. | See 5.3. |
| `index.html:11` Google site-verification token. | Keep. Public by design. |


Related risk, not a refactor item: `api/sms.js:5` turns off TLS certificate checking and `:75-79` tries plain
HTTP before HTTPS, so the SMS gateway API key in the query string travels unencrypted. File as its own issue.

### 5.2 Config duplication and drift

| Finding | Verdict |
|---|---|
| Production host list exists three times: `scripts/bc-target.mjs:3`, `e2e/guard.mjs:4-9`, `vercel.json:11-40`. `check-vercel-routes.mjs` keeps the first and third in step; nothing ties `e2e/guard.mjs` to them. | Keep the guard's own copy (it is deliberately dependency-free, `e2e/guard.mjs:1`), but add a test that the two lists match. |
| `PARTNER_UA_MARKER` defined twice: `scripts/android.mjs:16` and `src/config/appMode.js:3`, joined only by a "keep in sync" comment. | Safe to have the script import it, or add a test. Low risk. |
| Two `Procfile`s: root (`node server/src/index.js`) and `server/Procfile` (`node src/index.js`). Production uses `server/Dockerfile`. Root `package.json` `start` mirrors the root one. | **Ask owner** whether Railway (or anything else) still builds from the repo root. If not, root `Procfile` and `start` are leftovers. |
| Root `package.json` lists `dotenv` and `jsonwebtoken`, but only files in `server/` import them, and `server/package.json` has its own copies. | Tied to the row above. If nothing starts the server from the root, safe to remove. |
| `pg` is a root dependency used only by `scripts/e2e-local.mjs:73` and `e2e/guard.test.mjs`. | Keep (CI needs it). Could move to `devDependencies`. |
| Native version appears in three places: `android/app/build.gradle:25,35` (1.2.9 / 1.2.5), `scripts/ota-bundle.mjs:15-16` minimums (1.1 / 1.2), fallback `"1.2"` in `src/utils/otaUpdater.js:51`. All set by hand. | Keep; document in one place. Changing values changes who gets OTA. |
| `ci.yml` and `e2e-local.yml` repeat the same checkout/Node/install steps. | Keep. Small, and merging them changes required-check names. |
| Three identical `vercel.json` rules, one per production host. | Keep. `check-vercel-routes.mjs:28-31` requires exactly this shape. |
| Docs that no longer match code: the four **DRIFT** items in section 1; `.env.example:8` (`onrender.com`); `README.md` template half; `scripts/android.mjs:7,61` (`--bundled`); `scripts/ota-bundle.mjs:2-6`. | Safe to fix (text only), but **ask owner first** which Partner mode is intended: bundled (code) or live site (docs). |
| `capacitor.config.json:7` `cleartext: true` and `AndroidManifest.xml:10` `usesCleartextTraffic="true"` allow unencrypted HTTP in the apps. | Ask owner. Behaviour change, needs a Play release; not part of a refactor. |

### 5.3 Files nothing references

| File | Evidence | Verdict |
|---|---|---|
| `git` (root, 0 bytes) | Empty file; a mistyped shell redirect. | **Safe to delete.** |
| `scratch_push.bat` | No reference. Hard-codes a commit of five files with an old coupon message, then `git push origin main`. Matches `.gitignore:38-39` (`scratch_*`, `*.bat`) yet is tracked. | **Safe to delete.** |
| `BuildCity-Partner-Release.aab` (10.6 MB) | No reference. Matches `.gitignore:36` yet is tracked. Its embedded config (`autoUpdate: true`, `updateUrl`) differs from what `scripts/android.mjs` produces today, so it is an old build. | **Ask owner** (confirm the Play Console has it), then delete. |
| `buildcity-feature-graphic.png` (1.3 MB), `buildcity-icon-512.png` | No reference. Different files from the ones in `play_store_assets/` (different checksums). | **Ask owner** which set is the real Play listing; keep one. |
| `play_store_assets/*` (4 files) | No reference from code; used by hand in the Play Console. | Keep, or move out of the repo. Ask owner. |
| `android/app/src/test/java/com/getcapacitor/myapp/ExampleUnitTest.java`, `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java` | Capacitor template tests in the template's package name `com.getcapacitor.myapp`. Not run by CI or any script. | **Safe to delete.** |
| `skills-lock.json` | No reference. Lists 14 skills; 13 are not in the repo (`.agents` is ignored at `.gitignore:52-54`). | **Ask owner** whether the agent tooling that wrote it is still used. |
| `.claude/skills/ui-ux-pro-max/` (73 files, 3.6 MB, incl. all `.py`/`.csv`) | Self-contained; no product code refers to it. | **Ask owner.** Not dead code, an agent tool. Delete only if the skill is no longer wanted. |
| `package.json` script `build:vendor` | No caller. | Safe to delete; keep if the owner runs it by hand. |

### 5.4 `public/` files with no reference

Checked by filename against `src/`, `server/`, `index.html`, `scripts/`, `api/`.

| File | Verdict |
|---|---|
| `favicon.png`, `favicon.svg`, `icons.svg`, `buildcity-purana-logo.png`, `buildcity-purana-logo.svg`, `categories/paints.jpg` (a `paints.png` is the one used) | **Safe to delete** from the code's point of view. One caveat: anything in `public/` has a live URL, so an image path saved in the database or an old installed app could still ask for it. Low risk for these. |
| `images/hero_trust_banner.jpg` (565 KB), `images/varanasi_delivery_banner.jpg` (183 KB) | **Ask owner.** No code reference, but banners are stored in the database (`server/scripts/migrate_banners.js` exists), so a banner row may point here. Check the banners table first. |
| `robots.txt`, `sitemap.xml` | Keep. Used by search engines. |
| `favicon.ico`, `buildcity-roof-logo.png` | Keep. Note: `favicon.ico`, `favicon.png`, `buildcity-roof-logo.png` and `play_store_assets/app_icon_512x512.png` are the same 19.6 KB PNG byte for byte; `favicon.ico` is a PNG with an `.ico` name. |

### 5.5 npm dependencies

| Package | Evidence | Verdict |
|---|---|---|
| `firebase` (dependency) | No import anywhere; the word "firebase" does not appear in `src/`, `index.html`, `public/`, `scripts/` or `api/`. Push uses `@capacitor/push-notifications` in the app and `firebase-admin` in `server/`. | **Safe to delete.** Confirm with `npm run build`. |
| `autoprefixer` (devDependency) | No import; no `postcss.config.*` exists. Tailwind 4 runs through `@tailwindcss/vite` (`vite.config.js:3,23`). | **Safe to delete.** |
| `postcss` (devDependency) | No direct import, no config. Vite brings its own copy (`npm ls postcss`). | **Safe to delete.** |
| `@capacitor/status-bar` | No JavaScript import, but it is a native plugin: configured in `capacitor.config.json:17-21` and wired in `android/capacitor.settings.gradle`. | **Keep.** Removing it changes the status bar in the apps. |
| `tailwindcss` | Imported in `src/index.css:1`. | Keep. |
| `@types/react`, `@types/react-dom` | No TypeScript in the project; only help editor autocomplete. | Low value. Ask owner; harmless either way. |
| `husky`, `fflate`, `oxlint`, `@playwright/test` | Used by `prepare`, `ota-bundle.mjs:11`, `lint`, e2e. | Keep. |
| `@capacitor/cli`, `@tailwindcss/vite` under `dependencies` | Build tools listed as runtime packages. | Cosmetic. Could move to `devDependencies`; no behaviour change on Vercel. |

### 5.6 Large binaries in git

| File | Size | Verdict |
|---|---|---|
| `BuildCity-Partner-Release.aab` | 10.6 MB | See 5.3. |
| `buildcity-feature-graphic.png` | 1.3 MB | See 5.3. |
| `public/categories/rebars.png`, `crushed_stone.png` | 1.0 MB each | Keep the files, but they are served to every customer at full size. Compressing them is a visible-quality decision: ask owner. |
| `public/images/services/pkg-*.jpg` (3) | 0.67-0.99 MB each | Same. |
| `public/categories/paints.png`, `tiles.png`, `images/hero_trust_banner.jpg` | 0.5-0.57 MB each | Same. |
| `.claude/skills/ui-ux-pro-max/data/` (`phosphor-icons-upstream.json` 0.8 MB, `google-fonts.csv` 0.7 MB, `google-font-licenses.json` 0.4 MB) | 3.6 MB total for the skill | See 5.3. |
| `android/app/buildcity-release.keystore` | small | See 5.1. |

Deleting a file shrinks future checkouts only; the bytes stay in history unless history is rewritten, which
the owner must decide on separately.

### 5.7 Things that are broken or misleading today

| Finding | Verdict |
|---|---|
| `npm run apk:customer` / `apk:partner` call `gradlew.bat` (`package.json:13-14`), but `android/gradlew.bat` is not in the repo: `.gitignore:39` (`*.bat`) ignores it. On a fresh clone these scripts fail. | Ask owner: add a `!android/gradlew.bat` exception and commit the file, or drop the two scripts in favour of the documented `./gradlew bundle…Release`. |
| `android/gradlew` is committed without the executable bit (git mode `100644`), so `./gradlew` fails on Mac/Linux until `chmod +x`. | Safe to fix. |
| `.gitignore` ignores `*.aab`, `*.bat`, `scratch_*`, yet one file of each kind is tracked. The ignore rules only stop new files. | Resolved by the deletions in 5.3. |
| `npm run test:unit` exists and passes but CI never runs it. | Safe to add a CI step. It is the cheapest safety net for a refactor of `src/`. |
