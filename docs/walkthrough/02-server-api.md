# Walkthrough 02: the server API (`server/src/index.js`)

One file, 5630 lines, holds the whole Express API: start-up, security, every route, and most business logic.
Line numbers below refer to the file as it stands today. "Prisma model" means a database table.

Words used:

- **Admin / DR / Vendor / Customer**: the four roles. DR = District Representative.
- **requireAuth**: the request must carry a valid login token. **requireRole(...)**: the token's role must be in the list. **optionalAuth**: a token is read if present, but not required. **requireSelfOrAdmin**: the caller must be the user named in the URL, or an admin. All four live in `server/src/middleware/auth.js`.
- **Public**: no login needed.
- **DR scope**: a DR may only touch shops, listings, orders and returns of their own district(s).

---

## 1. Map of the file, top to bottom

| Lines | Section | What it does |
| :--- | :--- | :--- |
| 1-48 | Imports and constants | Loads `.env`, Express, Prisma and the helper modules (`otp.js`, `staff.js`, `drScope.js`, `appEnv.js`, `outbox.js`, `subcategories.js`, `notifications.js`). Defines the fixed staging OTP `654321` and the test-phone pattern `10000xxxxx`. |
| 50-87 | App set-up | Creates the Express app and the Prisma client, hands Prisma to the push service, turns on compression, security headers, CORS (allowed origins from `ALLOWED_ORIGINS` plus the Android app shells), JSON bodies. Line 87: a global rule that removes any field named `password` from every JSON response. |
| 89-123 | Error helpers | `ClientError`, `sendServerError`, `sendStaffError`, `SAFE_USER_SELECT`. |
| 125-232 | Pagination and order-list helpers | `getPageParams`, `findPage`, `listOrders`, `sendOrderList`, `orderRegionWhere`, `computeOrdersSummary`. |
| 234-285 | Scope helpers | `resolveOwnVendor`, `resolveCallerDrRegionIds`, `drCanManageVendor`, `cleanDeviceToken`, `findVendorByExactId`, `ordersInRegionsWhere`. |
| 287-306 | Cache-clearing middleware | After any write request (POST/PUT/PATCH/DELETE) finishes, the whole in-memory cache is cleared, except for per-user paths (auth, cart, addresses, notifications, reviews, users, FCM tokens). |
| 308-356 | Rate limiters | OTP request: 5 per phone per hour and 30 per IP per hour. OTP verify: 10 per phone per 15 min. Partner login: 10 failed tries per IP+phone per 15 min. |
| 358-381 | In-memory cache | `getCached`, `setCached`, `invalidateCache`. A simple `Map` with expiry times. |
| 383-466 | Health, environment, diagnostics | `/health`, `/api/v1/env`, staging outbox, `/db-check`, optional keep-alive ping. |
| 468-512 | Built-in fallback data | A hard-coded coupon list and banner list, used only when the database table is empty or a DB write fails. |
| 514-577 | Public storefront catalog | `GET /public-catalog`. |
| 579-737 | Staff dashboard sync | `GET /cloud-sync`. |
| 739-857 | Partner password login | `POST /auth/vendor/login` (admin, DR and vendor all use it). |
| 859-984 | Coupons | List, create, edit, delete. |
| 986-1136 | Banners | List, create, edit, delete. |
| 1138-1200 | Wallet settings | Defaults and `getActiveWalletSettings`. |
| 1202-1273 | Wallet settings routes | Read (public) and update (admin). |
| 1275-1294 | `getRealtimeWalletBalance` | Recomputes a wallet balance from the ledger. |
| 1296-1559 | Admin wallet tools | Wallet users search, referral network, wallet history, manual adjust. |
| 1561-1573 | `generateUniqueReferralCode` | Makes codes like `BC7K4M`. |
| 1575-1686 | Customer wallet | Own wallet + passbook, referral-code check. |
| 1688-1808 | `handleOrderDeliveredRewards` | Cashback and referral commission when an order is delivered. |
| 1810-2006 | Customer OTP login | Request OTP, verify OTP (also creates the customer account). |
| 2008-2321 | Users, cart, profile | `/users/me`, cart, preferred region, profile, admin user list/create/delete. |
| 2323-2364 | Staff edit helpers | `parseStaffStatus`, `parseResetPassword`, `checkStaffPhoneChange`, `updateLinkedStaffUser`. |
| 2366-2495 | DR management | List, create, edit, soft-delete DRs. |
| 2497-2757 | Vendor management | List, create, edit, status, soft-delete vendors. |
| 2759-2915 | Vendor self-service auth | Self-registration and forgot-password (both OTP-verified). |
| 2917-3101 | Master product catalog | List, create, edit, delete. |
| 3103-3427 | Vendor listings | List, create, edit, approve/reject. |
| 3429-3660 | Categories and subcategories | CRUD plus a backfill tool. |
| 3662-3799 | Regions (districts) | CRUD. |
| 3801-3869 | Order query shapes | `STAFF_ORDER_INCLUDE`, `CUSTOMER_ORDER_INCLUDE`, `withVendorNames`, `customerOrdersWhere`. |
| 3871-4022 | Order lists | All orders, summary, my orders, a user's orders, a vendor's orders. |
| 4024-4202 | Order status change | Rules for moving an order between statuses, stock restore on cancel, rewards on delivery, customer notification. |
| 4204-4668 | Returns desk | Search an order, list returns, process a return. |
| 4670-4899 | Addresses | List, add, edit, delete. |
| 4901-5273 | Checkout | `POST /orders/checkout`: the order-placing engine. |
| 5275-5340 | Vendor push tokens | Register / remove a vendor phone for push notifications. |
| 5342-5403 | Reviews | List and post product reviews. |
| 5405-5568 | Notifications | In-app notifications and customer push tokens. |
| 5570-5585 | 404 and final error handler | Unknown `/api` routes return JSON 404; bad JSON returns 400. |
| 5587-5630 | Boot and shutdown | Checks the environment matches the database (`enforceBoot`), makes sure OTP / staff / notification schema pieces exist, backfills subcategories, then starts listening. On SIGTERM/SIGINT it finishes in-flight requests, disconnects, exits (10 s hard limit). |

---

## 2. Every route

