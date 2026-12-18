# Walkthrough 03: server modules, data model, scripts and tests

Scope: everything under `server/` except `server/src/index.js` (covered in its own walkthrough), plus the Vercel
functions in root `api/`. Line numbers are from the code as of 18 Dec 2026. "index.js" below always means
`server/src/index.js`, the one big file that holds every API route.

How to read this: `index.js` is the switchboard. The files below are the helpers it calls. Each helper does one job
(login tokens, OTP, SMS, push, staff accounts, ...). Nothing here defines an API route except one small handler in
`outbox.js`.

---

## 1. Source files (`server/src/`)

### `middleware/auth.js` (152 lines): login tokens and permission checks

When someone logs in, the server gives them a signed token (a JWT). Every later request carries that token. This file
creates tokens and checks them. Imported only by `index.js` (line 10).

On load (lines 5-16) it reads `.env` files and stops the server if `JWT_SECRET` is missing or shorter than 32 characters.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `issueToken(user)` | 23-37 | Builds the token: user id, phone, role and `tokenVersion`. Valid for 15 days for every role. |
| `requireAuth` | 42-64 | Route guard. Rejects the request with 401 unless it carries a valid token; otherwise fills `req.auth` (userId, phone, role, tokenVersion). |
| `optionalAuth` | 78-91 | Same, but never rejects. Used on public routes that behave differently for logged-in users. |
| `requireRole(...roles)` | 97-111 | Route guard. 403 unless the logged-in role is in the list (e.g. `requireRole("ADMIN")`). |
| `requireSelfOrAdmin(getId)` | 117-144 | Route guard. Lets an admin through, or a user acting on their own id or own phone number. |

Internal: `toAuthContext` (66-73) turns the decoded token into `req.auth`.

