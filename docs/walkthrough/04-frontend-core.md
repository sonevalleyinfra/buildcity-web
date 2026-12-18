# 04 - Frontend core

Scope: everything in the web app that is not a page. `index.html`, `vite.config.js`, `src/main.jsx`, `src/App.jsx`, `src/routes/`, `src/layouts/`, `src/config/`, `src/context/`, `src/utils/`, `src/data/`, `src/components/`. There is no `src/hooks/` folder.

Line numbers refer to the files as they are on the current branch. "Consumers" were found with grep over `src/`.

How the facts here were checked: the small files and five of the eight contexts were read in full. `AdminContext.jsx`, `NotificationContext.jsx`, `pushNotifications.js`, `orderAlertSound.js`, `productPacks.js`, the data files and the components were read by outline (function list, API calls, storage keys) plus the specific ranges quoted. Where a function body was not read line by line, the table says only what its name and its API call show.

---

## 1. How the app boots

### 1.1 The chain

| Step | File and lines | What happens |
| :--- | :--- | :--- |
| 1 | `index.html` 1-27 | Static page: icons, title, SEO and social tags (5-18), Inter font (19-21), an empty `<div id="root">` (24), and one script tag that loads `/src/main.jsx` (25). |
| 2 | `vite.config.js` 8-35 | Build settings. Works out the build target, production or staging (line 9, logic lives in `scripts/bc-target.mjs`). Refuses to build if `VITE_API_URL` or `VITE_BACKEND_DIRECT_URL` point at the other target's hosts (11-14). Bakes the target into the code as `__BC_TARGET__` (22). In local dev, forwards `/api` calls to the backend, default `http://localhost:5000` (15-19, 24-33). |
| 3 | `src/main.jsx` 1-19 | Only inside the Android app (10-13): asks for a push-notification device token and starts the over-the-air updater. Then draws `<App />` into `#root` (15-19). |
| 4 | `src/App.jsx` 184-317 | Wraps the whole app in the providers (section 2) and declares every route. |

### 1.2 Provider nesting (`App.jsx` 192-314)

Outer to inner. An inner provider can use an outer one, never the reverse.

```
ErrorBoundary            crash screen for any render error
  SplashScreen           Android app only, 1.2 s
  AlertProvider          popup dialogs
    AuthProvider         who is logged in
      RegionProvider     chosen district
        CartProvider     uses Auth + Region
          OrderProvider  uses Auth
            AddressProvider       uses Auth
              NotificationProvider  uses Auth
                AdminProvider       uses Auth; holds the catalog for everyone
                  BrowserRouter -> routes
```

Every provider is mounted for every visitor. That includes `AdminProvider`: despite the name, customers depend on it for the product catalog.

### 1.3 Helper components inside `App.jsx`

| Lines | Name | What it does |
| :--- | :--- | :--- |
| 37-88 | `NativeBackButtonHandler` | Android hardware back button. Order of handling: an open modal (`window.__buildcity_modal_back_handler`, set by the image zoom), then the vendor dashboard's own handler (`window.__buildcity_vendor_back_handler`), then: exit the app on `/`, `/login`, `/vendor/login`, `/vendor/dashboard` (65-67); otherwise go back one screen. |
| 92-104 | `VendorRoot` | Partner build only. Logged-in vendor goes to `/vendor/dashboard`, anyone else to `/login`. |
| 108-122 | `VendorLoginRoute` | `/vendor/login`. The customer Android app is bounced to `/login` (114-116). A logged-in admin, DR or vendor goes to their dashboard. Everyone else sees `<Login forceVendorMode />`. |
| 124-139 | `CatchAll` | Unknown URL: send the user to the home screen for their role. |
| 142-146 | `StorefrontLocationModal` | Shows the "choose your district" popup, except on `/vendor`, `/admin`, `/dr` paths. |
| 148-160 | `ScrollToTop` | Scrolls to top on forward navigation, not on back. |
| 162-175 | `StorefrontMobileNav` | Bottom tab bar, hidden on dashboards, login, register, checkout, and in the partner build. |
| 185-189 | effect in `App` | Partner build: asks for the push device token again (see refactor note R9). |

### 1.4 Routes (`App.jsx` 208-306)

| Lines | Paths | Access |
| :--- | :--- | :--- |
| 209-212 | `/login`, `/vendor/login`, `/register` | Public |
| 215-223 | `/`, `/category/:slug`, `/categories`, `/product/:id`, `/search`, `/cart`, `/services`, `/services/book`, `/services/:serviceId` | Public storefront. In the partner build each of these renders `VendorRoot` instead. |
| 226-236 | `/privacy`, `/privacy-policy`, `/terms`, `/terms-and-conditions`, `/refund`, `/refund-policy`, `/return-and-refund-policy`, `/shipping`, `/shipping-policy`, `/shipping-and-delivery-policy`, `/policy/:policy` | Public legal pages, one component (`LegalPolicyPage`) |
| 239-278 | `/checkout`, `/orders`, `/orders/:id`, `/profile`, `/addresses` | Logged-in customer |
| 280-287 | `/vendor/dashboard` | Vendor |
| 288-295 | `/admin/dashboard` | Admin |
| 296-303 | `/dr/dashboard` | DR |
| 305 | `*` | `CatchAll` |

### 1.5 The gate: `src/routes/ProtectedRoute.jsx` (1-38)

Props: `children`, `role` (optional).

- Not logged in: a vendor route goes to `/vendor/login` (14); any other goes to `/login?redirect=<where you were>` (15-16).
- Logged in with the wrong role: sent to the dashboard for the role they do have (22-35).
- "Vendor" means role is `vendor` OR the user object carries `vendorInfo` or `vendorId` (23).

This is a screen-level convenience only. The real security is the server's role checks.

### 1.6 App modes: customer build vs partner build

One codebase produces two Android apps and one website. `src/config/appMode.js` (1-8) decides the mode:

```
isVendorApp = (VITE_APP_MODE === "vendor")  OR  (browser user-agent contains "BuildCityPartner")
```

`PARTNER_UA_MARKER` ("BuildCityPartner") is also read by `scripts/android.mjs`, which sets that user-agent on the partner app's webview.

What changes when `isVendorApp` is true:

| Where | Effect |
| :--- | :--- |
| `App.jsx` 215-223 | All storefront routes redirect to the vendor dashboard or login |
| `App.jsx` 205, 207 | No district popup, no floating cart bar |
| `App.jsx` 172 | No bottom tab bar |
| `App.jsx` 71, 135 | Fallback destination is `/vendor/dashboard` or `/login` instead of `/` |
| `App.jsx` 185-189 | Extra push-token registration on start |
| `utils/otaUpdater.js` 59 | Updater asks `/api/ota-vendor` instead of `/api/ota-customer` |
| `components/SplashScreen.jsx`, `pages/auth/Login.jsx` | Branding and login form variant |

The website is neither "native" nor "vendor app", so it serves the storefront and also allows partner login at `/vendor/login`.

### 1.7 Where API calls go: `src/config/api.js` (1-20)