All paths start with `/api/v1` unless shown in full.

### 2.1 Health and diagnostics (383-466)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/health` and `/api/v1/health` (406) | Public | Says "ok" if the database answers, else 503. | raw `SELECT 1` | Result cached 5 s and shared between simultaneous callers (386-405) so a flood of probes cannot exhaust DB connections. |
| GET `/env` (416) | Public | Returns which environment this is (production/staging). | none | From `appEnv.js`. |
| GET `/_staging/outbox` (421) | Admin, never in production | Shows SMS/push messages that were captured instead of sent. | via `outbox.js` | Returns 404 in production. |
| GET `/db-check` (424) | Admin | Reports whether DB URL, JWT secret and SMS keys are set, and the user count. | User | Shows only the DB host name, not the password. |

Lines 458-466: if `KEEP_ALIVE_URL` is set the server pings its own `/health` every 8 minutes (for free hosts that sleep).

### 2.2 Storefront catalog and staff sync (514-737)

**GET `/public-catalog` (515)**. Public. One call that returns everything the shop front needs: categories (with subcategories), regions, listings, coupons, master products, banners.
Models: Category, SubCategory, Region, VendorProduct, Vendor, ProductMaster, Coupon, Banner.
- Only listings that are APPROVED, active, and whose shop is neither suspended nor deleted (532).
- Cached in memory for 15 minutes (570); any catalog write clears it.
- Coupons: active DB coupons; the built-in list is used only when the coupons table is completely empty (565). Banners: DB banners, or the built-in list when the table is empty (552).
- Each sub-query has `.catch(() => [])`, so a failing table yields an empty list instead of an error.

**GET `/cloud-sync` (590)**. Admin, DR, Vendor. One call that loads a dashboard.
Models: DR, Vendor, ProductMaster, Category, Region, Order, OrderItem, VendorProduct, Coupon, Banner, User.
- Vendor: only own shop and own listings. DR: only own DR record, own district's shops and listings. Admin: everything.
- Orders, order totals, coupons, banners and the user list are sent to **admin only** (609, 646, 682-683, 693). DR and vendor dashboards fetch orders through the order routes instead.
- Admin orders: the newest 50 plus every still-open older order (`includeOpen`), so pending work is never hidden on page 2 (646-660).
- Cached 15 s per role / shop / DR (615, 731).

### 2.3 Login and account creation

**POST `/auth/vendor/login` (740)**. Public, rate-limited. Despite the name this is the password login for **admin, DR and vendor**.
Models: User, DR, Vendor.
- Finds the user by 10-digit phone; falls back to the phone as typed, then to a legacy DR/vendor row with that phone (754-761).
- The decision (admin / DR / vendor / refuse) is made by `decidePartnerLogin` in `staff.js`. Every failure returns the same generic 401 so an attacker cannot tell which part was wrong (776-780).
- Only an ACTIVE DR row or an APPROVED vendor row counts (765, 769).
- Vendor login may also register the phone's push token in the background (839-846).

**POST `/auth/otp/request` (1813)**. Public, two rate limiters. Sends a login OTP by SMS.
Models: User, OTPVerification.
- Outside production only test numbers `10000xxxxx` are allowed and the OTP is always `654321` (1826, 1845). In production the OTP is a secure random 6-digit number.
- `planOtpRequest` (in `otp.js`) decides the reply; staff phones are not sent a customer OTP.
- If an OTP was created in the last 15 seconds, no second SMS is sent (1848-1858).
- Old OTPs for the phone are deleted and the new one stored **hashed**, in one transaction, before replying (1862-1867). The SMS itself is sent in the background (1874).

**POST `/auth/otp/verify` (1885)**. Public, rate-limited. Checks the OTP and logs the customer in, creating the account on first login.
Models: OTPVerification, User.
- An attempt is counted atomically **before** comparing, so parallel guesses cannot exceed the cap (1906-1910).
- The OTP is single-use: only the request that deletes the row wins (1920-1921).
- Disabled accounts get the same answer as a wrong code (1932). Staff accounts are refused with a "use Partner Login" message (1937).
- New customer: gets a referral code; if a valid referral code was supplied, `referredBy` is set to the **referrer's user id** (1969-1990).

**POST `/auth/vendor/register` (2760)**. Public. A shop applies to join.
Models: Region, User, Vendor, OTPVerification, AuditLog.
- Password strength is checked before the OTP so a weak password does not burn the OTP (2771).
- OTP check here is a simpler, non-atomic version (2799-2812); the OTP row is deleted only once the vendor is saved (2835).
- The vendor is created with status PENDING and commission rate 10 (2828-2830); an admin must approve.
- An existing customer with the same phone is converted to a vendor automatically (`confirmConvert: true`, 2791).

**POST `/auth/vendor/forgot-password` (2852)**. Public. Sets a new staff password after OTP proof.
Models: OTPVerification, User, Vendor, DR, AuditLog.
- Updates the password on the User and on any linked Vendor/DR rows, and bumps `tokenVersion` so all old sessions are logged out (2893-2908).

### 2.4 Coupons (859-984) and banners (986-1136)

| Route | Who | What it does | Models |
| :--- | :--- | :--- | :--- |
| GET `/coupons` (860) | Public | Active coupons. | Coupon |
| POST `/coupons` (869) | Admin | Create a coupon. Defaults: ₹100 off, min order ₹1000, expiry 2026-12-31. | Coupon |
| PATCH `/coupons/:id` (911) | Admin | Edit; `:id` may be the id or the code. | Coupon |
| DELETE `/coupons/:id` (963) | Admin | Delete by id or code. Always answers success. | Coupon |
| GET `/banners` (987) | Public | Banners; `?activeOnly=true` filters. Cached 15 min. | Banner |
| POST `/banners` (1015) | Admin | Create. | Banner |
| PATCH `/banners/:id` (1059) | Admin | Edit; if the id is a built-in one (`b-1`...) it is first copied into the DB (1082-1095). | Banner |
| DELETE `/banners/:id` (1123) | Admin | Delete. | Banner |

Non-obvious: every write also updates the in-memory fallback list, and **if the DB write fails the change is kept only in memory** and still answered as success (893-908, 943-958, 1041-1056, 1106-1120). Such a change vanishes on the next restart.