Note: this file only checks the token signature and expiry. Checking that `tokenVersion` still matches the database
(so a deleted staff member's old token stops working) happens in `index.js`.

### `appEnv.js` (89 lines): the "which environment am I" boot guard

Stops a staging or test server from ever talking to the production database (and the reverse). The server has an
`APP_ENV` setting; the database carries its own label ("marker"). They must agree, or the server refuses to start.
Imported by `index.js` (11), `smsService.js`, `pushService.js`, and the tests `appenv.test.js`, `sandbox.test.js`.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `APP_ENVS` | 6 | The four allowed values: production, staging, test, development. |
| `evaluateBoot({appEnv, databaseUrl, marker})` | 11-35 | The pure decision. Production/staging: the database marker must equal `APP_ENV` (unless `ALLOW_UNMARKED_DB=true` or `SKIP_DB_MARKER=true` is set). Test/development: the database must be on localhost and must not be marked production or staging. |
| `enforceBoot(prisma)` | 41-74 | Reads the marker, calls `evaluateBoot`, and exits the process on failure. Called once at the bottom of `index.js` (line 5594) before anything else starts. |
| `isProduction()` | 76-78 | True only after a successful production boot. SMS and push use this to decide "really send" versus "record in the outbox". |
| `getEnvInfo()` | 80-82 | Returns env, db marker and git commit for the version endpoint (`index.js` line 417). |
| `_resetForTests()` | 84-87 | Test helper. |

### `dbMarker.js` (15 lines): reads the database's environment label

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `MARKER_SQL` | 6-8 | The SQL that reads the label set by `ALTER DATABASE <db> SET buildcity.env = '...'`. It reads the stored catalog row, not the session setting, because a session setting can be faked through the connection string. |
| `readDbMarker(prisma)` | 10-13 | Runs it; returns "production", "staging", "test" or null. |

Imported by `appEnv.js`, `scripts/staging/seed-test-accounts.js`, `scripts/staging/test/marker-static.test.js`, and
the root `scripts/e2e-local.mjs`.

### `drScope.js` (97 lines): which districts a DR may see

A DR (District Representative) must only see orders and vendors of their own district. Region rows are sometimes
spelled differently ("Banaras", "Varanasi", "VNS"), so this file treats known spellings as one district. Imported by
`index.js` (14) and `tests/drscope.test.js`.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `DISTRICT_ALIASES` | 5-10 | The spelling table for Varanasi, Mirzapur, Prayagraj, Jaunpur. |
| `canonicalDistrict(name)` | 18-25 | Turns any known spelling into one district key. Whole-name match only, so "Kashipur" is not Varanasi. |
| `drSelfWhere(auth)` | 28-34 | Builds the database filter "the DR row that belongs to this logged-in user" (by user id or last 10 phone digits). |
| `DrScopeUnavailableError` | 36-43 | Error with status 503. Raised when the lookup fails, so the caller answers "try again" instead of "you have no districts" (fail closed). |
| `createDrRegionResolver(prisma, {ttlMs})` | 51-89 | Returns `{ resolve(auth), clear() }`. `resolve` gives the region ids of the DR's district(s); only active, not-deleted DR rows count. Results are cached for 30 seconds because one dashboard load asks several times; `clear()` is called after any change so reassignments apply at once. |

### `otp.js` (208 lines): customer OTP rules

Customers log in with a 6-digit SMS code. This file holds the rules; `index.js` holds the routes. No database or
Express import. Imported by `index.js` (16-28), `staff.js`, and the tests `security.test.js`, `otpschema.test.js`.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `OTP_MAX_ATTEMPTS` (5), `OTP_TTL_MS` (10 min), `OTP_GENERIC_ERROR`, `ALLOWED_OTP_TYPES` | 5-8 | Limits and the one error message shown for every wrong/expired code. |
| `normalizePhone(raw)` | 15-17 | Strips non-digits and keeps the last 10. |
| `isValidPhoneInput(raw)` | 20-26 | True for 10 digits, or 10 digits with a `0` or `91` prefix. |
| `otpPepper()` | 29-41 | The secret mixed into OTP hashes: `OTP_PEPPER` if set, otherwise derived from `JWT_SECRET`. |
| `hashOtp(phone10, code)` | 43-45 | OTPs are stored hashed (`h1$...`), never in plain text. |
| `otpMatches(row, phone10, code, nowMs)` | 61-69 | Compares a typed code against the stored row in constant time. Also accepts old plain-text rows for the first 15 minutes after a boot (see Refactor notes). |
| `plaintextCompatOpen(nowMs)` | 55-59 | Whether that 15-minute window is still open. |
| `legacyOtpHints()` | 72-74 | On by default. When on, the API tells the app "not registered" / "already registered" / "staff must use password". `LEGACY_OTP_HINTS=0` makes every answer identical (more private, but older APKs rely on the hints). |
| `planOtpRequest({...})` | 79-150 | Pure decision for "send OTP": returns whether to issue a code and the exact status/body to reply. Staff numbers never get an OTP. |
| `ensureOtpSchema(prisma, opts)` | 158-192 | At boot, adds the `otp_verifications.attempts` column if missing. Retries 5 times; if it still fails, the server refuses to start. |

### `staff.js` (274 lines): vendor and DR account lifecycle

Rules for creating, logging in and deleting staff (vendor/DR) accounts. Imported by `index.js` (29-45),
`scripts/staff-phone-report.js`, and the tests `security.test.js`, `staffschema.test.js`.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `SESSION_EXPIRED_BODY`, `PARTNER_LOGIN_ERROR`, `STAFF_ERRORS` | 8-19 | Fixed reply texts, so every failure of one kind looks identical. |
| `ADMIN_PHONE` | 10 | `"9999999999"`: the single hardcoded admin login number. |
| `StaffError` | 22-28 | Error thrown inside a database transaction to cancel it and reply with a fixed status/body. |
| `normalizeStaffPhone(raw)` | 30-32 | Valid phone to 10 digits, else null. |
| `PASSWORD_DENY_LIST` | 34-39 | Common/default passwords that are refused. |
| `checkNewPassword(raw, {phone})` | 42-52 | New passwords: 8-128 characters, not on the deny list, must not contain the phone number. Existing passwords are not re-checked. |
| `DUMMY_PASSWORD_HASH` | 55 | A throwaway hash compared against when the phone is unknown, so unknown and known numbers take the same time to answer. |
| `isActiveStatus(s)` | 57-59 | True when status is ACTIVE (or empty). |
| `decidePartnerLogin({...}, compare)` | 63-87 | The password-login decision for admin, DR and vendor. Always performs exactly one password comparison. |
| `stripPasswords(row)` | 90-98 | Copy of a vendor/DR row without password fields, for sending to the app. |
| `planStaffAccount(db, {...})` | 101-117 | Checks before creating a vendor/DR: phone already in use, belongs to staff, belongs to a disabled account, or belongs to a customer (then the admin must confirm "convert this customer"). |
| `createOrConvertStaffUser(tx, existing, {...})` | 121-133 | Creates the login, or converts the confirmed customer in place (orders and wallet kept). |
| `writeAudit(tx, req, action, details)` | 136-149 | Writes one row to the audit log: who did what to whom. |
| `retireStaffUser(tx, userId, {...})` | 152-171 | After a vendor/DR is soft-deleted, decides what happens to the login: kept (has another staff role), turned back into a customer (if it was converted from one), or disabled. Always bumps `tokenVersion` so old tokens die. |
| `ensureStaffSchema(prisma, opts)` | 187-254 | At boot, adds the `disabled_at` columns (required, refuses to boot on failure) and the "one live row per phone" unique indexes (best effort; duplicates only log a warning pointing to `staff-phone-report.js`). |

### `notifications.js` (58 lines)

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `ensureNotificationSchema(prisma, opts)` | 26-56 | At boot, adds the `notifications.is_broadcast` column if missing and, in the same step, marks existing admin notifications as broadcasts. Same retry-then-refuse-to-boot pattern as OTP. |

Imported by `index.js` (46) and `tests/notificationschema.test.js`.

### `subcategories.js` (276 lines): sub-categories and auto-tagging

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `DEFAULT_SUBCATEGORIES` | 5-22 | Default sub-category names per category (Paints: Interior, Exterior, ...). |
| `inferSubCategoryName(categoryName, product)` | 94-113 | Guesses a product's sub-category from keywords in its name/type/grade/description, using `SUBCATEGORY_RULES` (24-88). |
| `ensureSubCategoriesAndBackfill(prisma)` | 178-269 | Creates the `sub_categories` table and columns if missing (internal `ensureSubCategorySchema`, 119-172), creates the default sub-categories, then fills in the sub-category on products that have none. Never overwrites an existing value. |

Imported only by `index.js`: called at every boot (line 5602) and from one admin route (line 3560).

### `smsService.js` (157 lines): sends the OTP SMS

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `sendRealSMSOTP(phone, otpCode)` | 19-155 | If the server is not production: records the message in the outbox and sends nothing. In production, tries three paths in order: (1) direct HTTP to the Aradhya gateway, (2) the Vercel relay `https://buildcity-web-part-2.vercel.app/api/sms` (root `api/sms.js`), (3) direct HTTPS. |

Imported by `index.js` (1810), `scripts/testSms.js`, `tests/sandbox.test.js`.

Things to know: the SMS text says "Sonevalley" / "SNVLY" (the DLT-registered template, do not edit without the gateway
approving a new template). The relay URL and the default template/entity ids are hardcoded. The HTTPS agent has
certificate checking turned off (`rejectUnauthorized: false`, line 10).

### `pushService.js` (675 lines): push notifications (Firebase FCM)

Stores which phone (device token) belongs to which vendor/customer and sends the push. Imported by `index.js` (lazily,
at 10 places) and the tests `security.test.js`, `sandbox.test.js`.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `initFirebase()` | 26-55 | Starts the Firebase connection from `FIREBASE_SERVICE_ACCOUNT` (inline JSON) or a key file. Off production it only starts if the Firebase project name ends in `-staging`. |
| `dispatchFcm(kind, message, label)` | 407-425 | The single send point. Off production (without a staging Firebase project) the message goes to the outbox instead. |
| `setPrismaClient(prisma)` | 63-65 | `index.js` hands over its database connection so this file does not open a second one. |
| `saveToken(vendorId, token, phone)` | 135-235 | Saves a vendor's device token in three places: memory, a JSON file (`DATA_DIR/vendor-fcm-tokens.json`) and the `vendor_fcm_tokens` table. Removes the same device from any other vendor so a previous user of the phone stops getting alerts. |
| `removeToken(vendorId, token)` | 237-302 | Removes a vendor's token from all three places (logout / vendor deleted). |
| `getTokenForVendor(vendorId, phone)` | 304-400 | Looks the token up: memory, file, table by vendor id, by linked user id, then by exact phone. Returns null rather than guess. |
| `sendVendorOrderPushNotification({...})` | 427-468 | "New Order Received" push to a vendor. |
| `saveCustomerToken`, `removeCustomerToken`, `getTokenForCustomer` | 473-526, 528-567, 569-617 | The same three operations for customers, using memory and the `customer_fcm_tokens` table (no file). |
| `sendCustomerOrderStatusPushNotification({...})` | 623-661 | Order status push to a customer. |

Internal: `readServiceAccount` (11), `nonProdFcmAllowed` (21), `getPrisma` (67, opens its own database connection if
`setPrismaClient` was never called), `ensureTokenTable` (79, creates both token tables with raw SQL), `loadTokens`
(111), `phoneVariants` (123).

### `outbox.js` (35 lines): the sandbox "sent items" list

On staging/test, SMS and push are not sent; they are kept here (last 200, in memory, lost on restart) so a tester can
read the OTP. Imported by `index.js` (13), `smsService.js`, `pushService.js`, `tests/sandbox.test.js`.

| Export | Lines | What it does |
| :--- | :--- | :--- |
| `MAX` | 3 | 200 entries. |
| `record(kind, payload)` | 7-12 | Adds an entry. |
| `list()` | 14-16 | Newest first. |
| `notInProduction(isProduction)` | 24-29 | Route guard: answers 404 in production so the route looks absent. |
| `listHandler` | 31-33 | The handler for `GET /api/v1/_staging/outbox` (admin only; wired at `index.js` line 421). |
| `_resetForTests()` | 18-21 | Test helper. |

### `seed.js` (182 lines): demo data

Not a module (exports nothing). Run with `npm run db:seed`. Creates regions Varanasi and Mirzapur, categories Cement
and Paints, four users (admin 9999999999, DR 7777777777, vendor 9876543210, customer 7607650875; none with a
password), one DR row, one vendor row and two sample orders. See section 3 for the safety verdict.

### Other server files

| File | What it is |
| :--- | :--- |
| `server/Dockerfile` | How the API is built for Coolify: Node 22, `npm ci`, `prisma generate`, runs as the non-root `node` user, `DATA_DIR=/data`, health check on `/health`, starts `node src/index.js`. In use. |
| `server/.dockerignore` | Keeps `.env`, `tests`, `data`, keys and the Firebase key out of the image. |
| `server/Procfile` | One line, `web: node src/index.js`. Start command for Railway/Heroku-style hosts. Not used by the Dockerfile. |
| `server/.env.example` | Names of every setting (no values). Its comment says "`SMS_*` are fallbacks for `ARADHYA_SMS_*`"; the code does the opposite (`SMS_*` wins). |
| `server/package.json` | Scripts: `start`, `dev`, `build`/`postinstall` (prisma generate), `db:push`, `db:seed`, `db:studio`, `report:staff-phones`, `test:security`, `test:migration`, `test:staging`. |

### Root `api/` (Vercel serverless functions, deployed with the website, not with the API server)

| File | Lines | What it does | Who calls it |
| :--- | :--- | :--- | :--- |
| `api/_ota-handler.js` | 60 | `createOtaHandler(latestUrl)` (17-60): the Android app posts its current web-bundle version and native version; the function fetches `latest.json` and answers "up to date" or "download this bundle". Refuses the update if the installed app is older than `minNativeVersion`. | `ota-customer.js`, `ota-vendor.js` |
| `api/ota-customer.js` | 4 | The handler pointed at `https://www.buildcity.in/ota/customer/latest.json`. | `src/utils/otaUpdater.js` line 59 (customer app) |
| `api/ota-vendor.js` | 4 | Same for `.../ota/vendor/latest.json`. | `src/utils/otaUpdater.js` line 59 (partner app); `scripts/ota-bundle.mjs` writes the `latest.json` it reads |
| `api/sms.js` | 87 | SMS relay. Forwards one single-recipient text SMS request to the Aradhya gateway (HTTP, then HTTPS). Answers 404 unless it is the production Vercel deployment; requires the `x-relay-secret` header when `SMS_RELAY_SECRET` is set. | `server/src/smsService.js` line 120 (fallback path 2); rewrite in `vercel.json` |

---

## 2. Data model (`server/prisma/schema.prisma`, 22 models)

Enums: `Role` (CUSTOMER, VENDOR, DR, ADMIN), `VendorStatus` (PENDING, APPROVED, SUSPENDED), `ApprovalStatus`
(PENDING_REVIEW, APPROVED, REJECTED), `OrderStatus` (PENDING, CONFIRMED, PROCESSING, SHIPPED, OUT_FOR_DELIVERY,
DELIVERED, COMPLETED, CANCELLED).

### People and login

| Model (table) | One line | Key relations |
| :--- | :--- | :--- |
| `User` (`users`) | Every person: phone (unique), role, optional password, wallet balance, referral code, saved cart, `tokenVersion`, status. | Has many Vendor, DR, Address, Order, AuditLog, Notification, WalletTransaction. |
| `OTPVerification` (`otp_verifications`) | One row per OTP sent: phone, hashed code, attempts, expiry. | None (matched by phone). |
| `DR` (`district_representatives`) | A district representative's profile: name, phone, own password copy, status, `disabledAt` (soft delete). | Belongs to one User and one Region. |
| `Vendor` (`vendors`) | A shop: shop name, owner, phone, own password copy, status, commission rate, `disabledAt`. | Belongs to one User and one Region; has many VendorProduct and OrderItem. |
| `AuditLog` (`audit_logs`) | Who did what (staff create/convert/delete), with details as text. | Optional link to the acting User. |

### Places

| Model | One line | Key relations |
| :--- | :--- | :--- |
| `Region` (`regions`) | A district: name (unique), state, base delivery charge, active flag. | Has many Vendor, DR, Address. |
| `Address` (`addresses`) | A customer's delivery address. | Belongs to one User and one Region; referenced by Order. |

### Catalog

| Model | One line | Key relations |
| :--- | :--- | :--- |
| `Category` (`categories`) | Top-level group (Cement, Paints, ...). | Has many SubCategory and ProductMaster. |
| `SubCategory` (`sub_categories`) | Child group (Interior, Exterior, ...); unique per category. | Belongs to Category; has many ProductMaster. |
| `ProductMaster` (`product_masters`) | The official product definition owned by admin/DR: name, brand, grade, unit, suggested price, MRP, image, pack sizes. | Belongs to Category, optional SubCategory; has many VendorProduct (`listings`) and ProductImage. |
| `ProductImage` (`product_images`) | Extra images for a master product. | Belongs to ProductMaster. The relation field on ProductMaster is misleadingly named `vendorProducts`. |
| `VendorProduct` (`vendor_products`) | One vendor's listing of a master product: own price, stock, approval status, active flag; copies of name/category/region for speed. | Belongs to ProductMaster and Vendor; referenced by OrderItem. |
| `Review` (`reviews`) | A product review (name, rating, comment). | `productId` is plain text, no enforced link. |
| `Banner` (`banners`) | Home page carousel slide. | None. |
| `Coupon` (`coupons`) | Discount code: flat amount, minimum order, expiry (stored as text), active flag. | None. |

### Orders

| Model | One line | Key relations |
| :--- | :--- | :--- |
| `Order` (`orders`) | One checkout: total, delivery fee, coupon discount, wallet discount, cashback earned, status, `idempotencyKey` (stops double orders). | Belongs to User (customer) and optional Address; has many OrderItem and OrderReturn. |
| `OrderItem` (`order_items`) | One line of an order with the price frozen at purchase time. | Belongs to Order and Vendor; optional VendorProduct. |
| `OrderReturn` (`order_returns`) | A DR-recorded return: amount, cashback deducted, net cash refund, returned items as JSON. | Belongs to Order. DR and customer are stored as plain text, not links. |

### Wallet and settings

| Model | One line | Key relations |
| :--- | :--- | :--- |
| `WalletTransaction` (`wallet_transactions`) | The wallet passbook: every credit/debit with type and optional order id. | Belongs to User. |
| `AppSetting` (`app_settings`) | A single row (`id = "wallet_config"`) with cashback, referral, wallet-usage and free-delivery settings. | None. |

### Notifications and push

| Model | One line | Key relations |
| :--- | :--- | :--- |
| `Notification` (`notifications`) | An in-app notification; `isBroadcast` marks admin broadcasts shown to every customer. | Belongs to User. |
| `VendorFcmToken` (`vendor_fcm_tokens`) | A vendor's push device token. | None (plain `vendor_id`). |

Things the schema file does not show:

- The table `customer_fcm_tokens` exists in the database (created by `pushService.js` line 91) but has no Prisma model.
- Two "one live row per phone" unique indexes on vendors and DRs are created at boot by `ensureStaffSchema`, because
  Prisma cannot describe them. `prisma db push` may drop them; the next boot recreates them.
- Production does not run `prisma db push`. New columns reach production through the `ensure*Schema` functions at boot
  (`otp.js`, `staff.js`, `notifications.js`, `subcategories.js`, `pushService.js`).
- `docs/architecture.md` section 3 is out of date against this schema (for example it lists `VendorStatus`
  PENDING_APPROVAL and a `fullName` on DR; the real values are PENDING and `name`).

---

## 3. Scripts

"Wired" means referenced from `package.json`, CI or docs. "Orphaned" means a repo-wide `git grep` for the file name
finds only the file itself.

### Maintained tooling (keep)

| Script | What it does | Wired? | Production risk |
| :--- | :--- | :--- | :--- |
| `scripts/staff-phone-report.js` | Read-only report: duplicate live staff phones, malformed phones, staff who cannot log in; `--weak-passwords` counts default passwords. | `npm run report:staff-phones`; named in `staff.js` log messages. | Safe: runs in a read-only transaction and prints only the last 4 digits. |
| `scripts/migration/_lib.sh` | Shared shell helpers: turn a database URL into `PG*` variables without printing it; refuse Supabase targets. | Used by `dump.sh`, `restore.sh`, `staging/refresh.sh`. | n/a |
| `scripts/migration/dump.sh` | `pg_dump` of the public schema to a file. | `migration/README.md`, `docs/MIGRATION-VPS.md`, `refresh.sh`. | Read-only on the source. |
| `scripts/migration/restore.sh` | Restores a dump into a target database; `--clean` drops existing objects. | Same. | **Destructive on the target.** Guarded: typed confirmation, refuses Supabase and a target equal to the source. |
| `scripts/migration/verify.js` | Compares source and target: row counts, latest timestamps, sequences. | Same. | Read-only. |
| `scripts/migration/test/run.sh` | Tests for dump/restore with fake `pg_*` programs; no database. | `npm run test:migration`; CI. | Safe. |
| `scripts/staging/refresh.sh` | Rebuilds the staging database from an anonymised copy of production, then swaps it in. | `staging/README.md`, ADR 0002. Owner-run on the VPS. | Reads production once (dump). Many refusals protect production; still an owner-only tool. |
| `scripts/staging/anonymise.sql` | Replaces real names, phones, emails and addresses with fake ones and clears passwords and push tokens. | Called by `refresh.sh`. | **Would destroy real data** if run on production; it refuses any database not marked `staging`. |
| `scripts/staging/verify-anon.sql` | Fails if anything that looks like a real phone or email is left. | Called by `refresh.sh`. | Read-only. |
| `scripts/staging/seed-test-accounts.js` | Creates the E2E test region, vendor, DR, admin and test product. Exports `decide`, `seed`, `PASSWORD_VARS`, `PHONES`. | `refresh.sh`, root `scripts/e2e-local.mjs` line 118, `e2e/api.mjs`. | Writes only to a database marked `staging` or `test`; refuses otherwise. |
| `scripts/staging/test/*` (`run.sh`, `refresh-shim.sh`, `refresh-dryrun.sh`, `seed-decide.test.js`, `marker-static.test.js`, `fixture.sql`) | Tests for the four staging files above. | `npm run test:staging`; CI. | Safe (throwaway Docker databases). |

### One-off and ad-hoc scripts

| Script | What it does | Wired? | Production risk |
| :--- | :--- | :--- | :--- |
| `scripts/setAdminPassword.js` | Sets (or creates) the admin `9999999999` with the password given on the command line. | Orphaned (only its own usage text). | Changes the production admin password if pointed at production. It is the only tool that does this job. No check against the weak-password list. |
| `scripts/clearAllVendors.js` | Deletes **all** order items, **all** vendor products and **all** vendors. | Orphaned. | **Extremely dangerous.** No guard, no confirmation. |
| `scripts/fixExistingVendorProductRegions.js` | Moves every listing with region "Varanasi" or no region to Mirzapur and force-approves and activates it. | Orphaned. | **Dangerous.** Would corrupt Varanasi listings and bypass approval. Also uses a `priceFactor` field that is not in the schema, so it crashes if the Mirzapur region is missing. |
| `scripts/migrate_banners.js` | Creates the `banners` table and inserts three starter banners. | Orphaned. | Low risk (only inserts if missing), but finished: the table is in the Prisma schema and the same starter banners are in `index.js` (line 486). |
| `scratch_seed_coupons.js` | Inserts three starter coupons if missing. | Orphaned. | Low risk, but finished: the same coupons are in `index.js` (line 469). |
| `scripts/testAddressSave.js` | Inserts a test address for the first customer found. | Orphaned. | Writes a fake default address onto a real customer if pointed at production. |
| `scripts/testPostAddressApi.js` | Posts a test address to `localhost:5000` without a login token. | Orphaned. | Harmless but broken: needs the `node-fetch` package, which is not installed, and the route now requires login. |
| `scripts/testSecurity.js` | Old manual security check against `localhost:5000`. | Orphaned. | Harmless but obsolete: it logs in with OTP `123456` and password `admin123`, which the hardened server no longer accepts. Replaced by `tests/security.test.js`. |
| `scripts/testSms.js` | Meant to send a real test SMS through the gateway. | Orphaned (only its own usage text). | Does not do what it says any more: it never runs the boot guard, so `isProduction()` is false and the SMS goes to the in-memory outbox. It always prints "SUCCESS" and sends nothing. |
| `src/seed.js` | Demo data (see section 1). | `npm run db:seed`; one mention in ADR 0002 ("unrelated"). | **Do not run on production**: no environment guard; it would add a demo customer, DR and vendor login to the live database (and two fake orders if the orders table were empty). |

---

## 4. Tests

### How they run

- `npm run test:security` (in `server/`) runs `tests/run.js`. It refuses to start unless `DATABASE_URL` points at
  localhost (the tests wipe tables). It runs `prisma db push`, starts the real API on port 5055 with `APP_ENV=test`,
  then runs nine test files one after another, each as its own `node` process. Any failure makes the whole run fail.
- The test files use a tiny home-made `ok(condition, name)` helper, not a test framework. The staging tests use Node's
  built-in `node --test`.
- CI (`.github/workflows/ci.yml`) runs `test:security`, `test:migration` and `test:staging` on every pull request.
  `.github/workflows/e2e-local.yml` runs the browser tests in root `e2e/` (not part of this walkthrough).

### What each file covers

| File | Lines | Covers |
| :--- | :--- | :--- |
| `tests/run.js` | 58 | The runner described above. |
| `tests/fixture.js` | 41 | Wipes the local test database and creates a fixed data set (1 region, 1 category, 2 master products, admin, 2 vendors, 2 customers, 3 listings, 1 order, 2 notifications). Prints the ids as JSON for the test files. |
| `tests/stubnet.js` | 13 | Loaded into a test server to make every outgoing network call throw and get logged. Proves nothing leaves the machine. |
| `tests/drscope.test.js` | 153 | Unit tests of `drScope.js` with a fake database: aliases, caching, fail-closed errors. |
| `tests/security.test.js` | 1121 | The main attack-and-regression suite against the running API, in five blocks: OTP hardening (line 43), push token binding (233), DR district scope (346), staff lifecycle (481), visibility cleanups (840). |
| `tests/smoke.test.js` | 160 | Normal admin, DR and customer flows still work after the security fixes. |
| `tests/pagination.test.js` | 163 | Paging and summary numbers for orders, cloud-sync and users. |
| `tests/appenv.test.js` | 290 | The boot guard: a decision table for `evaluateBoot`, then real server boots against throwaway databases with each marker. |
| `tests/sandbox.test.js` | 283 | Off production, no SMS or push leaves the machine; the outbox records them; the outbox route is 404 in production. |
| `tests/otpschema.test.js` | 284 | `ensureOtpSchema`: retries, then the server refuses to boot. Adds about 45 seconds to the run. |
| `tests/staffschema.test.js` | 315 | `ensureStaffSchema`, booting against a database built from the older schema in `tests/fixtures/schema-pre-pr4.prisma`. |
| `tests/notificationschema.test.js` | 271 | `ensureNotificationSchema` and its one-time backfill, using `tests/fixtures/schema-pre-pr5.prisma`. |
| `tests/fixtures/schema-pre-pr4.prisma`, `schema-pre-pr5.prisma` | 445, 455 | Frozen old copies of the schema. Needed by the two tests above; not dead files. |
| `scripts/migration/test/run.sh` | 166 | dump/restore refusals and secrecy (no URL or password is ever printed). |
| `scripts/staging/test/*` | | Anonymiser, refresh refusals, a full dry-run refresh, the seed's refusal rules, and a check that the marker is only read from the catalog. |

Not covered by any test here: `subcategories.js`, `smsService.js`'s real gateway path (only the sandbox path),
root `api/*.js`.

---

## 5. Refactor notes (verified findings only)

Proof method for "nothing references it": `git grep -nI -- <name>` across the whole repo, excluding lock files. For
exports: a word search for the export name across `server/src`, `server/scripts`, `server/tests`, root `scripts/`
and `e2e/`.

### A. Files nothing references

| File | Evidence | Verdict |
| :--- | :--- | :--- |
| `server/scripts/clearAllVendors.js` | Zero matches for `clearAllVendors`. Last changed 17 Oct 2026. | **Safe to delete.** A no-guard "delete all vendors" script is a liability, not an asset. |
| `server/scripts/fixExistingVendorProductRegions.js` | Zero matches. Uses `priceFactor`, which is not in `schema.prisma`. | **Safe to delete.** One-off fix, already stale, harmful if re-run. |
| `server/scripts/migrate_banners.js` | Zero matches. `Banner` is in the schema; same starter banners at `index.js` line 486. | **Safe to delete.** Finished one-off. |
| `server/scratch_seed_coupons.js` | Zero matches. Same coupons at `index.js` line 469. | **Safe to delete.** Finished one-off ("scratch" in the name). |
| `server/scripts/testAddressSave.js` | Zero matches. | **Safe to delete.** Ad-hoc debugging; writes into whatever database is configured. |
| `server/scripts/testPostAddressApi.js` | Zero matches; requires `node-fetch`, which appears nowhere else in the repo (not installed). | **Safe to delete.** Cannot run. |
| `server/scripts/testSecurity.js` | Zero matches. Uses OTP `123456` / `admin123`; replaced by `tests/security.test.js`. | **Safe to delete.** |
| `server/scripts/testSms.js` | Only matches are its own usage text. Calls `sendRealSMSOTP` without `enforceBoot`, so it always takes the sandbox branch (`smsService.js` lines 24-27). | **Ask owner.** It no longer sends anything. Delete it, or rewrite it if a real gateway test is still wanted. |
| `server/scripts/setAdminPassword.js` | Only matches are its own usage text. | **Keep, ask owner.** Orphaned but it is the only way to set the admin password. Worth documenting, and adding the `checkNewPassword` rule. |
| `server/Procfile` | Zero matches for `Procfile`. The Dockerfile has its own start command. `docs/MIGRATION-VPS.md` says Railway (which reads a Procfile) stays stopped but not deleted for a while after the move. | **Ask owner.** Delete once Railway is gone for good. |
| `server/src/seed.js` | Wired only through `npm run db:seed`; not used by tests, CI or E2E (those use `tests/fixture.js` and `seed-test-accounts.js`). | **Ask owner.** If kept, it needs the same "refuse on production" guard the staging seed has. |

### B. Exports that nothing outside their own file uses

| Export | Evidence | Verdict |
| :--- | :--- | :--- |
| `appEnv.APP_ENVS` | No match outside `appEnv.js`. | Safe to un-export (keep the constant). |
| `drScope.DISTRICT_ALIASES` | No match outside `drScope.js`. Note the comment says the DR dashboard has "the same" table, so a second copy lives in the frontend. | Safe to un-export. |
| `otp.otpPepper`, `otp.plaintextCompatOpen` | No match outside `otp.js`. | Safe to un-export. |
| `subcategories.DEFAULT_SUBCATEGORIES`, `subcategories.inferSubCategoryName` | No match outside `subcategories.js`. | Safe to un-export. |
| `pushService.initFirebase`, `dispatchFcm`, `getTokenForVendor`, `getTokenForCustomer`; `outbox.MAX`; `staff.DUMMY_PASSWORD_HASH`; `appEnv.evaluateBoot`; `drScope.canonicalDistrict` | Used only inside their file and by tests. | Keep: exported on purpose so tests can reach them. |
| `staff.PASSWORD_DENY_LIST` | Used by `scripts/staff-phone-report.js`. | Keep. |

### C. Data model

| Finding | Evidence | Verdict |
| :--- | :--- | :--- |
| `ProductImage` model is never read or written by the server. | No `productImage` / `product_images` match in `server/src`. Only test fixtures and `anonymise.sql` mention the table. | **Ask owner.** The table may hold rows in production; removing the model must not drop the table by accident. |
| `VendorFcmToken` has a Prisma model but `pushService.js` uses raw SQL for it; `customer_fcm_tokens` has no model at all. | One Prisma use (`index.js` line 2740); everything else is raw SQL in `pushService.js`. | Keep for now. A later, separate step could add a `CustomerFcmToken` model and use Prisma for both. Not a pure rename, so not part of a behaviour-preserving pass. |
| `ProductMaster.vendorProducts` actually holds `ProductImage[]`. | `schema.prisma`, model ProductMaster. | Keep (unused, and renaming changes the generated client). Fix together with the ProductImage decision. |

### D. Duplication

| Finding | Where | Verdict |
| :--- | :--- | :--- |
| The same "check, try, retry with delays, then throw" boot loop is written three times. | `otp.js` 158-192, `staff.js` 187-221, `notifications.js` 26-56. The one-line error formatter `oneLine` is also defined in `staff.js` 184 and `notifications.js` 24 and inlined twice in `otp.js`. | Keep behaviour, extract one shared helper. Each loop has its own test file, so the change is well protected. |
| Vendor and customer token code are near copies. | `pushService.js`: `saveToken`/`removeToken`/`getTokenForVendor` versus the three customer functions; the two `send...PushNotification` functions build almost the same message. | Refactor candidate, medium risk: the vendor side has extra file storage and id cross-linking. Do after the simple deletions. |
| Vendor tokens are stored in three places (memory, JSON file, database). | `pushService.js` 135-400. The file comment still says "survive Railway restarts". | **Ask owner.** The database alone is enough on Coolify, but removing the file changes behaviour when the database is briefly down. |
| The gateway request code exists twice. | `smsService.js` 57-103 and `api/sms.js` 37-73. | Keep: they are deployed to two different platforms (API server and Vercel) and cannot share a file easily. |
| "Last 10 digits of a phone" is re-implemented. | `otp.normalizePhone` (15), `drScope.js` (29, 58), `smsService.js` (20), `pushService.phoneVariants` (123), `auth.js` (137-138), `scripts/testSms.js`. | Low-risk cleanup: use `normalizePhone` from `otp.js` where the logic is identical. `phoneVariants` and `auth.js` differ slightly; leave them. |
| Starter coupons and banners exist in `index.js` and again in two one-off scripts. | See section A. | Resolved by deleting the scripts. |

### E. Stale or misleading items (small, but worth an issue each)

| Finding | Evidence | Verdict |
| :--- | :--- | :--- |
| A temporary compatibility path is past its removal date. | `otp.js` line 64: "TEMPORARY (remove after 2026-11-15)": plain-text OTP rows are still accepted for 15 minutes after each boot. Today is 18 Dec 2026. | **Ask owner**, then remove `plaintextCompatOpen` and that branch. This is a deliberate behaviour change, so it needs its own issue and the OTP tests updated. |
| Token lifetime does not match the docs. | `auth.js` line 35: 15 days for everyone. `docs/architecture.md` says 30 days for customers, 7 for staff. | Ask owner which is intended; fix the doc or the code. |
| `.env.example` describes SMS variable priority backwards. | Comment says `SMS_*` are fallbacks; `smsService.js` 29-38 reads `SMS_*` first. | Fix the comment. |
| `auth.js` loads `.env` files as a side effect of being imported. | `auth.js` lines 5-8. | Keep for now; moving it changes load order. Note for the `index.js` refactor. |
| `pushService.getPrisma()` can open a second database connection. | `pushService.js` 67-76. `index.js` calls `setPrismaClient` at line 54, so in the running server this fallback is not reached. | Keep; candidate to remove once tests are confirmed not to rely on it. |
| HTTPS certificate checking is turned off for the SMS gateway. | `smsService.js` line 10, `api/sms.js` line 5 (`rejectUnauthorized: false`). | **Ask owner.** Security matter, not a refactor; file a separate issue. |
| Boot-guard bypass switches exist. | `appEnv.js` line 16: `ALLOW_UNMARKED_DB=true` or `SKIP_DB_MARKER=true` skips the marker check for production/staging. Neither is in `.env.example`. | Ask owner whether both are still needed after the Coolify move; document or remove. |

### Suggested order (lowest risk first)

1. Delete the seven "safe to delete" files in section A (no code depends on them; CI stays green by definition).
2. Un-export the six unused exports in section B.
3. Extract the shared boot-retry helper (section D, first row), relying on the three schema test files.
4. Owner decisions: `testSms.js`, `Procfile`, `seed.js`, `ProductImage`, the overdue OTP compatibility path.
5. Larger `pushService.js` consolidation last, as its own issue.
