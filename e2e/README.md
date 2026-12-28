# E2E (Playwright)

Chromium only, one worker, serial. Specs run in file order and share one run id (`e2e/.state/`).

## Run locally

```bash
docker run -d --name bc-e2e-pg -p 127.0.0.1:5436:5432 -e POSTGRES_PASSWORD=DUMMYPASS -e POSTGRES_DB=buildcity_e2e postgres:17
npm ci && npm ci --prefix server
npx playwright install chromium
npm run e2e                  # DB marker -> schema -> seed -> API (APP_ENV=test) -> vite build + preview -> Playwright
npm run e2e -- --grep auth   # extra args go to Playwright
E2E_SKIP_BUILD=1 npm run e2e # reuse e2e/.build
npm run e2e:guard            # guard unit tests, including "stub says production -> 0 tests run"
```

`DATABASE_URL` defaults to the container above and must be a localhost database. `npm run e2e` reads its
`buildcity.env` marker first and refuses `production` or `staging` (an ssh tunnel to a real DB) before any
`prisma db push`, then marks the DB `test`. The seeded accounts use fake local passwords unless
`E2E_VENDOR_PASSWORD`, `E2E_DR_PASSWORD`, `E2E_ADMIN_PASSWORD` are set. Report: `npx playwright show-report e2e/report`.

## Isolation guard

`e2e/global-setup.mjs` runs before any test. It sends one `GET /api/v1/env` to `E2E_BASE_URL` (and to
`E2E_API_URL` when it differs) and aborts the whole run, with 0 tests executed, unless `env` and `db` are both
`staging` or `test`. It also refuses a prod host (`www.buildcity.in`, `buildcity.in`, `api.buildcity.cloud`,
`buildcity-web-part-2.vercel.app`) without any request. The browser context additionally aborts every request to
those hosts. Do not weaken either.

| Variable | Meaning |
|---|---|
| `E2E_BASE_URL` | web origin under test (required) |
| `E2E_API_URL` | API origin, only if it differs from the web origin |
| `STAGING_OTP` | test-number OTP, default `654321` |

## Specs

1. `01-customer-auth`: register and log in as `10000` + 5 digits from the run id with the fixed OTP.
2. `02-browse-cart-cod`: home, category, `E2E Test Cement 50kg`, cart, checkout with a new address in `E2E Varanasi`, COD; the order id goes to the shared state.
3. `03-vendor-accepts`: vendor `1000000001` signs in with the partner user agent, accepts the order (Processing); the outbox holds the customer push.
4. `04-dr-delivers-returns`: DR `1000000002` sends it out, marks it delivered and records a 1-item return.
5. `05-wallet`: wallet card and passbook equal the `/api/v1/wallet` ledger, cashback entry when the settings call for it, order delivered with the return.
6. `06-tmt-by-thickness`: a per-kg TMT brand is added through the API, the vendor sets rates, a bulk step and delivery in the app, the DR approves, the customer orders 700 kg in two thicknesses (₹600 delivery) and then 1,000 kg (2% off, free delivery), and the vendor sees the thicknesses and totals.
7. `07-cart-while-loading`: the server's cart is held back; a product added, its quantity changed and the product removed meanwhile all survive, on screen and on the server.
8. `08-bulk-packs`: cement with bulk rates on shows its lowest price per bag and can only be bought in packs, and a single bag left in the cart is flagged; the customer orders a pack of 5 and plain binding wire; the order holds 5 bags at the pack price.
9. `09-tmt-mart`: nothing shows while the mart is off; on a phone the customer opens TMT Mart from the landing page and orders 519.8 kg of two brands as one order; on a computer a click on a rate adds it to the load; a load that is over stock or from another district says so and can be fixed; two brands are compared side by side and the guide turns bars into kg.
10. `10-admin-categories-header`: in admin > Categories the title and both buttons stay inside the header card on phones from 320 px, 'Add category' opens and closes the form, and on a computer they share one row.
11. `11-booking-and-wallet-truth`: on a phone a service booking says it is not sent until the customer sends it on WhatsApp, before and after WhatsApp is opened; Profile shows the balance the server returns, not the sum of the latest 50 transactions.

Later specs say what they cover in their first lines. `29-assistant` starts a stand-in for the AI service on
`E2E_ASSISTANT_PORT` (default 5059, set by `scripts/e2e-local.mjs`), so no key is needed.

CI: `.github/workflows/e2e-local.yml` (check `e2e-local`). Trace is kept on failure only; the HTML report is an
artifact for 7 days (staging/test data only).