### 2.5 Wallet and rewards (1138-1808)

Settings live in one `AppSetting` row with id `wallet_config`. Defaults (1142-1160): cashback 2% (min order ₹5000, cap ₹500), referrer 2% (cap ₹1000), referee ₹50, wallet use up to 10% and ₹500, free delivery from ₹2000.

| Route | Who | What it does | Models |
| :--- | :--- | :--- | :--- |
| GET `/settings/wallet` (1203) | Public | Current wallet settings. | AppSetting |
| PUT `/admin/wallet-settings` (1214) | Admin | Update settings. Cashback type and referral type are forced to PERCENTAGE (1236, 1240). If the DB save fails the new values still apply in memory (1258-1266). | AppSetting |
| GET `/admin/wallet-users` (1297) | Admin | Search customers by phone / name / referral code; 50 max, each with last 5 transactions. | User, WalletTransaction |
| GET `/admin/referral-network/:userId` (1350) | Admin | Who referred this customer, whom they referred, and commission earned. | User, Order, WalletTransaction |
| GET `/admin/wallet-history/:userId` (1476) | Admin | Last 100 wallet transactions. | User, WalletTransaction |
| POST `/admin/wallet-adjust` (1517) | Admin | Manual credit or debit, with an `ADMIN_ADJUST` ledger entry. Balance cannot go below 0 (1533). | User, WalletTransaction |
| GET `/wallet` (1576) | Customer only | Own balance, referral code, settings, last 50 transactions. Creates a referral code if missing. | User, WalletTransaction, AppSetting |
| POST `/wallet/validate-code` (1658) | Public | Is this referral code real? Returns the referrer's name. | User, AppSetting |

**`getRealtimeWalletBalance` (1276)**: the balance shown to a customer is the **sum of all COMPLETED ledger entries**, never below 0, and the `walletBalance` column is overwritten with that figure each time. The ledger is the source of truth.

**`handleOrderDeliveredRewards` (1689)**. Called when an order first reaches DELIVERED or COMPLETED. **DO-NOT-CHANGE (rules.md 2.1).**
- Net materials = order total − delivery fee (1705). Delivery never earns cashback.
- Qualifies if the raw items subtotal **or** the net materials amount reaches `minOrderForCashback` (1713).
- Cashback = net materials × cashback % , capped at `maxCashbackCap`, rounded to a whole rupee (1724-1730). Credited to the customer's wallet, logged as `ORDER_CASHBACK`, and stored on `order.cashbackEarned`, all in one transaction (1733-1751).
- Referral commission = net materials × referrer %, capped, rounded to 2 decimals (1773-1779). Credited to the referrer on **every** qualifying order of the referred customer (not only the first), logged as `REFERRAL_BONUS` (1784-1798).
- Paid once per order: it first looks for an existing ledger entry for that order (1717, 1760).
- It never throws: any error is only logged (1805-1807), so an order can be delivered without its cashback and nobody is told.

### 2.6 Users, cart, profile (2008-2321)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/users/me` (2009) | Any login | Returns the caller's profile and a **fresh token**. | User, DR, Vendor, WalletTransaction | 401 "session expired" if the account is disabled, its role changed, the DR is not ACTIVE, or the vendor is not APPROVED (2018-2024, 2041, 2080). Customers get a ledger-computed wallet balance (2112). |
| GET `/cart` (2125) | Any login | Reads the saved cart (a JSON column on the user). | User | Errors return an empty cart, not an error. |
| PUT `/cart` (2138) | Any login | Saves the cart. | User | Cart content is stored as sent; prices are re-checked at checkout. |
| PATCH `/users/preferred-region` (2158) | Any login | Saves the chosen district. | User | |
| GET `/users/by-phone/:phone` (2182) | Self or admin | Profile by phone. | User | |
| PUT `/users/profile` (2194) | Any login | Update own name / email / district. | User | Always the logged-in account, never a phone from the body. |
| GET `/users` (2225) | Admin | All users with addresses and last 3 orders. Paginated with `?limit=&cursor=`; without them returns a plain array capped at 500. | User, Address, Order | |
| POST `/users` (2260) | Admin | Create a bare user row. | User | No password is set, so a staff role created here cannot log in. |
| DELETE `/users/:id` (2285) | Admin | **Hard delete** of a customer and their orders, returns, items, addresses, notifications, wallet entries, audit logs, OTPs. | Order, OrderReturn, OrderItem, Address, Notification, WalletTransaction, AuditLog, OTPVerification, User | Admin accounts cannot be deleted. One transaction. |

### 2.7 DR and vendor management (2323-2757)