| Export | Line | Meaning | Consumers |
| :--- | :--- | :--- | :--- |
| `BACKEND_DIRECT_URL` | 11 | The backend's own address (`api.buildcity.cloud` or `api-staging.buildcity.cloud`), overridable by env var | `authFetch.js` only |
| `WEB_URL` | 12 | The website address (`www.buildcity.in` or `staging.buildcity.in`) | `authFetch.js`, `legalPolicies.js`, `otaUpdater.js` |
| `API_BASE_URL` | 16-20 | Prefix for API calls. Empty in a browser (so calls are relative and go through the website's proxy). `WEB_URL` inside the Android app. `VITE_API_URL` wins if set. | 13 files: all contexts except Auth and Alert, `pushNotifications.js`, and five pages |

### 1.8 The one network function: `src/config/authFetch.js` (1-186)

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `saveToken(token)` | 10-16 | Stores the login token in localStorage key `buildcity_token` | `AuthContext` |
| `getToken()` | 21-40 | Reads the token. Falls back to the token inside the saved user object (`buildcity_auth`) and repairs the main key. | `AuthContext`, `OrderContext`, `pushNotifications.js`, `Checkout.jsx` |
| `clearToken()` | 45-49 | Deletes the token | `AuthContext` |
| `authFetch(path, options)` | 60-186 | See below | 14 files |

`authFetch` step by step:

1. 61-74: build the URL. In a browser, a URL that names the direct backend is rewritten to a relative one so it goes through the proxy.
2. 76-90: add `Authorization: Bearer <token>`; add JSON content type unless the body is a file upload.
3. 92-122: send. If the network itself fails, retry once on the other gateway (proxy to direct, or direct to proxy). If that also fails, throw "Unable to connect to BuildCity servers...".
4. 126-147: on a 401 with a token, not on localhost, retry once straight at the backend. Reason given in the code: a domain redirect can strip the auth header.
5. 150-183: still 401. Only if the server says the session is expired (`invalidSession` or "session expired"), or the call was `/api/v1/users/me`: delete the token and saved user, fire the browser event `buildcity_auth_expired`, and, when on a `/admin`, `/vendor` or `/dr` page, hard-redirect to the login page.

### 1.9 `src/layouts/AuthLayout.jsx` (1-72)

Props: `children` (the form), `footerRight` (a slot bottom-right). Two-column login/register frame: dark brand panel on desktop (14-52), form on the right (55-69). Used by `Login.jsx` and `Register.jsx`.

### 1.10 Browser events the core uses to talk to itself

Contexts do not call each other directly for refreshes; they fire named window events.

| Event | Fired by | Heard by |
| :--- | :--- | :--- |
| `buildcity_auth_expired` | `authFetch.js` 170 | `AuthContext` 39 (logs out) |
| `buildcity_user_preferred_region` | `AuthContext` 96, 262 | `RegionContext` 130 (switches district) |
| `buildcity_orders_updated` | `AuthContext` 422, `OrderContext` 383 and 458, `AdminContext` 2620 | `OrderContext` 246, `NotificationContext` 235, `AdminContext` 1049 |
| `buildcity_order_placed` | `OrderContext` 385 | `OrderContext` 247, `AdminContext` 1050 |
| `buildcity_notifications_updated` | `AuthContext` 421 | `NotificationContext` 234 |
| `buildcity_regions_updated` | `AdminContext` (region changes) | `RegionContext` 120 |
| `buildcity_products_updated`, `buildcity_vendors_updated`, `buildcity_banners_updated` | `AdminContext`, `DrDashboard` | `AdminContext` 1051-1053 |
| `buildcity_coupons_updated` | `AdminContext` | `Cart.jsx` 214 |
| `buildcity_categories_updated` | `AdminContext` | nothing in `src/` |
| `buildcity_cart_cleared` | `CartContext` 311 | nothing in `src/` |

---

## 2. Context providers

A "context" is a shared box of state that any screen can read with a hook (`useAuth()`, `useCart()`, ...).

### 2.1 AuthContext (`src/context/AuthContext.jsx`, 448 lines)

**State**

| State | Lines | Meaning |
| :--- | :--- | :--- |
| `user` | 10-26 | The logged-in user, restored from localStorage `buildcity_auth`. If a saved user has no token, it is wiped (20-22). |
| `loading` | 27 | Starts `false` and is only ever set to `false` (113). It never becomes `true`, so the "loading" branches in `App.jsx` and `ProtectedRoute` never run. |
| `currentOtpToken` | 134 | Token returned when an OTP is requested, also kept in sessionStorage `buildcity_otp_token` |

**On start (30-118):** if a user and token are saved, calls `GET /api/v1/users/me`, merges the fresh profile (name, role, wallet balance, referral code, region) into the saved one, stores the refreshed token, and fires `buildcity_user_preferred_region` if the server knows the user's district.

**Functions**

| Function | Lines | API | What it does |
| :--- | :--- | :--- | :--- |
| `requestOtp(phone, type)` | 136-162 | `POST /api/v1/auth/otp/request` | Sends the SMS code. Error object carries `notRegistered` / `alreadyRegistered`. |
| `verifyOtp({phone, otp, role, name, referralCode})` | 164-298 | `POST /api/v1/auth/otp/verify`, then `PATCH /api/v1/users/preferred-region` | Checks the code and logs the customer in. Blocks staff: by the server's returned role (226-228), by two hard-coded phone numbers (222-223), and by looking the phone up in cached staff lists in localStorage (175-184, 203-215). Picks a display name (242-247). Saves a guest's chosen district to the server (270-282). |
| `vendorLogin({phone, password, fcmToken})` | 349-392 | `POST /api/v1/auth/vendor/login` | Password login for vendor, DR and admin. Strips password fields before saving (379-388). |
| `updateProfile({name, email})` | 300-331 | `PUT /api/v1/users/profile` | Updates locally first, then the server. A server failure is only logged. |
| `logout()` | 394-423 | (via push helpers) | Unregisters push tokens, clears user, token, cached vendor orders and notifications, fires two refresh events. |
| `login({email, password})` | 333-347 | none | A leftover mock: no server call, role guessed from the email text. Not used anywhere (R1). |

**Consumers:** `App.jsx`, `ProtectedRoute`, `Navbar`, `Login`, `Register`, `Home`, `ProductDetail`, `ServiceBooking`, `Cart`, `Checkout`, `Orders`, `Profile`, `Addresses`, the three dashboards, and the Cart, Order, Address, Notification and Admin contexts.

### 2.2 RegionContext (`src/context/RegionContext.jsx`, 191 lines)

**State**

| State | Lines | Meaning |
| :--- | :--- | :--- |
| `regions` | 27-36 | List of districts. Starts from localStorage `buildcity_all_regions`, else four hard-coded districts (9-14). |
| `region` | 38-53 | The chosen district (localStorage `buildcity_region`). Default: Varanasi. |
| `hasExplicitlySelectedLocation` | 17-23 | Whether the visitor has ever picked a district (`buildcity_location_selected`) |
| `isLocationModalOpen` | 25 | Whether the district popup is open |

**Functions**

| Function | Lines | API | What it does |
| :--- | :--- | :--- | :--- |
| `loadDbRegions()` (internal) | 56-110 | `GET /api/v1/regions` | Loads active districts with their `baseDeliveryCharge` (default 49), refreshes the saved choice with live data. Runs on start and on `buildcity_regions_updated`. |
| `setRegion(idOrObject)` | 139-170 | `PATCH /api/v1/users/preferred-region` (if logged in) | Switches district, remembers it, tells the server. |
| `setIsLocationModalOpen` | 25 | none | Opens or closes the popup |

`priceFactor` is always 1 (lines 10-13, 70), so the multiplication in `CartContext` line 219 currently changes nothing.

**Consumers:** `FirstTimeLocationModal`, `RegionPicker`, `Home`, `Categories`, `CategoryListing`, `SearchResults`, `ProductDetail`, `Cart`, `Checkout`, `Addresses`, `CartContext`.

### 2.3 CartContext (`src/context/CartContext.jsx`, 431 lines)

**State**

| State | Lines | Meaning |
| :--- | :--- | :--- |
| `items` | 14 | Cart lines. Saved per user in localStorage `buildcity_cart_<phone or id>`, guests in `buildcity_cart_guest` (50-54). |
| `appliedCoupon` | 19-26 | Coupon in use (`buildcity_applied_coupon`) |
| `lastAddedAt` | 15 | Timestamp of the last add; drives the floating cart bar |

**Background behaviour**

- 57-179: on login, merges three carts (server cart, this user's saved cart, guest cart), keeping the larger quantity for duplicates, then writes the result back with `PUT /api/v1/cart`. Admin, DR and vendor accounts get an empty cart (61-65).
- 182-211: every cart change is saved locally at once and to the server after 1.2 s (`PUT /api/v1/cart`).

**Values and functions**

| Name | Lines | API | What it does |
| :--- | :--- | :--- | :--- |
| `addItem(product, qty)` | 214-242 | none | Adds or increases a line; tags it with the current district |
| `removeItem(id)` | 244-250 | none | Removes a line; clears the coupon when the cart becomes empty |
| `updateQty(id, qty)` | 252-261 | none | Sets quantity (minimum 1) |
| `clearCart()` | 291-312 | `PUT /api/v1/cart` | Empties cart and coupon, fires `buildcity_cart_cleared` |
| `updateCartToCurrentRegion(listings, targetRegion)` | 327-385 | `GET /api/v1/cloud-sync` | After a district switch: re-prices each item from an approved listing in the new district, drops items with no match. Returns `{updatedCount, removedItems}`. Implements rule 5.2 of `docs/rules.md`. |
| `applyCoupon`, `removeCoupon` | 28-44 | none | Set or clear the coupon |
| `count`, `total`, `subtotal`, `mrpTotal` | 387-394 | none | Totals. `subtotal` is the same number as `total`. |
| `couponDiscount` | 418 | none | `appliedCoupon.discountAmount` or 0 |
| `hasRegionMismatch`, `cartRegionName`, `currentRegionName`, `cartRegionId` | 315-324 | none | Whether the cart was filled in a different district from the one now selected |
| `buyNow(product, qty)` | 263-289 | none | Builds a one-item order line without touching the cart. Not used anywhere (R1). |

**Consumers:** `ProductCard`, `FloatingCartBar`, `BottomNav`, `Navbar`, `MobileHeader`, `FirstTimeLocationModal`, `ProductDetail`, `Cart`, `Checkout`.

### 2.4 OrderContext (`src/context/OrderContext.jsx`, 499 lines)

**State**

| State | Lines | Meaning |
| :--- | :--- | :--- |
| `orders` | 18 | Orders for whoever is logged in. Cached in localStorage `buildcity_orders_<role>_<id>`. |
| `ordersCursor`, `hasMoreOrders`, `loadingMoreOrders` | 20-22 | Paging: orders load 50 at a time |
| `ordersSummary` | 23-35 | Server totals for dashboards (cached under `<key>_summary`) |

**Which list is loaded (115-123):** admin and DR get `/api/v1/orders`; a vendor gets `/api/v1/orders/vendor/<vendorId>`; a customer gets `/api/v1/orders/me`.

**Refresh triggers (198-256):** on login or role change, every 5 minutes while the tab is visible, when the tab regains focus, and on the `buildcity_orders_updated` / `buildcity_order_placed` events.

**Functions**

| Function | Lines | API | What it does |
| :--- | :--- | :--- | :--- |
| `fetchOrdersForCurrentRole()` (also exposed as `fetchAllOrders`) | 93-100, 148-196 | `GET <list url>?limit=50&includeOpen=1`, `GET /api/v1/orders/summary` (not for DR) | Loads the first page. Shares one in-flight request between simultaneous callers. Only re-renders when ids, statuses or amounts changed (`areOrdersEqual`, 39-56). |
| `loadMoreOrders()` | 126-146 | same list url with `&cursor=` | Appends the next older page |
| `placeOrder({...})` | 272-399 | `POST /api/v1/orders/checkout` | Sends the whole cart in one request with an idempotency key (295) so a retry cannot create a duplicate. The server returns one order per vendor; a multi-vendor result comes back as `{isMultiVendor: true, orders: [...]}` (392-398). The client sends `totalAmount`, `deliveryFee`, `discountAmount`, `walletDiscount` as given by the checkout page; no money is calculated here. |
| `updateOrderStatus(orderId, newStatus)` | 422-470 | `PATCH /api/v1/orders/:id/status` | Shows the new status at once, puts the old one back and throws if the server refuses or is unreachable |
| `fetchVendorOrdersPage(vendorId, cursor)` | 402-407 | `GET /api/v1/orders/vendor/:id` | One page of a vendor's orders |
| `fetchVendorOrders(vendorId)` | 409-419 | same | First page; on failure filters the orders already in memory |
| `getOrder(id)` | 472 | none | Finds an order in memory |
| `normalizeOrder(ord)` (internal) | 58-83 | none | Fills in district name/id and numeric totals so screens need not guess |

**Consumers:** `Orders`, `OrderDetail`, `Profile`, `Checkout`, `ProductDetail`, `AdminDashboard`, `DrDashboard`, `VendorDashboard`.

### 2.5 AddressContext (`src/context/AddressContext.jsx`, 381 lines)

**State:** `addresses` (10), `isAddressLoading` (11), `isSavingAddress` (12). Saved per user in `buildcity_addresses_<phone or id>`. Guests and staff accounts get an empty list (126-132).

A second key, `buildcity_deleted_addrs_<user>` (28-49), remembers deleted addresses so a slow server response cannot bring one back (filter at 104-107).

| Function | Lines | API | What it does |
| :--- | :--- | :--- | :--- |
| `fetchDbAddresses()` | 79-123 | `GET /api/v1/addresses/me` | Loads saved addresses, drops deleted ones, guarantees exactly one default (`sanitizeAddressList`, 51-76) |
| `addAddress(addr)` | 157-219 | `POST /api/v1/addresses` | Adds with a temporary id, swaps in the server id when it arrives |
| `updateAddress(id, updates)` | 221-285 | `PUT /api/v1/addresses/:id` | Edits; matches by id or by street+city; default address is sorted first |
| `removeAddress(id)` | 287-314 | `DELETE /api/v1/addresses/:id?street=` | Deletes |
| `setDefault(id, targetAddr)` | 316-358 | `PUT /api/v1/addresses/:id` | Marks one address as default |

Server errors in all four write functions are only logged; the screen is not told.

**Consumers:** `Checkout`, `Addresses`. Neither uses `isAddressLoading` or `fetchDbAddresses`.

### 2.6 NotificationContext (`src/context/NotificationContext.jsx`, 534 lines)

**State:** `notifications` (30), `isSending` (31), `isLoadingNotifs` (32), `toastNotif` (33, the pop-up currently on screen). Five localStorage keys per user (20-24): the list, read ids, dismissed ids, toasts already shown, order notifications.

**Background behaviour**

- 169-191: listens on a `BroadcastChannel` so a notification shows in every open tab (customers only).
- 194-244: loads on login, then every 20 seconds while the tab is visible, on focus, and on the two refresh events.
- 247-251: registers the customer's device for push (`initCustomerPushNotifications`).
- 472-527: draws the toast itself (this provider contains UI).

| Function | Lines | API | What it does |
| :--- | :--- | :--- | :--- |
| `fetchDbNotifications(showLoading)` | 87-166 | `GET /api/v1/notifications/me` | Loads, merges with locally stored order notifications, applies read and dismissed marks |
| `addNotification({id, title, message, type, link})` | 254-300 | none | Adds a local notification, shows a toast, broadcasts non-order ones to other tabs |
| `sendBroadcastNotification({title, message, type})` | 303-352 | `POST /api/v1/notifications` | Admin sends an offer or announcement to everyone |
| `markAsRead(id)` | 354-377 | `PATCH /api/v1/notifications/:id/read` | |
| `markAllAsRead()` | 379-403 | `PATCH /api/v1/notifications/read-all` | |
| `removeNotification(id)` | 425-451 | `DELETE /api/v1/notifications/:id` | |
| `clearAllNotifications()` | 405-423 | `DELETE /api/v1/notifications` | |
| `unreadCount` | 453 | none | Number for the bell badge |
| `showToast` (internal) | 55-84 | none | Shows a toast once per notification, plays the chime, hides after 6 s. Never for staff. |

**Consumers:** `NotificationPanel`, `Checkout`, `AdminDashboard`.

### 2.7 AlertContext (`src/context/AlertContext.jsx`, 202 lines)

Replaces the browser's `alert()` and `confirm()` with a styled popup.

**State:** one `config` object (35-46): open or not, title, message, type, button texts, callbacks.

| Function | Lines | What it does |
| :--- | :--- | :--- |
| `showAlert(message, title, type)` or `showAlert({message, title, type, buttonText})` | 48-66 | One-button notice. Accepts both call styles. |
| `showConfirm({title, message, type, confirmText, cancelText, onConfirm, onCancel})` | 68-80 | Two-button question; runs the matching callback |
| `hideAlert()` | 82-84 | Closes the popup. Exposed but no screen calls it. |

The popup markup is lines 111-193. No API calls.

**Consumers:** `FirstTimeLocationModal`, `Cart`, `Checkout`, `Addresses`, `ServiceBooking`, `WalletSettingsTab`, `AdminDashboard`, `DrDashboard`, `VendorDashboard`.

### 2.8 AdminContext (`src/context/AdminContext.jsx`, 2708 lines)

Two jobs in one file:

1. **Catalog for everyone.** Customers and visitors get categories, districts, products, coupons and banners from here.
2. **Back-office data and actions** for admin, DR and vendor.

**Consumers:** `ProductCard`, `Home`, `Categories`, `CategoryListing`, `SearchResults`, `ProductDetail`, `ServiceBooking`, `Cart`, `Checkout`, `Orders`, `Profile`, `AdminDashboard`, `WalletSettingsTab`, `DrDashboard`, `VendorDashboard`.

#### Section table

| Lines | Section | What is there |
| :--- | :--- | :--- |
| 1-6 | Imports | |
| 8-54 | Comparison helpers | `areVendorsEqual`, `areDrsEqual`: decide whether a fresh list differs from the one on screen |
| 56-235 | Storage keys, seed data, loaders | Ten localStorage keys (`buildcity_admin_*`), starter categories (58) and banners (138), and one `loadInitial...` function per list that reads the cache so the first paint is instant |
| 237-281 | Provider state | 15 lists and flags (table below), wallet-settings defaults (258-273), internal refs |
| 283-300 | Recent-edit guard | `markRecentEdit(id, updates)`, `getRecentEdit(id)`: for 6 seconds after a local edit, a background sync may not overwrite it with older server data |
| 303-532 | `fetchPublicCatalog()` | Customer path. `GET /api/v1/public-catalog`; if that fails, six separate calls (329-334): `/categories`, `/regions`, `/vendor/listings`, `/coupons`, `/master-products`, `/banners`. Converts server listings into the product objects the storefront uses (409-503). |
| 535-994 | `fetchCloudData()` | Staff path (admin, DR, vendor with a token); anyone else is handed to `fetchPublicCatalog` (554-561). `GET /api/v1/cloud-sync`, plus `/regions` (807) and `/orders` first page (837, not for vendors). Reformats orders (582-630), users (630-640), coupons (644), banners (655), DRs (666), vendors (692), master products (723), categories (753), sub-categories (777-802), regions (811), listings (861-956). Only one sync runs at a time; a second request is queued (536-540). |
| 996-1003 | `runQueuedSync()` | Runs the queued sync if someone logged in meanwhile |
| 1006-1067 | Sync scheduling | Sync on start and on login change, every 10 minutes while visible, on tab focus, and on five window events, at most once per 5 seconds (`EVENT_SYNC_MIN_INTERVAL_MS`, 186) |
| 1069-1097 | Staff-create helpers | `postStaffCreate` (asks the admin to confirm before converting an existing customer's number into a staff account), `staffRequestError` |
| 1099-1242 | DR actions | `addDr`, `updateDr`, `toggleDrActive`, `removeDr` |
| 1244-1443 | Vendor actions | `addVendor`, `updateVendor`, `setVendorStatus`, `removeVendor` |
| 1445-1469 | Customer action | `removeCustomer` |
| 1471-1574 | Category actions | `addCategory`, `updateCategory`, `removeCategory`, `toggleCategoryActive` |
| 1576-1650 | Sub-category actions | `addSubCategory`, `removeSubCategory`, `backfillSubCategories` |
| 1652-1775 | District actions | `addRegion`, `updateRegion`, `removeRegion`, `toggleRegionActive` |
| 1777-1901 | Coupon actions | `addCoupon`, `updateCoupon`, `toggleCouponActive`, `removeCoupon` |
| 1903-2095 | Banner actions | `setBannerPosition`, `addBanner`, `updateBanner`, `toggleBannerActive`, `removeBanner` |
| 2097-2194 | Wallet admin | `fetchWalletSettings`, `updateWalletSettings`, `fetchWalletUsers`, `adjustUserWallet`, `fetchReferralNetwork`, `fetchWalletHistory` |
| 2196-2359 | Master product actions | `readServerError`, `addMasterProduct`, `updateMasterProduct`, `removeMasterProduct` |
| 2361-2559 | Vendor listing actions | `assignMasterProductToVendor`, `updateVendorProductListing`, `removeVendorProductListing`, `updateListingApprovalStatus` |
| 2561-2581 | Customer paging | `loadMoreUsers` |
| 2583-2597 | `stats` | Dashboard numbers. Revenue comes from the server summary when its basis is `delivered_orders_total`, otherwise from delivered orders in memory. |
| 2599-2630 | `updateOrderStatus` | Same pattern as the one in `OrderContext` |
| 2632-2708 | Provider value, `useAdmin` | The list of everything exposed |

#### State exposed

| State | Line | Meaning |
| :--- | :--- | :--- |
| `drs`, `vendors`, `users` | 241-243 | Staff and customer lists |
| `usersPage`, `loadingMoreUsers` | 246-247 | Paging for the customers tab |
| `orders`, `ordersSummary` | 249, 245 | All orders (first page) and server totals |
| `categories`, `subCategories`, `regions` | 250-252 | Catalog structure |
| `coupons`, `banners` | 253-254 | Promotions |
| `masterProducts` | 255 | The reference product list |
| `products`, `productsLoading` | 256-257 | Vendor listings, i.e. what customers actually buy |
| `walletSettings`, `walletUsers` | 258, 274 | Wallet rules and the wallet users list |
| `stats` | 2586 | Dashboard numbers |

#### Functions and endpoints

All paths start with `/api/v1`.

| Function | Line | Endpoint |
| :--- | :--- | :--- |
| `addDr` | 1099 | `POST /drs` |
| `updateDr`, `toggleDrActive` | 1158, 1202 | `PATCH /drs/:id` |
| `removeDr` | 1227 | `DELETE /drs/:id` |
| `addVendor` | 1244 | `POST /vendors` |
| `updateVendor` | 1312 | `PATCH /vendors/:id` |
| `setVendorStatus` | 1372 | `PATCH /vendors/:id/status` |
| `removeVendor` | 1417 | `DELETE /vendors/:id` |
| `removeCustomer` | 1445 | `DELETE /users/:id` |
| `addCategory` | 1471 | `POST /categories` |
| `updateCategory`, `toggleCategoryActive` | 1498, 1544 | `PATCH /categories/:id` |
| `removeCategory` | 1517 | `DELETE /categories/:id` |
| `addSubCategory` | 1576 | `POST /subcategories` |
| `removeSubCategory` | 1618 | `DELETE /subcategories/:id` |
| `backfillSubCategories` | 1636 | `POST /subcategories/backfill` |
| `addRegion` | 1652 | `POST /regions` |
| `updateRegion`, `toggleRegionActive` | 1699, 1745 | `PATCH /regions/:id` |
| `removeRegion` | 1719 | `DELETE /regions/:id` |
| `addCoupon` | 1777 | `POST /coupons` |
| `updateCoupon`, `toggleCouponActive` | 1826, 1846 | `PATCH /coupons/:id` |
| `removeCoupon` | 1878 | `DELETE /coupons/:id` |
| `addBanner` | 1943 | `POST /banners`, then `PATCH /banners/:id` for reordering (1997) |
| `updateBanner`, `toggleBannerActive`, `setBannerPosition` | 2009, 2046, 1903 | `PATCH /banners/:id` |
| `removeBanner` | 2077 | `DELETE /banners/:id` |
| `fetchWalletSettings` | 2098 | `GET /settings/wallet` |
| `updateWalletSettings` | 2114 | `PUT /admin/wallet-settings` |
| `fetchWalletUsers` | 2135 | `GET /admin/wallet-users?search=` |
| `adjustUserWallet` | 2149 | `POST /admin/wallet-adjust` |
| `fetchReferralNetwork` | 2173 | `GET /admin/referral-network/:userId` |
| `fetchWalletHistory` | 2184 | `GET /admin/wallet-history/:userId` |
| `addMasterProduct` | 2201 | `POST /master-products` |
| `updateMasterProduct` | 2245 | `PATCH /master-products/:id` |
| `removeMasterProduct` | 2340 | `DELETE /master-products/:id` |
| `assignMasterProductToVendor` | 2361 | `POST /vendor/listings` |
| `updateVendorProductListing` | 2449 | `PATCH /vendor/listings/:id` |
| `updateListingApprovalStatus` | 2526 | `PATCH /vendor/listings/:id/status` |
| `removeVendorProductListing` | 2522 | none; only removes the row from memory |
| `loadMoreUsers` | 2562 | `GET /users?limit=100&cursor=` |
| `updateOrderStatus` | 2599 | `PATCH /orders/:id/status` |
| `fetchCloudData` | 535 | see section table |
| `markRecentEdit` | 283 | none |

Customer-facing settings read by the storefront: `walletSettings` and `fetchWalletSettings` are used by `Cart`, `Checkout`, `Profile` and `WalletSettingsTab`. The default numbers at 258-273 are only what shows before the server answers.

---

## 3. Utils, config and data files

`src/config/` is covered in sections 1.6 to 1.8.

### 3.1 `src/utils/`

**`formatId.js` (40 lines)**

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `formatShortId(rawId, prefix)` | 4-17 | Turns a long database id into a short display id such as `#ORD-*ZXFK` (last four characters) | `orderAlertSound.js`, `Orders`, `OrderDetail`, `Checkout`, `AdminDashboard`, `DrCatalogTab`, `DrReturnsTab`, `DrOrdersTab`, `vendor/hooks/useOrderFilters.js` |
| `formatDateTimeIST(date)` | 22-39 | Formats a timestamp in Indian time; returns "Today" for an empty or invalid value | `Orders`, `OrderDetail`, `AdminDashboard`, `DrReturnsTab`, `DrOrdersTab` |

**`orderPagination.js` (25 lines)**

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `ORDERS_PAGE_SIZE` | 3 | 50 | this file only |
| `ordersPageQuery(cursor, extra)` | 7-8 | Builds `?limit=50&includeOpen=1&cursor=...`. `includeOpen=1` makes the first page carry every still-open order. | `OrderContext`, `AdminContext`, `DrDashboard` |
| `readOrdersPage(data)` | 11-14 | Accepts both the paged answer `{orders, nextCursor, hasMore}` and an old plain array | same three |
| `mergeOrderLists(fresh, existing)` | 17-25 | Joins two lists by id (fresh wins), newest first | `OrderContext`, `DrDashboard`, `vendor/hooks/useVendorOrders.js` |

**`priceDisplay.js` (22 lines) and `priceDisplay.test.js` (30 lines, the only test in this area)**

Display only; no order money is calculated here.

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `realMrp(price, mrp)` | 5-9 | Returns the MRP only when it is above the price, else 0 (show none) | `ProductCard`, `Cart`, `SearchResults` |
| `discountPercent(price, mrp)` | 12-16 | Whole-number "% off" | `ProductCard` |
| `countLabel(n, singular, plural)` | 19-22 | "1 product" / "3 products" | `Categories` |

**`productImage.js` (1 line)**

Re-exports `cleanProductImage` from `src/pages/vendor/utils/productImage.js`. That function picks the best image for a product or order line and falls back to a bundled category picture; it also blocks old Unsplash placeholder URLs. Consumers of this re-export: `ProductCard`, `ProductImageSlider`, `CartContext`, `Orders`, `OrderDetail`, `Cart`, `AdminDashboard`, `SearchResults`, `ServiceBooking`, `CategoryListing`, `DrCatalogTab`, `DrApprovalsTab`.

**`categoryAttributes.js` (131 lines)**

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `detectCategoryType(name)` | 4-13 | Maps a category name to one of seven types (cement, paints, steel, tiles, plumbing, aggregates, general) by keyword | this file only |
| `CATEGORY_SPECS` | 15-126 | Per type: brand, type, grade and unit suggestions, default unit, placeholder text, badge colour | this file only |
| `getCategorySpec(name)` | 128-131 | The spec for a category name | `AdminDashboard`, `ProductDetail`, vendor `ProductsTab`, `EditListingSheet`, `CatalogSheet` |

**`productPacks.js` (383 lines)** - pack sizes and steel-diameter pricing. Read by outline.

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `getDefaultPacksForProduct(product)` | 2-227 | Rule-based default bulk packs by category and unit, with pack price, MRP and discount % (205-223) | `vendor/hooks/useListingEditor.js`, `useCatalogOffer.js`, `EditListingSheet` |
| `getStandardPackLabel(unit)` | 230-247 | Label for the single-unit option, e.g. "1 Bag (50 kg)" | this file only (301) |
| `STEEL_DIAMETERS` | 250 | 8, 10, 12, 16, 20 mm | `ProductDetail`, `useListingEditor.js`, `EditListingSheet` |
| `STEEL_DIAMETER_FACTORS` | 252-258 | Weight multiplier per diameter (10mm = 1.0) | this file only |
| `getDiameterPrice(basePrice, targetDia, baseDia)` | 260-265 | `round(price x targetFactor / baseFactor)` | `ProductDetail`, `EditListingSheet` |
| `getDefaultMmRates(basePrice, baseMrp, baseDia)` | 267-279 | Price and MRP for every diameter | `useListingEditor.js` |
| `generateProductPacks(product)` | 283-383 | What the customer's pack selector shows: the vendor's custom packs if any, else the defaults | `ProductDetail` |

**`orderAlertSound.js` (219 lines)** - read by outline.

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `playOrderAlertChime()` | 41-96 | Plays a generated chime | `NotificationContext`, `pushNotifications.js` |
| `triggerOrderVibration()` | 98-109 | Vibrates the phone | `pushNotifications.js` |
| `initNotificationChannel()` | 111-131 | Creates the Android notification channel | this file only |
| `requestOrderNotificationPermission()` | 133-156 | Asks for notification permission | `VendorDashboard` |
| `notifyVendorNewOrder(order)` | 158-219 | Chime, vibration and a local notification for a new order | `vendor/hooks/useVendorOrders.js` |

**`pushNotifications.js` (468 lines)** - Firebase push registration. Read by outline. Uses plain `fetch` with its own headers (11), not `authFetch`.

| Export | Lines | API | Consumers |
| :--- | :--- | :--- | :--- |
| `markFcmTokenSynced(vendorId, token)` | 24-28 | none | `Login` |
| `syncCustomerTokenWithBackend(userId, token, phone)` | 30-45 | `POST /api/v1/notifications/device-token` | this file only |
| `preRegisterDeviceTokenOnBoot()` | 69-118 | none (asks the phone for a token, caches it) | `main.jsx`, `App.jsx` |
| `getDeviceFcmToken(maxWaitMs)` | 120-155 | none | `Login` |
| `initVendorPushNotifications(vendorId, meta)` | 157-306 | `POST /api/v1/vendor/fcm-token` (via internal `syncTokenWithBackend`, 47) | `Login`, `VendorDashboard` |
| `unregisterVendorPushNotifications(vendorId)` | 308-338 | `POST /api/v1/vendor/fcm-token/deregister` | `AuthContext` |
| `initCustomerPushNotifications(userId, meta)` | 340-443 | `POST /api/v1/notifications/device-token` | `NotificationContext` |
| `unregisterCustomerPushNotifications(userId)` | 445-468 | `POST /api/v1/notifications/device-token/deregister` | `AuthContext` |

**`otaUpdater.js` (96 lines)**

| Export | Lines | What it does | Consumers |
| :--- | :--- | :--- | :--- |
| `initOtaUpdates()` | 13-34 | Android only. Tells the updater the current bundle loaded, checks for a new one now and on every app resume. The check (38-96) posts the current version to `/api/ota-vendor` or `/api/ota-customer` and downloads a newer bundle for the next launch. | `main.jsx` |
| `initVendorOtaUpdates` | 36 | A second name for the same function | none |

### 3.2 `src/data/`

**`legalPolicies.js` (270 lines)**

| Export | Lines | What it is | Consumers |
| :--- | :--- | :--- | :--- |
| `COMPANY_CONTACT` | 6-22 | Company name, address, support phone, WhatsApp, grievance officer | `Footer`, `LegalPolicyPage` |
| `POLICIES` | 24-270 | Text of the refund, shipping, privacy and terms pages | `LegalPolicyPage` |

**`subcategoriesData.js` (115 lines)**

| Export | Lines | What it is | Consumers |
| :--- | :--- | :--- | :--- |
| `DEFAULT_SUBCATEGORIES` | 1-18 | Built-in sub-category names per category | `AdminContext`, this file |
| `inferSubCategoryName(categoryName, product)` | 86-105 | Guesses a product's sub-category from keywords in its name, type, grade and description | `AdminContext`, `Categories`, `CategoryListing` |
| `getSubCategoriesForCategory(categoryName, subCategories)` | 107-115 | Sub-categories from the database if any exist, else the built-in ones | `Categories`, `CategoryListing` |

**`servicesData.js` (690 lines)** - content for the construction-services pages.

| Export | Lines | What it is | Consumers |
| :--- | :--- | :--- | :--- |
| `constructionServices` | 1-266 | The services, with per-sq-ft rates with and without material | `ServicesHub`, `ServiceBooking`, `Home` |
| `getServiceById(id)` | 268-270 | Lookup; returns the first service for an unknown id | `ServiceBooking` |
| `varanasiServiceAreas` | 272 | Area list | `ServicesHub`, `ServiceBooking` |
| `varanasiRoadAccessOptions`, `varanasiPlotStatusOptions`, `varanasiAuthorityOptions` | 287, 293, 300 | Form options | `ServiceBooking` |
| `serviceMaterialSpecs` | 306-581 | Material options per service | `ServiceBooking` |
| `PACKAGE_TIER_META` | 583 | The package tiers and their price multipliers | this file only |
| `getServiceTierPackages(service)` | 657-690 | Tier packages for a service: `rate = round(withMaterialRate x multiplier)` | `ServiceBooking` |

**`serviceIcons.jsx` (395 lines)**

Eight drawn logos (`ConstructionLogo`, `ArchitectLogo`, `PaintingLogo`, `ElectricalLogo`, `PlumbingLogo`, `ConcreteLogo`, `FlooringLogo`, `WaterproofingLogo`, lines 4-376), the lookup `SERVICE_LOGOS` (378), and `renderServiceLogo(serviceId, className)` (389). Only `renderServiceLogo` is used from outside: `ServicesHub`, `ServiceBooking`, `Home`.

### 3.3 `src/assets/`

`hero.png`, `react.svg`, `vite.svg`. Nothing in `src/` references this folder.

---

## 4. Shared components

### 4.1 `src/components/`

| Component | Props | Purpose | Used by |
| :--- | :--- | :--- | :--- |
| `BottomNav` (58 lines) | none | Phone bottom tab bar with cart count | `App.jsx` |
| `Button` (21) | `children`, `variant` ("primary" or "outline"), `className`, plus any button attribute | Full-width button | `Login`, `Register`, vendor `ProductsTab`, `EditListingSheet`, `OverviewTab`, `OrdersTab`, `CatalogSheet` |
| `ContactFab` (66) | none | Floating WhatsApp / call button. The phone number is hard-coded (5-6). | `Home` |
| `ErrorBoundary` (63) | `children` | Shows a fallback screen if any screen crashes | `App.jsx` |
| `FilterSidebar` (79) | `brands`, `selectedBrands`, `onToggleBrand`, `selectedPrice`, `onSelectPrice`, `onClear` | Brand and price-range filters. Price ranges are fixed (1-6 of the body). | `CategoryListing` |
| `FirstTimeLocationModal` (232) | none | "Choose your district" popup. On a switch it calls `setRegion`, then `updateCartToCurrentRegion`, then tells the customer what was re-priced or removed (63-90). | `App.jsx` |
| `FloatingCartBar` (75) | none | "View cart" bar that slides up after an add | `App.jsx` |
| `Footer` (142) | none | Site footer with policy links and contact | `Home`, `Categories`, `CategoryListing`, `ServicesHub`, `ServiceBooking`, `Profile` |
| `LoadMoreButton` (26) | `hasMore`, `loading`, `onClick`, `label`, `shown`, `total` | "Load older orders" button | `Orders`, `AdminDashboard`, `DrOrdersTab`, vendor `OrdersTab` |
| `Logo` (53) | `variant` ("dark"/"light"), `size`, `iconOnly`, `hideSubtitle` | Brand logo | `Footer`, `Navbar`, `AuthLayout`, `Home`, `LegalPolicyPage`, `AdminShell`, `DrShell`, `VendorShell` |
| `Navbar` (176) | none | Desktop top bar: logo, district picker, search, bell, cart, account menu (internal `AccountMenu`, 151) | 13 storefront and customer pages |
| `NotificationPanel` (243) | `className` | Bell icon and dropdown list with tabs, mark-read, clear | `Navbar`, `MobileHeader`, `Home` |
| `ProductCard` (175) | `product`, `className` | Product tile: image, price, MRP, % off, add / quantity stepper. Out of stock when inactive or `stockQty <= 0` (31-33). | `Home`, `Categories`, `CategoryListing`, `SearchResults`, `ProductDetail` |
| `ProductImageSlider` (461) | `images`, `name`, `categoryName` | Image gallery with zoom. Registers the Android back handler (77). Also exports `getProductImages(product)` (4), used by `ProductDetail`. | `ProductDetail` |
| `RegionPicker` (32) | `trigger`, `className` | Button that opens the district popup | `Navbar`, `Home` |
| `SiteReviewsSection` (100) | none | Customer reviews block (content is in the file) | `Home` |
| `SplashScreen` (40) | `minDuration`, `onFinished` | Launch screen in the Android apps | `App.jsx` |

### 4.2 `src/components/ui/`

| Component | Props | Purpose | Used by |
| :--- | :--- | :--- | :--- |
| `EmptyState` (28) | `icon`, `title`, `description`, `actionLabel`, `actionTo`, `onAction`, `className` | "Nothing here" block with an optional button | 13 pages across storefront, DR and vendor |
| `Icons` (416) | each icon: `className`, `strokeWidth` | 55 line icons in one style | 29 files |
| `MobileHeader` (71) | `title`, `subtitle`, `fallback`, `showCart`, `showBell`, `actions`, `className`, `children` | Phone top bar with back button | 12 storefront and customer pages |
| `ProductGridSkeleton` (16) | `count`, `className` | Grey placeholder tiles while products load | `SearchResults`, `Categories` |
| `SearchField` (39) | `value`, `onChange`, `onSubmit`, `placeholder`, `autoFocus`, `className` | Search box | `SearchResults`, `Categories`, vendor `ProductsTab`, `OrdersTab`, `CatalogSheet` |
| `SectionHeader` (23) | `title`, `badge`, `linkTo`, `linkLabel`, `as` | Section title with "See all" link | `Categories`, `Home` |

No shared component calls the API directly; they go through contexts.

---

## 5. Refactor notes

Verified findings only. Each "unused" claim was checked by searching `src/` for the name as a whole word.

### R1. Unused code that can be deleted

| What | Where | Proof |
| :--- | :--- | :--- |
| `login()` mock | `AuthContext.jsx` 333-347, exposed at 433 | No file destructures or calls `login` from `useAuth()`. The only non-comment hits for the word are inside `AuthContext.jsx`. It makes no server call and assigns a role from the email text. |
| `getOtpEndpoint` | `AuthContext.jsx` 130-132 | Returns its argument unchanged; two callers in the same file |
| `buyNow` | `CartContext.jsx` 263-289, exposed at 401 | Zero hits outside the file |
| `cartRegionId` (exposed value) | `CartContext.jsx` 410 | Zero hits outside the file. The variable is still needed internally at 320-324. |
| `fetchOrdersForCurrentRole` (exposed name) | `OrderContext.jsx` 481 | Zero hits outside the file; screens use the alias `fetchAllOrders` (`AdminDashboard` only). Keep one name. |
| `isAddressLoading`, `fetchDbAddresses` (exposed values) | `AddressContext.jsx` 364, 370 | Zero hits outside the file. `fetchDbAddresses` is still called internally at 147. |
| `hideAlert` (exposed value) | `AlertContext.jsx` 109 | Zero hits outside the file; used internally |
| `removeVendorProductListing` | `AdminContext.jsx` 2522-2524, exposed at 2684 | Zero hits outside the file. It has no API call. |
| `loadingWalletSettings` | `AdminContext.jsx` 275, exposed at 2690 | Zero hits outside the file |
| `initVendorOtaUpdates` | `otaUpdater.js` 36 | One hit: its own definition |
| `BagIcon`, `ShareIcon`, `ZoomIcon` | `ui/Icons.jsx` 83, 307, 348 | Zero hits outside the file |
| `src/assets/hero.png`, `react.svg`, `vite.svg` | `src/assets/` | No file in `src/` (JS, JSX or CSS) contains `assets/` |
| Cache read that always fails | `OrderContext.jsx` 23-35 | The initial value of `ordersSummary` calls `getRoleStorageKey()`, which is declared later at line 85. That throws, the `catch` at 32 returns `null`. The effect at 207-212 loads the cached summary anyway, so nothing visible is lost; the block is dead. |
| Two legacy key removals | `CartContext.jsx` 203 (`buildcity_user`), 296 (`buildcity_cart`) | No other line in `src/` reads or writes either key. Harmless cleanup of old installs; delete only if old installs no longer matter. |

Exports that are used only inside their own file (the code is live; only the word `export` is unneeded): `detectCategoryType`, `CATEGORY_SPECS`, `ORDERS_PAGE_SIZE`, `getStandardPackLabel`, `STEEL_DIAMETER_FACTORS`, `initNotificationChannel`, `syncCustomerTokenWithBackend`, `PACKAGE_TIER_META`, `SERVICE_LOGOS`, and the eight individual logo components in `serviceIcons.jsx`.

Not unused, despite a low count: `markRecentEdit` (`DrDashboard` 127-142), `getOrder` (`OrderDetail` 30-31), `lastAddedAt` (`FloatingCartBar`).

### R2. `AuthContext.loading` is always false

Line 27 starts it at `false`; line 113 sets `false`; nothing sets `true`. The `if (loading)` branches in `App.jsx` (94, 110, 126) and `ProtectedRoute.jsx` (10) cannot run. Either remove the flag or make it real. Making it real changes behaviour (a splash or blank frame at start), so that is a decision, not a cleanup.

### R3. Duplicated listing conversion inside AdminContext, with different rules

`fetchPublicCatalog` (409-503) and `fetchCloudData` (861-956) each convert a server listing into a product object. A diff shows the same shape and these real differences:

| Topic | Customer path (409-503) | Staff path (861-956) |
| :--- | :--- | :--- |
| Listing with no approval status | Treated as `PENDING_REVIEW` (not approved) | Treated as approved |
| Fallback district | name "Mirzapur", id "mirzapur" | name "Varanasi", id `2ab0f187-...` |
| Missing fields | Filled from the matching master product | Not filled from the master list |
| Suspended vendor | Only from `l.vendor.status` | Also from the vendors list |

The surrounding setup (the five `stored...Map` reads from localStorage, 394-408 and 846-860) is identical. The sub-category merge (346-371 and 777-802) is the same apart from its inputs. A merge into one function must keep both behaviours behind explicit options until the owner decides which is right.

### R4. Order state is kept twice

`OrderContext` and `AdminContext` each hold `orders` and `ordersSummary`, each fetch `/api/v1/orders`, and each have an `updateOrderStatus` that calls `PATCH /api/v1/orders/:id/status` (`OrderContext` 422-470, `AdminContext` 2599-2630). `AdminContext` also writes its orders into the key `buildcity_orders` (line 618). The dashboards use both hooks. This is the main source of "which list is the true one" confusion.

### R5. Inconsistent order cache keys in OrderContext

Loads and status updates use the per-role key `buildcity_orders_<role>_<id>` (lines 183, 429). `placeOrder` writes to the bare key `buildcity_orders` (379), and the cross-tab listener (259-267) only watches the bare key. So a freshly placed order is saved where the next page load does not read it (the server fetch covers it).

### R6. Hard-coded fallbacks scattered across files

- Varanasi's database id `2ab0f187-d170-4432-8eef-e0ac31ed21c3` is typed out in `RegionContext` 10, `OrderContext` 71, `AdminContext` 596 and 867, and `Checkout.jsx`.
- Other fallbacks use the text id `"varanasi"` (`CartContext` 220, `OrderContext` 311, 360) or `"mirzapur"` (`AdminContext` customer path, `AddressContext` 166 city default "Mirzapur").
- Delivery charge default 49 appears in `RegionContext` 48, 69 and `OrderContext` 272.
- Two test phone numbers in `AuthContext` 222-223.
- Support phone number in `ContactFab` 5-6 while `COMPANY_CONTACT` already holds it.

One constants file would remove the copies. Changing which value is used is a behaviour change.

### R7. Client-side staff check in `verifyOtp`

`AuthContext` 175-184 and 203-215 block OTP login when the phone number is found in `buildcity_admin_vendors` / `buildcity_admin_drs` in localStorage. Those keys are only filled on a device where staff have logged in, so on a customer's phone the check does nothing; the server's role answer (226-228) is the real block. The local lookups can go once the server rule is confirmed in the server walkthrough.

### R8. Sub-category defaults exist in two places

`src/data/subcategoriesData.js` 1 and `server/src/subcategories.js` 5 each define `DEFAULT_SUBCATEGORIES`. They must be kept in step by hand.

### R9. Smaller items

- `preRegisterDeviceTokenOnBoot` is called in `main.jsx` 11 (every native app) and again in `App.jsx` 187 (partner build). In the partner Android app it runs twice.
- `App.jsx` has imports in the middle of the file (90, 177-182).
- `src/utils/productImage.js` re-exports from `src/pages/vendor/utils/productImage.js`. A shared helper used by 12 files lives under one page's folder; the real file should move to `src/utils/`.
- `pushNotifications.js` uses plain `fetch` with its own header builder instead of `authFetch`, so it gets none of the retry or session-expiry handling.
- `NotificationContext` and `AlertContext` contain their own popup markup (472-527 and 111-193). Moving the markup to components would leave the contexts as pure state.
- `AddressContext` write functions swallow server errors (212, 280, 311, 355); the customer sees success even if the save failed.
- `AdminProvider` runs for every visitor and its name hides that the storefront depends on it.
- Polling: orders every 5 min, catalog every 10 min, notifications every 20 s, plus focus-triggered refreshes in all three.

### R10. Proposed split of `AdminContext.jsx`

Goal: same `useAdmin()` result, same behaviour, smaller files. The provider keeps the state and assembles the value; each new file exports a function that receives the state setters it needs. Line ranges are the current ones.

| New file | Lines moved | Contents |
| :--- | :--- | :--- |
| `src/context/admin/storage.js` | 8-54, 58-235 | Storage keys, seed data, `loadInitial*`, `areVendorsEqual`, `areDrsEqual` |
| `src/context/admin/mappers.js` | 346-371, 377-389, 409-503, 516-521, 582-618, 644-760, 777-802, 811-828, 861-956 | Pure "server row to screen object" functions: listing (one function, options for the R3 differences), master product, banner, order, DR, vendor, category, region, sub-category merge |
| `src/context/admin/useCatalogSync.js` | 277-300, 303-532, 535-1067 | `fetchPublicCatalog`, `fetchCloudData`, the queue, the scheduling effect, the recent-edit guard |
| `src/context/admin/staffActions.js` | 1069-1469 | DR, vendor and customer actions with their helpers |
| `src/context/admin/taxonomyActions.js` | 1471-1775 | Category, sub-category and district actions |
| `src/context/admin/promoActions.js` | 1777-2095 | Coupon and banner actions |
| `src/context/admin/walletActions.js` | 258-275, 2097-2194 | Wallet settings state and the six wallet functions |
| `src/context/admin/productActions.js` | 2196-2559 | Master product and vendor listing actions |
| `src/context/AdminContext.jsx` (stays) | 237-256, 2561-2708 | State declarations, `loadMoreUsers`, `stats`, `updateOrderStatus`, provider value, `useAdmin` |

Suggested order, safest first: `storage.js` (pure move), then `mappers.js` (pure functions, easy to test with saved server responses before and after), then the five action files, then `useCatalogSync.js` last because it holds the timing logic. A later, separate step is to rename the catalog half to something like `CatalogContext`; that touches 15 consumer files and should not be mixed with the split.

### R11. Business rules from `docs/rules.md` in this area: DO-NOT-CHANGE

The return and refund formula (rule 1.3), the cashback trigger (2.1) and the wallet redemption cap (2.2) are **not** implemented in any file covered here. A search of `src/context`, `src/utils`, `src/config`, `src/components` and `src/data` for `cashback`, `walletDiscount`, `maxWalletUsage` and `netRefund` finds only settings defaults and pass-through fields. Those formulas live in pages and the server (see the other walkthrough files).

What this area does contain, and what must be left alone during a refactor:

| Rule | Code | Status |
| :--- | :--- | :--- |
| 5.2 District switch: drop items not sold in the new district, re-price the rest | `CartContext.jsx` 327-385 (`updateCartToCurrentRegion`), called from `FirstTimeLocationModal.jsx` 63-90 | **DO-NOT-CHANGE** |
| 5.1 District scoping of the cart | `CartContext.jsx` 315-324 (`hasRegionMismatch`) and the district tag added at 220-238 | **DO-NOT-CHANGE** |
| 5.3 Delivery fee comes from the district's `baseDeliveryCharge` | `RegionContext.jsx` 63-71 (reads it from the server) | **DO-NOT-CHANGE** |
| 1.2 Whole rupees | `CartContext.jsx` 219 (`Math.round` on item price); `productPacks.js` 205-223, 264, 351-364; `priceDisplay.js` 15 | **DO-NOT-CHANGE** the rounding |
| 2.2 Wallet cap inputs | `AdminContext.jsx` 258-273: defaults for `maxWalletUsagePercent`, `maxWalletUsageFlat`, `minOrderForCashback` shown before the server answers. Not the formula. | Do not change the numbers without the owner |
| 3.1 and checkout atomicity | `OrderContext.jsx` 272-330: one request for the whole cart with an idempotency key; amounts are passed through untouched | **DO-NOT-CHANGE** the request shape |
| Status lock (COMPLETED cannot revert) | Enforced by the server. `OrderContext.jsx` 422-470 and `AdminContext.jsx` 2599-2630 only roll the screen back when the server refuses. | Keep the rollback |
| 4 Role matrix (login method per role) | `AuthContext.jsx` 221-232 (staff blocked from OTP), `ProtectedRoute.jsx` 22-35, `App.jsx` 108-122 | **DO-NOT-CHANGE** |

Pricing code that is not in `docs/rules.md` but decides what customers pay, so treat it the same way: steel diameter pricing (`productPacks.js` 250-279), default pack discounts (`productPacks.js` 2-227), service tier rates (`servicesData.js` 583-690).