Staff rows are **soft-deleted**: `disabledAt` is set, the row and its history stay.

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/drs` (2366) | Admin, DR | Admin: all active DRs. DR: only their own record. | DR, Region, User | |
| POST `/drs` (2383) | Admin | Create a DR with a login. | Region, User, DR, AuditLog | If the region id is invalid it silently uses the first region, or creates "Varanasi" (2394-2406). An existing customer with that phone is converted only with `confirmConvert` (2408). |
| PATCH `/drs/:id` (2428) | Admin | Edit name / phone / password / region / status. | DR, User, AuditLog | A status change logs the DR out everywhere (`tokenVersion` +1, 2362). |
| DELETE `/drs/:id` (2475) | Admin | Soft delete; login disabled or reverted to customer. | DR, User, AuditLog | Safe to call twice. |
| GET `/vendors` (2498) | Admin, DR | Shops (DR: own district only). | Vendor, Region, User | |
| POST `/vendors` (2516) | Admin, DR | Create a shop with a login. Default commission 10, status APPROVED. | Region, User, Vendor, AuditLog | DR may only add in own district (2544-2549). Admin with an unknown district name **creates a new region** (2552-2563). |
| PATCH and PUT `/vendors/:id` (2678-2679) | Admin, DR | Edit a shop (same handler for both verbs). | Vendor, User, VendorProduct, AuditLog | See below. |
| PATCH `/vendors/:id/status` (2682) | Admin, DR | Approve / suspend / set pending. | same | |
| DELETE `/vendors/:id` (2713) | Admin, DR | Soft delete: status SUSPENDED, all listings deactivated, push tokens removed, login retired. | Vendor, VendorProduct, VendorFcmToken, User, AuditLog | |

`updateVendorTx` (2603): one transaction that updates the shop, mirrors name/phone/password onto its login, **hides all listings when the shop is SUSPENDED and re-shows approved listings when it becomes APPROVED** (2610-2614), and writes audit entries.

`commissionRate` is stored on the vendor (2585, 2659, 2828) but **no code in this file ever uses it in a calculation**.

### 2.8 Master products and vendor listings (2917-3427)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/master-products` (2918) | Public | The reference catalog. Cached 15 min. | ProductMaster, Category, SubCategory | |
| POST `/master-products` (2938) | Admin | Add a reference product. Defaults: price 100, brand "Generic". | ProductMaster, Category, SubCategory | No category given: uses the first category (2943-2946); crashes into a 500 if there are no categories. |
| PATCH `/master-products/:id` (2982) | Admin | Edit; then copies name/brand/category/unit/image/description to **every vendor listing** of that product (3028-3050). | ProductMaster, VendorProduct | Vendor prices and stock are never touched. Pack sizes are merged per listing, one update per listing (3053-3077). |
| DELETE `/master-products/:id` (3091) | Admin | Deletes the product **and all vendor listings of it**. | VendorProduct, ProductMaster | Errors are swallowed; always answers success. |
| GET `/vendor/listings` (3104) | Public (token optional) | **All** listings, any status. A DR with `?mine=1` gets only their district. | VendorProduct, Vendor, Region, ProductMaster | No filter on approval or active state, unlike `/public-catalog`. |
| POST `/vendor/listings` (3138) | Vendor, DR, Admin | Put a master product on sale in a shop. | ProductMaster, Vendor, Region, VendorProduct, User | Vendor: own shop only, listing goes to PENDING_REVIEW and inactive. Admin/DR: auto-approved (3236, 3284-3286). Default stock 100, default price = suggested price, default MRP = price × 1.2 (3237-3238, 3259). May create a region or move the shop to another region (3207-3233). |
| PATCH `/vendor/listings/:id` (3306) | Vendor, DR, Admin | Change price, stock, MRP, packs, active flag. | VendorProduct | A vendor cannot approve their own listing and can only activate an approved one (3338-3348). |
| PATCH `/vendor/listings/:id/status` (3388) | Admin, DR | Approve / reject a listing. | VendorProduct | Missing `approvalStatus` resets to PENDING_REVIEW (3413). |

### 2.9 Categories, subcategories, regions (3429-3799)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/categories` (3430) | Public | Categories with subcategories. Cached 15 min. | Category, SubCategory | |
| POST `/categories` (3568) | Admin | Create; returns the existing one if the name already exists. | Category | |
| PATCH `/categories/:id` (3590) | Admin | Edit; `:id` may be an id or a name. | Category | |
| DELETE `/categories/:id` (3621) | Admin | Delete; **also deletes every master product in the category** (3645). | ProductMaster, Category | Unknown id answers success. |
| GET `/subcategories` (3451) | Public | List, optional `?categoryId=`. | SubCategory, Category | |
| POST `/subcategories` (3470) | Admin | Create (or return existing). | Category, SubCategory | |
| PATCH `/subcategories/:id` (3498) | Admin | Rename / toggle; a rename is copied to master products and listings (3514-3525). | SubCategory, ProductMaster, VendorProduct | |
| DELETE `/subcategories/:id` (3533) | Admin | Delete; products and listings are unlinked first. | same | |
| POST `/subcategories/backfill` (3558) | Admin | Re-runs the subcategory repair that also runs at boot. | via `subcategories.js` | |
| GET `/regions` (3662) | Public | Districts. Cached 15 min. | Region | |
| POST `/regions` (3679) | Admin | Create (or return existing). Default delivery charge ₹49. | Region | |
| PATCH `/regions/:id` (3703) | Admin | Edit; a rename is copied to listings (3730-3745). | Region, VendorProduct | `baseDeliveryCharge` here is what checkout charges. |
| DELETE `/regions/:id` (3754) | Admin | Delete; DRs and vendors of that region are left with no region. | DR, Vendor, Region | |

### 2.10 Orders (3801-4202)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/orders` (3872) | Admin, DR | All orders, optional `?regionId=` (one or several ids). DR is always limited to own district. | Order, OrderItem, Vendor, VendorProduct, User, Address, Region | Paginated with `?limit=&cursor=&includeOpen=1`; old clients get a plain array capped at 500. |
| GET `/orders/summary` (3891) | Any login | Exact totals for the caller's scope. | Order, OrderItem | Admin/DR revenue = sum of `totalAmount` of delivered orders; vendor revenue = sum of their own item totals on delivered orders (214-217). |
| GET `/orders/me` (3913) | Any login | Orders the caller placed. | Order + includes | Matches on `customerId` only, never on phone (3864-3869). |
| GET `/orders/user/:userId` (3925) | Self or admin | A customer's orders; admin may pass a phone instead of an id. | User, Order | |
| GET `/orders/vendor/:vendorId` (3948) | Vendor, DR, Admin | A shop's orders, showing only that shop's items. | Vendor, Order, OrderItem | A vendor always gets their own shop whatever id is sent. Adds `vendorItemsTotal` and `isPartialOrder` (3991-4016). |
| PATCH `/orders/:id/status` (4044) | Vendor, DR, Admin | Move an order to a new status. | Order, OrderItem, VendorProduct, Notification (+ wallet via rewards) | See below. |

**Status change rules (4024-4146). DO-NOT-CHANGE (rules.md state machine, 2.1, 3.2).**
- COMPLETED is locked forever (4061). Only DR/admin may set COMPLETED (4069).
- A vendor may only change an order whose items are **all** from their shop (4076-4087). A DR only orders in their district (4090-4098).
- CANCELLED is final. DELIVERED may only go to COMPLETED (`orderStatusChangeError`, 4029). Before delivery any step may move forward or back.
- On CANCELLED every item's quantity is added back to the listing's stock, in the same transaction as the status change (4114-4139). Old orders without a listing id are matched by shop + product name.
- First arrival at DELIVERED or COMPLETED triggers `handleOrderDeliveredRewards` in the background (4142-4146).
- The customer gets an in-app notification and a push message for every change (4149-4193); failures there are only logged.

### 2.11 Returns desk (4204-4668)

| Route | Who | What it does | Models |
| :--- | :--- | :--- | :--- |
| GET `/returns/search?q=` (4209) | DR, Admin | Find an order by id, last characters of the order number, customer phone or name. Up to 30 results, each with money figures and how much was already returned. | Order (+ includes), OrderReturn, WalletTransaction |
| GET `/returns` (4344) | DR, Admin | Last 100 processed returns (DR: own district). | OrderReturn, Order, Address |
| POST `/returns` (4393) | DR, Admin | Process a full or partial return. | Order, OrderReturn, VendorProduct, User, WalletTransaction |

**POST `/returns` step by step. DO-NOT-CHANGE (rules.md 1.1-1.3, 2.3, 3.3).**
1. DR district check (4409-4417).
2. Everything runs in one transaction that first **locks the order row** (`SELECT ... FOR UPDATE`, 4422), so two returns filed at the same moment cannot both pass.
3. Only DELIVERED or COMPLETED orders (4436).
4. Adds up what earlier returns already took back: quantities, cashback already deducted, discount share already used (4441-4454).
5. Validates each line: quantity must be a number, fractions round down, and total returned can never exceed what was ordered (4457-4487). Same item on two lines is summed first.
6. Returned material value M = quantity × price at purchase (4489-4491). Delivery fee is never refunded.
7. Share of checkout discounts (wallet + coupon) that belongs to the returned goods: proportional to the returned value; on the **final** return it takes whatever is left so the parts always add up exactly (4522-4543).
8. Wallet used on those goods (W) is worked out the same way (4545-4556) and **credited back to the wallet** (4624-4638).
9. Cashback on those goods (C): proportional, or the remainder on the final return; the DR may type a custom amount but never more than the cashback left on the order (4561-4583).
10. Net cash = M − discount share − C − optional return delivery deduction (4558, 4591-4594). With no coupon this is rules.md's `M − W − C`.
11. Writes the `OrderReturn` row, restores stock (4619-4621), credits the wallet.

Things to know:
- Amounts here are rounded to **paise** (`roundPaise`, 4391), while rules.md 1.2 says whole rupees. See Refactor notes.
- `deliveryFeeDeduct` (4593) is an extra deduction that rules.md does not describe.
- The wallet credit is logged with type `ADMIN_ADJUST` and a description starting "Return Wallet Refund". Step 8 on a later return **finds earlier credits by that description text** (4548). Changing the wording would break the maths.
- The order's status is **not** changed by a return. rules.md lists a `RETURNED` status, but it does not exist in this file or in the database enum.

### 2.12 Addresses (4670-4899)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| GET `/addresses/me` (4725) | Any login | Own addresses. | Address, Region | Duplicates (same street+city+pincode) are hidden and exactly one is marked default (4688-4717). Errors return an empty list. |
| GET `/addresses/user/:userId` (4726), GET `/addresses/:userId` (4727) | Self or admin | Same handler. | same | Two URL shapes for the same thing. |
| POST `/addresses` (4729) | Any login | Add an address; if the same street+city exists it is updated instead (4789-4810). | User, Region, Address | Also replaces a placeholder profile name ("Customer 1234") with the address name (4740-4756). Region is found by city name, else the first region, else created (4758-4772). |
| PUT `/addresses/:id` (4836) | Owner or admin | Edit. | Address | |
| DELETE `/addresses/:id` (4879) | Owner or admin | Delete. | Address | |

### 2.13 Checkout (4901-5273)

**POST `/orders/checkout`**. Any login. Models: User, Order, OrderItem, Region, VendorProduct, Vendor, Address, Coupon, AppSetting, WalletTransaction.
**DO-NOT-CHANGE (rules.md 2.2, 3.1, 5.3): the money and stock lines below.**

1. **Never trusts the client for money.** Prices, discount and delivery fee sent by the app are ignored (4903).
2. The order belongs to the logged-in user (4914-4921). Max 100 lines (4909).
3. **Idempotency (4923-4937):** the app sends a unique key per checkout. If orders with that key already exist they are returned again (`isDuplicate: true`) instead of creating new ones. A split checkout stores `key` on the first order and `key__v2`, `key__v3`... on the rest. A simultaneous duplicate is caught by the database's unique rule and answered 409 (5208-5214).
4. District: from `regionId`, else `districtName`, else the first item's shop district (4946-4953, 5018-5021). Regions are cached 5 minutes.
5. Loads the live listings (approved, active, shop not suspended) by id, **or by product name if the id does not match** (4959-4974, 4989-4992).
6. Validates every line before writing anything: whole quantity 1-10000, product available, price > 0. The price used is the **current listing price** (4980-5015).
7. Saves or reuses the delivery address (5026-5066).
8. Delivery fee = the district's `baseDeliveryCharge`, or ₹49 if none (5069). Free when the cart's material subtotal reaches `freeDeliveryMinAmount` (5101-5103).
9. **Coupon (5073-5094):** looked up server-side (`findCheckoutCoupon`); must be active, not expired, and the subtotal must reach its minimum. An invalid coupon **rejects the order** rather than silently dropping the discount. Discount is a flat rupee amount.
10. **Wallet (5105-5116):** allowed amount = min(flat cap, floor(subtotal × percent ÷ 100), floor(balance)), using the ledger-computed balance. This is rules.md 2.2.
11. **One order per vendor (5122-5176).** A cart with items from three shops becomes three orders. The coupon and the wallet discount are applied to the **first** order only. Each order's total = its items + delivery fee − discount − wallet, rounded to a whole rupee (5132). Note: the delivery fee is added to **each** split order (5132, 5139).
12. **Stock (5178-5184):** each listing is reduced by min(stock on hand, quantity ordered), only if that much is still there.
13. Wallet debit: balance reduced and an `ORDER_REDEMPTION` ledger entry written (5186-5202).
14. Orders, items, stock changes and wallet debit commit in **one transaction** (5206).
15. Replies at once, then sends a push notification to each vendor in the background (5248-5269).

### 2.14 Push tokens, reviews, notifications (5275-5568)

| Route | Who | What it does | Models | Notes |
| :--- | :--- | :--- | :--- | :--- |
| POST `/vendor/fcm-token` (5276) | Vendor, DR, Admin | Link a phone to a shop for order alerts. | Vendor (+ push tables via `pushService.js`) | A vendor can only link to their own shop; a DR only to shops in their district. |
| DELETE `/vendor/fcm-token` (5339), POST `/vendor/fcm-token/deregister` (5340) | Token optional | Unlink a device (same handler). | same | Anyone holding the device token may unlink that device; unlinking by shop needs the right login. |
| GET `/reviews` (5343) | Public | Reviews, optional `?productId=`. | Review | |
| POST `/reviews` (5359) | Customer login | Post a review (rating 1-5, max 2000 chars). Staff roles are refused. | Review, User | It does not check that the customer bought the product. |
| GET `/notifications/me` (5406) | Any login | Own notifications plus broadcasts (latest 60). | Notification, User | Admin sees only the broadcasts they sent. |
| GET `/notifications` (5429) | Admin | Latest 60, optional `?userId=`. | Notification, User | |
| POST `/notifications` (5454) | Admin | Send to one user, or broadcast when no `userId`. | User, Notification | A broadcast is one row stored against the sending admin with `isBroadcast: true`. |
| PATCH `/notifications/:id/read` (5489) | Any login | Mark one read (own only, admin any). | Notification | |
| PATCH `/notifications/read-all` (5502) | Any login | Mark all own read. | Notification | |
| POST `/notifications/device-token` (5518) | Any login | Link this phone to the logged-in customer for push. | via `pushService.js` | |
| POST `/notifications/device-token/deregister` (5532) | Token optional | Unlink on logout. | via `pushService.js` | |
| DELETE `/notifications` (5550) | Any login | Delete all own notifications. | Notification | |
| DELETE `/notifications/:id` (5560) | Admin | Delete one. | Notification | |

---

## 3. Shared helpers defined in this file

| Helper (line) | What it does | Used by |
| :--- | :--- | :--- |
| `ClientError` (90) | An error whose message is safe to show the user. | Checkout, returns. |
| `sendServerError` (98) | Turns any error into a safe reply: ClientError → its status; duplicate → 409; missing → 404; DR-scope failure → 503; anything else → generic 500 (real error only in the log). | 74 places, almost every route. |
| `sendStaffError` (117) | Same, plus the fixed staff error bodies and "phone in use". | DR, vendor, register, forgot-password routes. |
| `SAFE_USER_SELECT` (123) | The only user fields exposed with orders: id, name, phone, email, role. | Order includes, status update, notifications. |
| `getPageParams` (138), `findPage` (146) | Read `?limit=&cursor=` and fetch one newest-first page. | `listOrders`, `/users`, cloud-sync, `/orders`, `/orders/vendor`. |
| `listOrders` (161), `sendOrderList` (190) | List orders either paginated or as the old capped array, optionally adding all still-open orders. | All five order-list routes, cloud-sync. |
| `orderRegionWhere` (197) | Filter "orders of this district" from a `?regionId=` value. | `/orders`, `/orders/summary`. |
| `computeOrdersSummary` (210) | Counts by status and revenue. | `/orders/summary`, cloud-sync. |
| `resolveOwnVendor` (238) | The live, APPROVED shop that belongs to the logged-in vendor. | cloud-sync, listings create/edit, order summary, vendor orders, status update, FCM routes. |
| `resolveCallerDrRegionIds` (252) | The region ids a DR covers (from `drScope.js`). Fails closed: a DB error gives 503, never a wider view. | 12 call sites: cloud-sync, vendors, listings, orders, returns. |
| `drCanManageVendor` (255) | Is this shop in the DR's district? | Vendor status/delete, listings, vendor orders, FCM routes. |
| `cleanDeviceToken` (265) | Validates a push token string. | Login, FCM routes, customer device-token routes. |
| `findVendorByExactId` (272) | Shop by exact id or user id. | FCM register / remove. |
| `ordersInRegionsWhere` (278) | Filter "orders delivered into, or sold by a shop in, these regions". | cloud-sync, orders, status update, returns. |
| `listingsInRegionsWhere` (580) | Filter "listings of these regions". | cloud-sync, `/vendor/listings`. |
| `getCached` / `setCached` / `invalidateCache` (360-381) | The in-memory cache. `invalidateCache()` with no argument also clears the DR-region cache. | Catalog, banners, master products, categories, regions, checkout regions, cloud-sync; cleared by the middleware at 299 and 18 explicit calls. |
| `checkDbHealth` (389) | Cached DB ping. | `/health`. |
| `findCheckoutCoupon` (476) | Coupon from DB, or the built-in list only while the table is empty. | Checkout. |
| `getActiveWalletSettings` (1166) | Reads (or creates) the wallet settings row; falls back to the last known values. | Wallet routes, rewards, checkout. |
| `getRealtimeWalletBalance` (1276) | Ledger-summed balance; also rewrites the balance column. | `/wallet`, `/users/me`, checkout. |
| `generateUniqueReferralCode` (1562) | "BC" + 4 characters, retried 5 times. | `/wallet`, OTP verify, `/users/me`. |
| `handleOrderDeliveredRewards` (1689) | Cashback + referral commission. | Order status update only. |
| `parseStaffStatus` (2329), `parseResetPassword` (2336), `checkStaffPhoneChange` (2343), `updateLinkedStaffUser` (2357) | Validation and login-sync for staff edits. | DR edit, vendor create/edit/status. |
| `updateVendorTx` (2603) | The vendor edit transaction. | Vendor edit, vendor status. |
| `STAFF_ORDER_INCLUDE` (3802), `CUSTOMER_ORDER_INCLUDE` (3821) | Which related data comes with an order (staff also get shop region and address region). | Order lists, cloud-sync, returns, checkout duplicate reply. |
| `withVendorNames` (3840) | Adds `vendorName` and one clean image URL to each order item. | Order lists, cloud-sync, returns search. |
| `customerOrdersWhere` / `NO_ORDERS_WHERE` (3866-3869) | "Orders this customer placed", or nothing. | `/orders/me`, `/orders/user`, `/orders/summary`. |
| `orderStatusChangeError` (4029) | The allowed status moves. | Order status update. |
| `parseReturnQty` (4383), `roundPaise` (4391) | Return quantity parsing; 2-decimal rounding. | `POST /returns`. |
| `handleUpdateVendor` (2624), `handleGetAddresses` (4671), `handleRemoveFcmToken` (5309) | Handlers shared by two or three URLs. | As named. |

Every imported name and every helper above is used at least once (checked by counting occurrences); there is no completely unused function in this file.

---

## 4. Refactor notes (verified in the code)

### 4.1 DO-NOT-CHANGE zones (formulas from `docs/rules.md`)

Move these as whole blocks only; do not edit a line inside them.

| Lines | What | Rule |
| :--- | :--- | :--- |
| 1689-1808 | `handleOrderDeliveredRewards` (cashback, referral commission) | 2.1 |
| 4024-4041, 4060-4146 | Status rules, COMPLETED lock, stock restore on cancel, reward trigger | State machine, 3.2, 4 |
| 4285-4334 | Return search money figures | 1.3 |
| 4383-4391, 4419-4656 | Return quantities, discount/wallet/cashback shares, net cash, stock restore, wallet credit | 1.1-1.3, 2.3, 3.3 |
| 5068-5069, 5096-5116 | Delivery fee, free-delivery threshold, wallet redemption limit | 2.2, 5.3 |
| 5118-5214 | Order split, totals, stock decrement, wallet debit, the transaction | 3.1 |
| 1276-1294 | Ledger-based wallet balance | 2.x (feeds 2.2) |

### 4.2 Places where code and `docs/rules.md` disagree (owner decision needed; do not "fix" during the refactor)

1. **Stock shortage does not reject the order.** Rule 3.1 says an order is rejected if stock is lower than the quantity. The code reduces stock by `min(stock, quantity)` (5180) and accepts the order; the result of the guarded update (5182) is never checked.
2. **Returns use paise, not whole rupees.** Rule 1.2 says `Math.round` to whole rupees. `roundPaise` (4391) keeps 2 decimals for every return amount. Referral commission is also 2 decimals (1779), while cashback is whole rupees (1730).
3. **No `RETURNED` status.** The rules table lists it; `ORDER_STATUSES` (4024) and the Prisma enum do not have it, and `POST /returns` never changes the order status.
4. **Extra deductions in the return formula.** Coupon discount share (4540-4543) and an optional return delivery deduction (4593-4594) are subtracted too; rules.md only describes `M − W − C`.
5. **Delivery fee is charged on every split order** (5132, 5139): a cart from 3 shops pays the fee 3 times. Rule 5.3 does not say either way.
6. **Referee reward is never paid.** `refereeReward` (₹50 default) is stored, editable and shown to the user (`/wallet/validate-code` returns it as `rewardAmount`, 1681), but no code credits it. Only the referrer's `REFERRAL_BONUS` is ever written.
7. **Free-delivery default is inconsistent:** ₹2000 at 1159, 1645 and 5101, but ₹25000 at 1193.

### 4.3 Duplicated blocks

| Duplicate | Where |
| :--- | :--- |
| DR profile block vs vendor profile block in `/users/me` (same shape, different model) | 2027-2063 and 2066-2102 |
| OTP check in vendor register vs forgot-password (identical; and weaker than the atomic one at 1895-1924) | 2795-2812 and 2863-2880 |
| "Find region by id, then by name, then first/create" | 2394-2406, 2530-2567, 2775-2789, 3191-3218, 4758-4776 |
| "Find by id, else by id-or-phone / id-or-name" (the first lookup is redundant: the second already includes the id) | DR 2433-2436, 2478-2481; vendor 2629-2634, 2687-2694, 2718-2728; category 3595-3600, 3628-3638; region 3708-3713, 3761-3771 |
| Coupon field block built twice (DB path and memory fallback) | 878-886 and 896-904; 926-932 and 948-954 |
| Banner field block built twice | 1025-1032 and 1044-1051 |
| "Is this order in the DR's district?" | 4090-4098 and 4409-4417 |
| "What did earlier returns take back" + cashback lookup + materials subtotal | 4288-4314 and 4441-4454, 4531-4534, 4561-4567 |
| Order include written inline, identical to `CUSTOMER_ORDER_INCLUDE` (3821-3838) | 5157-5174 |
| DR list query and vendor list query | 629-633 and 2371-2376; 634-638 and 2503-2508 |
| Listing-with-shop include | 531-545, 663-679, 3110-3129 |
| Category-with-subcategories query and the subcategory flatten step | 525-528, 640, 3438-3441; 556-558 and 710-712 |
| User select written inline instead of `SAFE_USER_SELECT` | 631, 636, 2373, 2505 |
| "Check cache, set X-Cache header, store" pattern | 516-521, 990-995, 2920-2924, 3432-3436, 3664-3668 |
| Vendor creation data block (admin add vs self-register) | 2575-2593 and 2818-2838 |
| customPacks normalising (create vs edit, slightly different rules) | 3263-3283 and 3356-3369 |

### 4.4 Dead or unreachable code

- `if (dr || user)` at 2043 and `if (vendor || user)` at 2082 are always true (the line above each already returned when the row is missing). The `dr ? ... : null`, `user || dr?.user || {}` and `|| dr?.userId || ...` fallbacks inside them can never be taken.
- 3398-3402: after `findUnique({ id })` finds nothing, `findFirst({ id })` asks the same question again.
- 4183: `previousOrder.customer?.phone` and `previousOrder.address?.phone` are always undefined, because `previousOrder` is loaded with items only (4051-4054).
- FLAT cashback branch (1727-1729) and FLAT referral branch (1776-1778): the only writer of these settings forces PERCENTAGE (1236, 1240), so these run only if someone edits the database by hand.
- 5420-5422 and 5444-5446: "remove duplicates by id" on rows whose ids are already unique.
- 1424: the referral network also looks for ledger type `REFERRAL`, which nothing writes.
- Manual password stripping (`const { password, ...safe } = x`) at 633, 638, 826, 2044, 2083, 2116, 2173, 2186, 2217, 2244-2247, 2376, 2508 repeats what the global rule at line 87 and `stripPasswords` already do. Harmless but noise.
- 18 explicit `invalidateCache()` calls inside routes (1037 ... 5245) repeat what the middleware at 299-306 does after every such request. The explicit ones run slightly earlier (before the reply), so remove only with care.

### 4.5 Inconsistent patterns

- **Error handling:** most routes use `try { } catch { sendServerError }`. Coupon and banner writes (869-984, 1015-1136) instead validate outside any `try` and fall back to memory. A non-string `code` or `imageUrl` there throws outside a `try`; with Express 4 that request never gets an answer.
- **Silent failures:** about 150 `.catch(() => null / [])` calls hide DB errors. Some are deliberate (catalog), some hide real problems (`/master-products` delete 3094-3095, `/cart` 2127, address default reset 4782).
- **"Success" on failure:** coupon delete (983), master product delete (3097), category/region delete of an unknown id (3641, 3774), `/notifications/:id/read` (5496).
- **Regions created as a side effect** of adding a DR, a vendor, a listing or an address (2401, 2553, 3208, 4767). A typo in a district name makes a new district.
- **Wallet ledger types are overloaded:** return refunds are stored as `ADMIN_ADJUST` and recognised later by description text (4548, 4633-4635). The checkout wallet debit has no `orderId` (5193-5199), so it cannot be tied to its order.
- **Wallet adjust is read-then-write** (1531-1539) and clamps the balance at 0 while the ledger records the full debit; other wallet writes use atomic `increment`/`decrement`.
- **`referredBy` holds a user id** (1977, 1990), but the referral network also treats it as a code (1377, 1396). Rewards (1786) assume an id.
- **Late `require`s:** `pushService` is required at 54 and again inside 8 handlers (842, 2747, 4180, 5253, 5298, 5332, 5522, 5541); `smsService` is required mid-file at 1810.
- **Use before definition:** cloud-sync (649, 653) uses `STAFF_ORDER_INCLUDE` and `withVendorNames`, which are defined 3000 lines later (3802, 3840). It works only because the route runs after the whole file has loaded. This matters when splitting.
- **Mixed language and stale labels** in comments (Hindi/English; "Supabase"; numbered section headers 1-13 that no longer match the order of the file).
- **Public listing endpoint** `/vendor/listings` (3104) returns unapproved and inactive listings to anyone; `/public-catalog` filters them. Worth an issue, not a refactor change.
- **Checkout product match by name** (4966, 4991): if the id is not found, the first listing with the same name is used, which may belong to a different shop.

### 4.6 Proposed split into modules

Constraints found in the code:
- `server/src/index.js` must stay the entry point: `package.json` and seven test files start the server with `node src/index.js`.
- Four pieces of shared state need exactly one owner module: `memoryCache` (359), `couponsList` (468), `bannersList` (484), `cachedWalletSettings` (1163).
- Route order must be kept where two patterns overlap: `/addresses/me` (4725) must stay before `/addresses/:userId` (4727).
- The cache-clearing middleware (299) and the JSON `password` replacer (87) must be installed before any router.

| New file | Lines that move | Contents |
| :--- | :--- | :--- |
| `src/index.js` (stays, about 120 lines) | 1-87, 5570-5630 | Imports, app set-up, mounting the routers, 404/error handler, boot, shutdown. |
| `src/lib/prisma.js` | 9, 52-56 | The single Prisma client. |
| `src/lib/errors.js` | 89-121 | `ClientError`, `sendServerError`, `sendStaffError`. |
| `src/lib/pagination.js` | 123-156 | Page constants, `getPageParams`, `findPage`. |
| `src/lib/cache.js` | 287-306, 358-381 | Cache and the clearing middleware. |
| `src/lib/rateLimiters.js` | 308-356 | The four limiters. |
| `src/lib/scope.js` | 234-285, 579-582 | Vendor / DR scope helpers. |
| `src/lib/orderQueries.js` | 133-135, 158-232, 3801-3869 | Order list helpers, includes, `withVendorNames`. |
| `src/services/wallet.js` | 1138-1200, 1275-1294, 1561-1573, 1688-1808 | Settings, balance, referral code, rewards (DO-NOT-CHANGE block moves intact). |
| `src/routes/system.js` | 383-466 | Health, env, outbox, db-check, keep-alive. |
| `src/routes/sync.js` | 514-577, 584-737 | `/public-catalog`, `/cloud-sync`. |
| `src/routes/auth.js` | 739-857, 1810-2006, 2759-2915 | Partner login, OTP request/verify, vendor register, forgot-password. |
| `src/routes/coupons.js` | 468-482, 859-984 | Coupons + fallback list + `findCheckoutCoupon`. |
| `src/routes/banners.js` | 484-512, 986-1136 | Banners + fallback list. |
| `src/routes/wallet.js` | 1202-1273, 1296-1559, 1575-1686 | Wallet settings and wallet routes. |
| `src/routes/users.js` | 2008-2321 | `/users/*`, `/cart`. |
| `src/routes/staff.js` | 2323-2757 | DR and vendor management + their helpers. |
| `src/routes/products.js` | 2917-3427 | Master products and vendor listings. |
| `src/routes/taxonomy.js` | 3429-3799 | Categories, subcategories, regions. |
| `src/routes/orders.js` | 3871-4202 | Order lists and status change (DO-NOT-CHANGE block intact). |
| `src/routes/checkout.js` | 4901-5273 | Checkout (DO-NOT-CHANGE block intact). |
| `src/routes/returns.js` | 4204-4668 | Returns desk (DO-NOT-CHANGE block intact). |
| `src/routes/addresses.js` | 4670-4899 | Addresses. |
| `src/routes/push.js` | 5275-5340 | Vendor FCM tokens. |
| `src/routes/reviews.js` | 5342-5403 | Reviews. |
| `src/routes/notifications.js` | 5405-5568 | Notifications and customer device tokens. |

Suggested order of work, safest first: (1) move `lib/` helpers with no behaviour change; (2) move small leaf routers (reviews, notifications, addresses, push, taxonomy); (3) wallet service and routes; (4) staff, products, auth, sync; (5) orders, returns, checkout last, as pure cut-and-paste. Run `npm run test:security` in `server/` after each step. Only after the split is green should the duplicates in 4.3 be merged, one at a time.
