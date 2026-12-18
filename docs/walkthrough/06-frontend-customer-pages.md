# 06 - Frontend: public, customer and auth pages

Scope: every file under `src/pages/public/`, `src/pages/customer/` and `src/pages/auth/` (16 files, 10,498 lines). `src/pages/admin`, `dr` and `vendor` are covered in other walkthrough files.

How to read this file:

- "State" means values the screen remembers while it is open (React `useState`).
- "Context" means shared app-wide data (cart, login, region, catalog) that lives in `src/context/`.
- Line numbers refer to the code as it was when this was written.
- Part 2 lists every money calculation done in these pages. Part 3 lists refactor findings. Everything in Part 3 was checked by reading the code; where something could not be confirmed without running the app, it says so.

One fact to keep in mind for the whole file: **the server recalculates the order money itself** (`server/src/index.js` ~5067-5132: delivery fee, coupon, wallet, totals). The numbers computed in these pages are a *preview* for the customer. The preview should match the server; Part 2 notes where it does not.

Routes (from `src/App.jsx` 209-272):

| Route | File | Login needed |
| :--- | :--- | :--- |
| `/` | `public/Home.jsx` | No |
| `/categories` | `public/Categories.jsx` | No |
| `/category/:slug` | `public/CategoryListing.jsx` | No |
| `/product/:id` | `public/ProductDetail.jsx` | No |
| `/search` | `public/SearchResults.jsx` | No |
| `/services` | `public/ServicesHub.jsx` | No |
| `/services/book`, `/services/:serviceId` | `public/ServiceBooking.jsx` | No |
| `/privacy`, `/terms`, `/refund`, `/shipping` (+ long aliases), `/policy/:policy` | `public/LegalPolicyPage.jsx` | No |
| `/cart` | `customer/Cart.jsx` | No |
| `/checkout` | `customer/Checkout.jsx` | Yes |
| `/orders` | `customer/Orders.jsx` | Yes |
| `/orders/:id` | `customer/OrderDetail.jsx` | Yes |
| `/profile` | `customer/Profile.jsx` | Yes |
| `/addresses` | `customer/Addresses.jsx` | Yes |
| `/login`, `/vendor/login` | `auth/Login.jsx` | No |
| `/register` | `auth/Register.jsx` | No |

In the Partner (vendor) app build, all storefront routes are replaced by the vendor screen (`isVendorApp ? <VendorRoot />`).

---

## Part 1 - File by file

### 1.1 `public/Home.jsx` (780 lines) - route `/`

The storefront home page: banner slider, brand bubbles, services strip, product grid, "deal of the week", reviews, footer.

- **Fixed data in the file:** `brandItems` (33-147, seven brand logos drawn in code), `DEFAULT_BANNER_SLIDES` (149-171, three fallback banner images used when the admin has set no banners).
- **State:** `slide` (188, which banner is showing), `searchQuery` (195). Four refs (197-200) track finger/mouse swipe positions.
- **Context:** `useAuth().user` (to show or hide "Log in"), `useRegion().region`, `useAdmin()` for `products`, `productsLoading`, `banners`. No direct API calls.
- **Logic:**
  - `activeSlides` (179-186): active admin banners sorted by `displayOrder`, else the defaults.
  - `liveVendorApproved` (202-225): keeps products that are approved and belong to the selected district (matched by region id or name), marks suspended ones, rounds price to whole rupees.
  - `liveDisplayProducts` (227-257): shuffles the list so categories alternate (one cement, one paint, ...) instead of showing one category in a block.
  - `dealOfTheWeekProducts` (260-283): picks 5 products using today's date as the random seed, so the pick changes daily but is the same for everyone that day. (The comment says 4; the code takes 5.)
  - Swipe handlers (293-336) and a 5-second auto-advance timer (338-343).
  - `handleSearch` (345-348): goes to `/search?q=...`.
- **Screen (350-780):** mobile header with region picker and search (357-417), banner (422-529), brands (531-558, each links to `/categories?cat=...`), services (560-593, link to `/services/:id`), "best offers" grid of first 12 products (595-637), deal of the week (639-661), site reviews (663-676), two service cards (678-740), offer banner (742-772), footer (web only, 775), contact button (777).

### 1.2 `public/Categories.jsx` (396 lines) - route `/categories`

Category tiles on top; below them the products of the chosen category, with sub-category pills. This is the page the app actually uses for category browsing (`?cat=Cement&sub=...`).

- **Fixed data:** `category8Grid` (19-29, nine category tiles with images).
- **State:** `activePill` (40, chosen category), `activeSubPill` (41), `searchQuery` (42).
- **Context:** `useAdmin()` for `products`, `subCategories`, `productsLoading`; `useRegion()`.
- **Logic:**
  - `districtProducts` (85-114): approved products of the selected district, de-duplicated by "name + vendor", price rounded.
  - `filteredCategoryProducts` (117-154): keyword matching per category (e.g. "cement" also matches brands UltraTech/Ambuja/ACC/JK).
  - `getProductSubCat` (156-160), `availableSubCategories` (162-182), `displayedProducts` (184-190): sub-category list with counts and the final filtered list.
  - `dynamic8Cards` (193-228): product count per tile; a tile with 0 products shows "Coming soon". Uses a second, shorter copy of the keyword rules (see Part 3).
  - `handleSelectCategory` (55-63) and the URL effect (66-77): choosing a category scrolls to the product grid, but not when the user comes back with the Back button.
- **Imports from another area:** `resolveCategoryBubbleImage` comes from `src/pages/vendor/utils/productImage` (line 16), i.e. a public page depends on a file inside the vendor pages folder.

### 1.3 `public/CategoryListing.jsx` (419 lines) - route `/category/:slug`

An older category page with a filter sidebar (brand, price), sort dropdown, and 9-per-page pagination.

- **Fixed data:** `CATEGORY_LABELS` (16-24), `BRAND_POOL` (26-34), `CATEGORY_IMAGES` (36-45), `PAGE_SIZE = 9` (47).
- **State:** `selectedBrands`, `selectedSubCategory`, `selectedPrice`, `sortBy`, `page`, `showFilters` (108-113).
- **Context:** `useAdmin()` for `products`, `subCategories`; `useRegion()` (used only for the text "N products in {district}").
- **Logic:** `allProducts` (55-105) matches products to the slug, de-duplicates by master product and keeps the cheapest vendor; `availableSubCategories` (115-131); `filtered` (147-166) applies sub-category, brand, price and sort.
- **Important (details in Part 3):** nothing in the app links to this route; it does not filter by district; it invents an MRP (`price x 1.15`, lines 88 and 100) and a fixed rating "4.9 / 42 reviews" (90-91).

### 1.4 `public/ProductDetail.jsx` (1,482 lines) - route `/product/:id`

The product page: images, price, steel diameter picker, bulk pack picker, quantity, Add to Cart / Buy Now, description, specs, "you may also like", reviews.

| Lines | What it does |
| :--- | :--- |
| 1-17 | Imports. |
| 21-42 | `DEMO_NAMES` and `filterOutDemoReviews`: hides reviews written under ten old demo names. |
| 44-54 | Reads route id, logged-in user, works out `isPartner` / `isCustomer`, gets cart `addItem`, region, catalog, orders. |
| 56-93 | Fallback fetch: if the product is not in the already-loaded catalog, calls `GET /api/v1/public-catalog` and looks for it there (`directProduct`, `directLoading`). |
| 95-106 | `syncTick`: bumps a counter when a "products updated" browser event fires, to force a re-read. |
| 108-334 | `product` (the big one). Finds the listing (catalog, direct fetch, or `localStorage` cache); **district check and auto-switch** (135-188): if the listing belongs to another district, it looks for the same item from a vendor in the customer's district and silently switches to it, otherwise marks the product "not deliverable". Then builds one clean object: MRP (190-202), images, suspended flag, category, stock (219-221), `customPacks` / `bulkEnabled` / `mmPricingEnabled` / `mmRates` (243-306, each read from the listing, else from `localStorage`), description (307-311), spec rows (312-327). |
| 337-347 | `isVendorSuspended`: also checks the vendors list. |
| 349-350 | State `qty`, `justAdded`. |
| 353-379 | `isSteelProduct`: true if category or name contains steel/TMT/rebar/sariya or a steel brand name. |
| 381-416 | `mmRates`, `initialDiameter`, state `selectedDiameter`. |
| 418-440 | **Steel diameter price** (`diameterAdjustedProduct`). See Part 2. |
| 443-461 | **Packs / bulk price**: `generateProductPacks(...)` from `src/utils/productPacks.js`, state `selectedPackIndex`, then `currentPrice` and `currentMrp`. See Part 2. |
| 463-465 | Scroll to top when the product changes. |
| 470-570 | `similarProducts`: up to 4 complementary products (cement -> paint/steel/putty...), only approved, active ones from the same district. |
| 572-644 | Reviews: state (577-596), load cached reviews from `localStorage`, then `GET /api/v1/reviews?productId=...` (620-644). |
| 646-705 | `avgRating`, `hasPurchased` (customer must have a non-cancelled order containing this product), `hasAlreadyReviewed` (one review per customer). |
| 707-711 | `currentDiscountPct` shown as "x% off". |
| 713-748 | `handleAddToCart`: builds the cart line (id includes diameter and pack size so each variant is its own line) and calls `addItem`. |
| 750-786 | `handleBuyNow`: builds the same line and goes to `/checkout` with it as `directItem`; the cart is not touched. |
| 788-860 | `handleAddReview`: checks login, role, purchase, one-review rule, then `POST /api/v1/reviews`. |
| 862-909 | Loading skeleton and "product isn't available" screens. |
| 911-1223 | Main screen: slider (930), title/rating/price (935-1003), diameter picker (1005-1051), pack picker (1053-1112), quantity (1114-1134), buttons with not-deliverable and suspended variants (1139-1198), description (1200), specs (1208). |
| 1225-1251 | "You may also like". |
| 1253-1474 | Reviews section and review form. |
| 1477-1482 | Small `StarIcon` component. |

### 1.5 `public/SearchResults.jsx` (137 lines) - route `/search?q=`

- **State:** `query` (20, the text box). The active search is read from the URL (`?q=`).
- **Context:** `useRegion()`, `useAdmin()` (`products`, `productsLoading`). No API calls.
- **Logic:** `results` (24-76): approved, active, non-suspended products of the district whose name, brand, category, grade, description or shop name contains the query. Price is rounded; MRP is shown only if it is a real MRP above the price (`realMrp`, line 71).
- **Handler:** `handleSubmit` (78-81) writes the query into the URL.

### 1.6 `public/ServicesHub.jsx` (181 lines) - route `/services`

List of construction services (data from `src/data/servicesData.js`) with a filter tab row. State: `activeFilter` (18). Each card links to `/services/:id`. No context, no API.

### 1.7 `public/ServiceBooking.jsx` (1,909 lines) - routes `/services/:serviceId`, `/services/book`

A four-step wizard to request a construction service in Varanasi: choose package -> choose tier or customise materials -> fill details -> success screen with a WhatsApp link.

**Important:** this page makes **no API call**. A booking is saved only in the customer's own browser (`localStorage` key `buildcity_service_bookings`, lines 555-561) with a random id like `BC-VNS-123456` (line 513) and status "CONFIRMED" (549). Nothing else in the app or the server reads that key. BuildCity only learns of a booking if the customer taps the WhatsApp button (`whatsappUrl`, 570-601, number in `WHATSAPP_NUMBER`, line 36).

| Lines | What it does |
| :--- | :--- |
| 1-33 | Imports (service data from `src/data/servicesData.js`, icons). |
| 35-67 | Constants: `FLOOR_OPTIONS`, `WHATSAPP_NUMBER`, `TIER_VISUALS` (colours per tier). |
| 69-157 | Two drawing helpers: `renderTierIcon`, `renderMaterialCategoryVisual`. |
| 159-186 | Reads the service id and wizard position from the URL (`step`, `mode`, `tier`, `sub`). |
| 188-193 | Wizard state: `selectedServiceId`, `packageMode` (with material / without material / customize), `selectedTierId`, `wizardStep`, `activeMaterialIdx`. |
| 195-226 | Effect that keeps the state in step with the URL (so Back/Forward work). |
| 228-262 | Form state: property type, floors, area, sub-services, Varanasi area and pincode, road access, plot status, VDA status, name, phone, address, visit date and slot, notes, `isSubmitting`, `bookingSuccess`, `selectedMaterials`, `failedImages`. |
| 264-325 | `selectedAreaObj`; `varanasiLiveProducts` (live catalog items in Varanasi); `materialGroups` (curated brand choices plus up to 4 matching store products per material type). |
| 327-358 | Effects: reset area and sub-services when the service changes; pre-select the first option in each material group. |
| 360-394 | `handleToggleMaterial`, `handleRemoveMaterialItem`, `selectedMaterialsList`. |
| 396-461 | Navigation: `goToStep` (updates state and URL), `handleServiceSwitch`, `tierPackages` / `activeTier`, `handleChoosePackage`, `handleVaranasiAreaChange`, `toggleSubService`. |
| 463-474 | **Estimate**: `ratePerSqFt` and `estimatedCost = round(area x rate)`. See Part 2. |
| 476-568 | `handleBookNow`: validates name, 10-digit phone, address, 6-digit pincode; builds the booking record; saves to `localStorage`; shows success after 450 ms. |
| 570-601 | `whatsappUrl`: pre-filled WhatsApp message with all booking details. |
| 606-660 | Page shell, breadcrumb, service switcher. |
| 662-801 | Success screen. |
| 802-956 | Step 1: three package cards. |
| 957-1085 | Step 2a: tier cards and what each tier includes. |
| 1086-1303 | Step 2b: customise materials, one category at a time. |
| 1304-1764 | Step 3 form, left column: package summary, scope, property, floors, area slider, site and contact details. |
| 1765-1909 | Step 3 right column: estimate and "Book" button. |

### 1.8 `public/LegalPolicyPage.jsx` (237 lines) - policy routes

Shows one of four policies from `src/data/legalPolicies.js` with tabs. `resolvePolicyKey` (13-26) picks the policy from the route prop, the URL path, or `/policy/:policy`. State: `activeKey` (28). No context, no API.

### 1.9 `customer/Cart.jsx` (818 lines) - route `/cart`

The cart: item rows with quantity buttons, coupon box, free-delivery progress bar, price summary, "Proceed to checkout".

- **Fixed data:** `AVAILABLE_COUPONS` (17-21): three hard-coded coupons used only when no coupon list has loaded.
- **State:** `dbCoupons` (51), `isUpdatingPrices` (52), `couponCode`, `couponError`, `showCouponsModal` (55-57), `couponNotice` (59).
- **Context:** `useCart()` (items, `updateQty`, `removeItem`, `subtotal`, `mrpTotal`, region-mismatch flags, `updateCartToCurrentRegion`, coupon functions); `useAdmin()` (coupons, products, vendors, `walletSettings`, `fetchWalletSettings`); `useRegion()`; `useAlert()`; `useAuth()`.
- **API:** `GET /api/v1/coupons` (190) on load, every 5 minutes, and when the tab regains focus (185-223).
- **Logic and handlers:**
  - 69-77: if the cart value falls below the applied coupon's minimum, the coupon is removed automatically and a notice is shown.
  - `unavailableItemIds` (85-124): marks cart lines whose vendor is suspended, or whose product is inactive or out of stock.
  - `handleUpdateRegionPrices` (128-157): after a district switch, re-prices the cart for the new district and lists the removed items (rules.md section 5.2).
  - `handleProceedToCheckout` (159-182): blocks if any item is unavailable; syncs region; sends guests to `/login?redirect=/checkout`.
  - `handleApplyCoupon` (242-272), `handleRemoveCoupon` (274-279).
  - Money lines 281-291: see Part 2.
- **Screen:** empty state (293-314); region-changed banner (337-371); item rows (373-488, per-row totals at 376-388); coupon box (493-589); free-delivery tracker (591-628); price breakdown (630-728); sticky mobile bar (730-762); all-coupons popup (764-815).

### 1.10 `customer/Checkout.jsx` (1,257 lines) - route `/checkout`

Address, coupon, wallet, bill summary and the "Place Order" button. Payment is cash on delivery only.

| Lines | What it does |
| :--- | :--- |
| 1-18 | Imports; `CHECKOUT_KEY_STORAGE` name. |
| 20-56 | Decides what is being bought: the "Buy Now" item passed from the product page (`directItem`) or the whole cart. Computes `checkoutItems`, `checkoutSubtotal`, `checkoutMrpTotal`. |
| 58-66 | Gets user, catalog, vendors, coupons, wallet settings, region, saved addresses; asks for wallet settings to be fetched. |
| 68-71 | State `dbAddresses`, `selectedAddrId`, `placing`; `placingRef` blocks a fast double tap. |
| 73-95 | **Duplicate-order protection**: `getOrderKey` creates one idempotency key per unique order (items + address + region + coupon + wallet) and stores it in `sessionStorage`, so retrying the same order after a lost response cannot create a second order. `clearOrderKey` resets it after success. |
| 97-121 | Wallet: state `walletData` (first read from `localStorage`), `useWallet`; `GET /api/v1/wallet`. |
| 124-136 | State for the coupon box, the new-address form (`newFullName`, `newPhone`, `newStreet`, `newCity`, `newPincode`, `savingAddr`, `showAddModal`) and `successOrder`. |
| 145-163 | `maybeUpdateProfileName`: if the account name is still a placeholder ("Customer"), saves the name typed in the address form as the profile name. |
| 166-176 | `isDeliverableInRegion`: an address is usable only if its city/district matches the selected district. |
| 179-222 | Builds the address list from saved addresses plus the profile address, removes duplicates and old demo addresses, auto-selects the first deliverable one. |
| 224-259 | **All money calculations**: delivery, free delivery, coupon, wallet cap, total. See Part 2. |
| 254-256 | If there is nothing to buy, redirect to `/cart`. |
| 263-295 | `handleApplyCheckoutCoupon`: validates code, expiry, active flag, minimum order. |
| 297-308 | `fetchWithRetry`: up to 3 tries. |
| 310-367 | `handleAddNewAddress`: saves the new address (see Part 3, it is saved twice). |
| 369-582 | `handlePlaceOrder`: login check (370-379); resolve address (381-413); block unavailable items (423-446); double-tap guard (449-451); build order lines (454-491); 1.5 s minimum spinner (494); idempotency key (496-504); call `placeOrder` from `OrderContext` (507-522), which posts to `POST /api/v1/orders/checkout`; on success clear the key and cart, show the success popup and add a notification (524-545); on failure keep the cart and show a clear message (546-581). |
| 584-776 | Screen, left column: address list / first-order form (596-773). |
| 775-876 | Payment method (COD only), coupon box (801-848), item list (850-876). |
| 878-1032 | Right column: wallet toggle (884-914), free-delivery tracker (916-952), bill lines (955-1005), Place Order button (1007-1030). |
| 1034-1134 | Add-address popup. |
| 1136-1254 | Order success popup, including per-vendor packages when the order was split. |

### 1.11 `customer/Orders.jsx` (207 lines) - route `/orders`

List of the customer's orders with status tabs.

- **Fixed data:** `TABS` (14), `STATUS_MAP` (16-25, label and colour per status), `ORDER_STEPS` (27).
- **State:** `tab` (36).
- **Context:** `useOrders()` (`orders`, `hasMoreOrders`, `loadingMoreOrders`, `loadMoreOrders`), `useAuth()`, `useAdmin().productsLoading` (used to show the loading skeleton).
- **Logic:** `customerOrders` (42-58) keeps only orders whose customer id or phone matches the logged-in user; `tabMatches` / `tabCount` (60-65); `filtered` (67-71). Each row (136-197) links to `/orders/:id` and shows total and any wallet amount used. "Load more" button at 203.
- **Statuses shown:** `COMPLETED` is displayed as "Delivered"; `RETURNED` is not in `STATUS_MAP`, so a returned order falls back to the "Pending" label (see Part 3).

### 1.12 `customer/OrderDetail.jsx` (240 lines) - route `/orders/:id`

One order: status, address, 4-step tracking bar, items, bill.

- **Fixed data:** `STATUS_MAP` (10-19), `STEP_FLOW` (21-26).
- **State:** `progressPercent` (48, animates the bar).
- **Context:** `useOrders()` (`getOrder`, `orders`).
- **Logic:** status to step index (33-45); if the order is not found, redirect to `/orders` (59); bill figures 62-65 (see Part 2).

### 1.13 `customer/Profile.jsx` (757 lines) - route `/profile`

Profile card, edit form, three stat tiles (wallet, coupons, orders), refer-and-earn card, account links, support links, logout, coupons popup, wallet passbook popup.

- **State:** `dbCoupons` (46), `showCouponsModal`, `copiedCode` (85-86), `walletData`, `loadingWallet`, `showPassbookModal`, `copiedReferral` (89-99), `editing`, `form` (153-154), `successMsg` (165).
- **Context:** `useAuth()` (`user`, `logout`, `updateProfile`), `useOrders()` (`orders`, `ordersSummary`), `useAdmin().coupons`.
- **API:** `GET /api/v1/coupons` (50), `GET /api/v1/wallet` (103; on load and each time the passbook opens).
- **Logic:** active coupons (64-70); `myOrders` (76-83); `displayedWalletBalance` (129-138, see Parts 2 and 3); copy handlers (140-151); `handleLogout` (167-170); `handleSave` (172-178).

### 1.14 `customer/Addresses.jsx` (425 lines) - route `/addresses`

Saved delivery addresses: list, add/edit popup, delete, set default.

- **State:** `showForm`, `editingId`, `form`, `submitting`, `statusMsg` (59-63).
- **Context:** `useAddresses()` (`addresses`, `addAddress`, `updateAddress`, `removeAddress`, `setDefault`, `isSavingAddress`), `useAuth()`, `useRegion()`, `useAlert().showConfirm`.
- **Logic:** `uniqueAddresses` (28-58) hides duplicate rows (same street + city + pincode) and guarantees exactly one default; `maybeUpdateProfileName` (70-88); `openAdd` / `openEdit` (95-111); `handleSubmit` (113-137); `confirmRemove` (139-147).

### 1.15 `auth/Login.jsx` (956 lines) - routes `/login`, `/vendor/login`

One file holding four different screens: customer OTP login, partner (vendor/DR/admin) password login, partner self-registration, partner forgot-password.

| Lines | What it does |
| :--- | :--- |
| 1-18 | Imports; reads `?redirect=`; gets `requestOtp`, `verifyOtp`, `vendorLogin` from `AuthContext`. |
| 21-31 | Core state: `mode` ("standard" = customer OTP, "vendor" = password), `partnerSubView` (login / register / forgot), `step` (phone / otp), `phone`, `password`, `otp`, `role`, `loading`, `error`, `successMsg`. |
| 33-55 | Partner registration form state (`regForm`, `regOtpSent`, `regCooldown`) and forgot-password state (`forgotForm`, `forgotOtpSent`, `forgotCooldown`). |
| 57-99 | Three 90-second resend timers and `formatCooldown`. The customer timer survives a page reload through `sessionStorage`. |
| 101-170 | `handleSendOtp` (customer): validates the number; refuses numbers known to be partner numbers (111-140); calls `requestOtp`; if the number is not registered, shows a link to `/register`. |
| 173-201 | `handleVerify` (customer): calls `verifyOtp`, then goes to the redirect target. |
| 204-252 | `handleVendorPasswordLogin`: gets the device push token, calls `vendorLogin`, registers push notifications, routes to the admin / DR / vendor dashboard by role. |
| 255-283 | `handleRegisterPartnerSendOtp`: `POST /api/v1/auth/otp/request` (type `register`). |
| 285-354 | `handlePartnerRegisterSubmit`: validates shop, owner, phone, OTP and password rules; `POST /api/v1/auth/vendor/register`; account then waits for approval. |
| 357-385 | `handleForgotSendOtp`: `POST /api/v1/auth/otp/request` (type `forgot_password`). |
| 387-443 | `handleForgotSubmit`: same password rules; `POST /api/v1/auth/vendor/forgot-password`. |
| 447-501 | Header: Customer Login / Create Account tabs, headings, error and success boxes. |
| 503-660 | Partner registration form. |
| 661-763 | Forgot-password form. |
| 765-852 | Partner password login form and "Become a Partner" box. |
| 853-900 | Customer phone step. |
| 902-956 | Customer OTP step with resend. |

This matches rules.md section 4 (customers: OTP only; staff: password only).

### 1.16 `auth/Register.jsx` (298 lines) - route `/register`

Customer sign-up: name, mobile, optional referral code, then OTP.

- **State:** `step`, `name`, `phone`, `referralCode`, `otp`, `loading`, `error`, `cooldown` (15-31).
- **Context:** `useAuth()` (`requestOtp`, `verifyOtp`).
- **Handlers:** `handleSendOtp` (53-101) validates name (letters and spaces only) and number, calls `requestOtp(phone, "register")`; if already registered, shows a link to login. `handleVerifyAndRegister` (103-133) calls `verifyOtp` with name and referral code, then goes to the redirect target.

---

## Part 2 - Money calculations on the client (DO-NOT-CHANGE)

Every item below is marked **DO-NOT-CHANGE**: a refactor may move these lines into a shared file, but must not change what they compute. "Rules check" compares the code with `docs/rules.md`.

### 2.1 Item price and subtotal

| # | Where | What it computes | Rules check |
| :--- | :--- | :--- | :--- |
| P1 | `src/context/CartContext.jsx` 219 | Cart line price = `round(base price x region.priceFactor)`. All four regions currently have `priceFactor: 1`. | OK (whole rupees, Rule 1.2). DO-NOT-CHANGE |
| P2 | `src/context/CartContext.jsx` 388-394 | `subtotal` = sum of price x qty; `mrpTotal` = sum of (MRP if above price, else price) x qty. | OK. DO-NOT-CHANGE |
| P3 | `Checkout.jsx` 41-56 | For "Buy Now": subtotal = `directItem.price x qty`; MRP total likewise. | **Not rounded.** See note A. DO-NOT-CHANGE |
| P4 | `Cart.jsx` 376-388 | Per-row total, row MRP total, row saving. | OK. DO-NOT-CHANGE |
| P5 | `Home.jsx` 220-222, `Categories.jsx` 107-109, `SearchResults.jsx` 63, `CategoryListing.jsx` 73 | Display price on cards = `round(price)`. | OK. DO-NOT-CHANGE |
| P6 | `ProductDetail.jsx` 235 | Product page price = `Number(price) \|\| 100`, **not rounded**. | See note A. DO-NOT-CHANGE |
| P7 | `CategoryListing.jsx` 88, 100 | MRP = `round(price x 1.15)`: an invented MRP. | Not a rules.md formula, but contradicts `src/utils/priceDisplay.js` ("only a real MRP"). See Part 3 item D2. |

**Note A (possible disagreement with Rule 1.2, whole rupees):** cards and the cart round prices, but the product page (P6) and the Buy Now path (P3) do not. If a vendor price has paise (for example 349.50), the product page and a Buy Now checkout would show paise, while the same product added through the cart shows 350. Whether any live listing has a decimal price was not checked (needs a database query).

### 2.2 Bulk-pack pricing and steel diameter pricing

rules.md has no section on bulk or diameter pricing, so there is nothing to compare against; treat the current behaviour as the specification.

| # | Where | What it computes |
| :--- | :--- | :--- |
| B1 | `src/utils/productPacks.js` 283-375 (`generateProductPacks`), called at `ProductDetail.jsx` 443-446 | Bulk packs are offered only if the vendor switched bulk on. Vendor-defined packs use the vendor's own pack price (351-364). DO-NOT-CHANGE |
| B2 | `src/utils/productPacks.js` 197-223 | Default packs when the vendor set none: discount 2% (under 10 units), 3% (10+), 4% (20+), 6% (50+), 8% (100+); pack price = `round(unit price x (1 - discount) x qty)`. DO-NOT-CHANGE |
| B3 | `ProductDetail.jsx` 454-461 | Price and MRP shown = selected pack's, else the diameter-adjusted product's. DO-NOT-CHANGE |
| B4 | `ProductDetail.jsx` 420-440 and again at 1018-1022 | Steel diameter price: the vendor's own rate for that diameter if set, else `getDiameterPrice` (`productPacks.js` 260-265: `round(price x target factor / base factor)`). DO-NOT-CHANGE |
| B5 | `ProductDetail.jsx` 707-711 | "x% off" = pack's `discountPct`, else `round((MRP - price) / MRP x 100)`. DO-NOT-CHANGE |
| B6 | `ProductDetail.jsx` 715-716, 752-753 | Price put in the cart / sent to checkout = pack price, else diameter price, else product price. DO-NOT-CHANGE |

Note: a bulk pack goes into the cart as **one line whose unit is the pack** (price = whole pack price, quantity = number of packs). The cart then applies P1 to that pack price.

### 2.3 Delivery charge

| # | Where | What it computes | Rules check |
| :--- | :--- | :--- | :--- |
| D1 | `Cart.jsx` 281-287 | Base fee = region's `baseDeliveryCharge`, else 49. Free if the free-delivery programme is on and subtotal >= threshold (default 2000). | Matches rules.md 5.3 (fee from the district). Free delivery itself is **not described in rules.md**. DO-NOT-CHANGE |
| D2 | `Checkout.jsx` 224-231 | Same as D1; settings come from the wallet response, else admin settings. | Same. DO-NOT-CHANGE |
| D3 | `OrderDetail.jsx` 63 | Shows `order.deliveryFee`; if missing, assumes 49. | OK. DO-NOT-CHANGE |

**Mismatch with the server (not a rules.md issue, but real):** when a cart has items from more than one vendor, the server creates one order per vendor and adds the delivery fee to **each** of them (`server/src/index.js` 5128-5139). Cart (289) and Checkout (259) add it **once**. So below the free-delivery threshold, a two-vendor cart shows, for example, +49 but the orders created total +98. The owner should decide which is intended; rules.md does not say.

### 2.4 Coupon

rules.md has no coupon section. Server behaviour (`server/src/index.js` 5070-5094) is the reference: flat discount from the coupon record; rejected if inactive, expired, or below minimum order.

| # | Where | What it computes |
| :--- | :--- | :--- |
| C1 | `Cart.jsx` 242-272 | Apply coupon: code must exist, be active, not expired, and subtotal >= `minOrder`. DO-NOT-CHANGE |
| C2 | `Cart.jsx` 69-77, 288 | Coupon discount = flat `discountAmount`; auto-removed if subtotal falls below `minOrder`. DO-NOT-CHANGE |
| C3 | `Checkout.jsx` 233-238 | Discount = `discountAmount`, or 0 if subtotal < `minOrder`. DO-NOT-CHANGE |
| C4 | `Checkout.jsx` 263-295 | Same validation as C1. DO-NOT-CHANGE |
| C5 | `src/context/CartContext.jsx` 418 | `couponDiscount` exposed by the context (not used by these pages). |

Client and server agree for single-vendor orders. For split orders the server caps the coupon at the first vendor group's subtotal (5130); the client does not model that.

### 2.5 Wallet

| # | Where | What it computes | Rules check |
| :--- | :--- | :--- | :--- |
| W1 | `Checkout.jsx` 240-252 | Max wallet usable = `min(balance, floor(subtotal x maxPercent / 100), maxFlat, subtotal + delivery - coupon)`. Defaults 10% and 500 when settings are missing (same defaults as the server). | **Matches Rule 2.2**, with one extra safety cap (cannot exceed what is left to pay). One small gap: see note B. DO-NOT-CHANGE |
| W2 | `Checkout.jsx` 258 | Wallet applied = W1 if the toggle is on, else 0. | OK. DO-NOT-CHANGE |
| W3 | `Profile.jsx` 129-138 | Wallet balance shown = sum of the transactions returned, else `balance`, else `user.walletBalance`. | See Part 3 item B2 (can be wrong). |
| W4 | `Profile.jsx` 369, 433 | Referral reward text from wallet settings. Display only. | Not in rules.md. |

**Note B (minor disagreement with Rule 1.2):** the server floors the balance to whole rupees before taking the minimum (`Math.floor(userBalance)`, server 5112). W1 uses the raw balance. If the balance has paise and is the smallest of the caps, Checkout shows paise (e.g. 23.5) while the server deducts 23.

No client page computes cashback; rules 2.1 and 2.3 are server-side only.

### 2.6 Totals

| # | Where | What it computes | Rules check |
| :--- | :--- | :--- | :--- |
| T1 | `Cart.jsx` 289-291 | Total = `max(0, subtotal + delivery - coupon)`; savings = MRP discount + coupon + waived delivery fee. Wallet is not applied on the cart page. | OK. DO-NOT-CHANGE |
| T2 | `Checkout.jsx` 259 | Total = `max(0, subtotal + delivery - coupon - wallet)`. | Consistent with rules.md (total bill = materials + delivery; wallet reduces cash). DO-NOT-CHANGE |
| T3 | `Checkout.jsx` 964 | "Discount on MRP" = MRP total - subtotal. | OK. DO-NOT-CHANGE |
| T4 | `OrderDetail.jsx` 62-65 | Materials subtotal from order items (`totalPrice`, else qty x `priceAtPurchase`, else 100); total = server `totalAmount`, else `subtotal + delivery - coupon`. | OK when the server total exists. The fallback ignores wallet and assumes a price of 100; see Part 3 item A6. DO-NOT-CHANGE |
| T5 | `Orders.jsx` 138 | Row total = `order.total \|\| order.totalAmount`. | OK. |

### 2.7 Service estimate (not a product order)

| # | Where | What it computes |
| :--- | :--- | :--- |
| S1 | `ServiceBooking.jsx` 463-472 | Rate per sq.ft = tier rate (with material), service's with-material rate (customize), or labour-only rate. Estimate = `round(area x rate)`. Rates live in `src/data/servicesData.js`. Not covered by rules.md. DO-NOT-CHANGE |

---

## Part 3 - Refactor notes (verified findings only)

Lint check: `oxlint` with `no-unused-vars` and `no-unreachable` reports **no unused imports or variables** in these 16 files. There are also **no commented-out code blocks**. The dead code that exists is of the kinds listed below, which a linter cannot see.

### A. Dead or unreachable code

| # | Where | Finding |
| :--- | :--- | :--- |
| A1 | `public/CategoryListing.jsx` (whole file, 419 lines) and `src/components/FilterSidebar.jsx` | No link, button or redirect anywhere in `src/`, `public/`, `server/src` or `e2e` points to `/category/...`; only the route in `App.jsx` 216 keeps it alive. `FilterSidebar` is used by nothing else. Reachable only by typing the URL (or from old external links, which cannot be checked from the code). Candidate for removal or a redirect to `/categories?cat=`. |
| A2 | `auth/Login.jsx` 28 | `const [role] = useState("customer")`: a state that can never change. It is a constant. |
| A3 | `auth/Login.jsx` 445, 448 | `footerVendorAction = null` is always null and is passed to `AuthLayout` as `footerRight`. |
| A4 | `auth/Login.jsx` 186-193 | After customer OTP login the code routes admin / DR / vendor roles to dashboards. Staff OTP login is blocked by the server (architecture.md section 5.1), so these three branches should never run. Not confirmed by a live test. |
| A5 | `public/ProductDetail.jsx` 383, 402-404, 418, 356-358, 474-478, 656 | These read fields that the `product` object built at 223-331 never has: `product.customPacks` is always an array or null (243-259), so `.mmRates` and `.diameter` on it are always undefined; `product.hasDiameterPricing`, `product.diameterPricingEnabled`, `product.categoryName`, `product.masterProduct` and `product.masterProductId` are not set on it. Those branches never fire. Consequence of the last one: the "same master product" match in `hasPurchased` (656, 669) never works; purchase is matched by id or name only. |
| A6 | `customer/OrderDetail.jsx` 62-65 | Fallbacks `priceAtPurchase \|\| 100`, delivery `49`, and a recomputed total are used only if the server sent no totals. They invent numbers rather than showing "unknown". Same pattern: `Checkout.jsx` 486 (`price: i.price \|\| 100`), `ProductDetail.jsx` 235 (`\|\| 100`), 424 (`\|\| 680`), 221 (stock default 100). Keep behaviour during the refactor; list for the owner to decide. |
| A7 | `public/ProductDetail.jsx` 236-237, 330 | `rating: 5.0`, `reviews: 0`, `reviewsList: []` are fixed values on `product`; the page uses the separate `reviewsList` state and `avgRating` instead. |
| A8 | `customer/Cart.jsx` 233 | `adminCoupons` in the dependency list is unnecessary (lint warning); harmless. |

### B. Bugs found while reading (not to be fixed inside the refactor; file as issues)

| # | Where | Finding |
| :--- | :--- | :--- |
| B1 | `Cart.jsx` 289 / `Checkout.jsx` 259 vs `server/src/index.js` 5128-5139 | Multi-vendor cart: delivery fee shown once, charged once per vendor order. See Part 2.3. |
| B2 | `customer/Profile.jsx` 129-138 vs `server/src/index.js` 1616-1620 | Profile computes the wallet balance by adding up the transaction list, but the server sends only the latest 50 transactions (`take: 50`) plus a correct `balance`. A customer with more than 50 wallet entries sees a wrong balance on Profile, and it will differ from Checkout (`Checkout.jsx` 241 uses `balance`). |
| B3 | `customer/Checkout.jsx` 331-360 | A new address is saved twice: once through `addContextAddress` (which already posts to `/api/v1/addresses`, `AddressContext.jsx` 188) and again by a direct `POST /api/v1/addresses`. `Addresses.jsx` 28-58 then hides the duplicates on screen. Whether the server de-duplicates was not checked. |
| B4 | `public/CategoryListing.jsx` 55-105 | No district filter at all: the page lists products from every district while its heading says "N products in {district}". This disagrees with rules.md 5.1 (a customer sees only their district's vendors). Impact is limited because the page is orphaned (A1). |
| B5 | `public/CategoryListing.jsx` 147-166 | `selectedSubCategory` is missing from the dependency list (lint warning), so tapping a sub-category pill does not re-filter until some other filter changes. |
| B6 | `auth/Login.jsx` 266, 328, 368, 421 | Partner registration and forgot-password call `fetch("/api/v1/...")` with a relative path, bypassing `authFetch`, which is what adds the server address inside the Android app (`src/config/api.js` 16-20). On the web this works; inside the native Partner app these four calls likely go to the app's own local address and fail. Needs a test on a device. |
| B7 | `customer/Orders.jsx` 16-25, `OrderDetail.jsx` 10-19 | `RETURNED` (a status in rules.md) has no entry, so a returned order is labelled "Pending". |
| B8 | `customer/Checkout.jsx` 297-308 | `fetchWithRetry` waits and retries only on network errors; on a server error response it loops immediately and finally returns nothing. |
| B9 | `public/ServiceBooking.jsx` 513-561 | Bookings are never sent to the server (see 1.7). The customer sees "confirmed" with an id that exists only on their device. |
| B10 | `public/ProductDetail.jsx` 1131 | Quantity "+" has no upper limit against stock; the server rejects over-stock orders (Rule 3.1), so the customer only finds out at checkout. |
| B11 | `server/src/index.js` 1193 (outside this area, seen while checking) | One fallback for the free-delivery threshold is 25000 while every other place uses 2000 (1159, 1645, 5101 and both client pages). |
| B12 | `auth/Login.jsx` 113 | Two hard-coded phone numbers (9999999999, 7777777777) are treated as partner numbers. Related hard-coded fallbacks: phone `7607650875` (`Checkout.jsx` 322, 405), Varanasi region id (`Checkout.jsx` 382), pincode `221001` (`Checkout.jsx` 133, 194, 209). |

### C. Logic duplicated between pages

| # | Copies | What is duplicated |
| :--- | :--- | :--- |
| C1 | `Cart.jsx` 281-287 and `Checkout.jsx` 224-231 | Delivery fee and free-delivery calculation (also on the server, 5068 and 5101). |
| C2 | `Cart.jsx` 242-272 and `Checkout.jsx` 263-295 | Coupon validation (exists, active, not expired, minimum order). |
| C3 | `Cart.jsx` 17-21 and `Checkout.jsx` 269-273 | The same three hard-coded fallback coupons. If the coupon list fails to load, the customer can "apply" these; the server will then reject the order if they are not real coupons. |
| C4 | `Cart.jsx` 85-124 and `Checkout.jsx` 423-436 | "Is this cart item unavailable" check. The copies have drifted: Cart also checks `vendorStatus` and stock <= 0; Checkout does not. |
| C5 | `Checkout.jsx` 145-163 and `Addresses.jsx` 70-88 | `maybeUpdateProfileName`, word for word. |
| C6 | `Checkout.jsx` 97-121 and `Profile.jsx` 89-116 | Wallet loading with the same `localStorage` cache key. |
| C7 | `Cart.jsx` 185-223 and `Profile.jsx` 49-70 | Fetching coupons and filtering active, non-expired ones (also `Cart.jsx` 235-239). |
| C8 | `Home.jsx` 202-225, `Categories.jsx` 85-114, `SearchResults.jsx` 29-41, `ProductDetail.jsx` 135-145 and 542-556, `ServiceBooking.jsx` 269-286 | "Approved, not suspended, in the customer's district" product filter: six copies with small differences (some accept a missing approval status, some match by region id as well as name, Search accepts a product with no region). |
| C9 | `ProductDetail.jsx` 713-748 and 750-786 | Add to Cart and Buy Now build the same item (name, id, price, pack fields) twice. Also overlaps with `buyNow` in `CartContext.jsx` 263-289. |
| C10 | `ProductDetail.jsx` 62-68, 75-81, 111-117, 124-130 | "Find product by id or name" written four times. |
| C11 | `ProductDetail.jsx` 243-306 | Reading `customPacks` (parse if text, else `localStorage`) repeated four times for four fields; `generateProductPacks` in `productPacks.js` 313-325 does it a fifth time. |
| C12 | `Orders.jsx` 16-25, 141-146 and `OrderDetail.jsx` 10-26, 37-42 | Status label/colour map and status-to-step mapping. |
| C13 | `Orders.jsx` 42-58 and `Profile.jsx` 76-83 | "Orders that belong to me" filter (phone matching differs slightly). |
| C14 | `Orders.jsx` 60-64 and 67-71 | The tab filter written twice in the same file. |
| C15 | `Login.jsx` 57-99 and `Register.jsx` 22-51 | OTP resend timer and `formatCooldown`. |
| C16 | `Login.jsx` 307-324 and 400-417 | Password rules (length, common-password list, must not contain phone). |
| C17 | `Login.jsx` 255-283 and 357-385 | Send-OTP request for partner register / forgot password. |
| C18 | `Categories.jsx` 117-154 and 202-217 | Category keyword matching, a long and a short version; tile counts can disagree with the list shown after tapping the tile. |
| C19 | `Home.jsx` 345-348 and `Categories.jsx` 79-82 | `handleSearch`. |
| C20 | `ServiceBooking.jsx` 173-186 and 199-218 | URL step/mode mapping. |

### D. Calculations that exist in more than one file

| # | Calculation | Copies |
| :--- | :--- | :--- |
| D1 | Delivery fee + free delivery | `Cart.jsx` 281-287, `Checkout.jsx` 224-231, server 5068 + 5101 |
| D2 | MRP / discount percent | `utils/priceDisplay.js` 5-16 (the intended single source), `ProductDetail.jsx` 707-711, `productPacks.js` 208, 305, 354, `CategoryListing.jsx` 88 and 100 (invented MRP), `Cart.jsx` 384-388, `CartContext.jsx` 390-394 |
| D3 | Order total | `Cart.jsx` 289, `Checkout.jsx` 259, `OrderDetail.jsx` 65, server 5132 |
| D4 | Coupon discount and minimum-order rule | `Cart.jsx` 69-77 and 288, `Checkout.jsx` 233-238, `CartContext.jsx` 418, server 5070-5094 |
| D5 | Wallet cap | `Checkout.jsx` 245-252, server 5111-5114 (client does not floor the balance) |
| D6 | Wallet balance | `Profile.jsx` 129-138 (sum of rows), `Checkout.jsx` 241 (`balance`), server `getRealtimeWalletBalance` |
| D7 | Display price rounding with `suggestedPrice x priceFactor` fallback | `Home.jsx` 220-222, `Categories.jsx` 107-109 (identical); `SearchResults.jsx` 63 and `CategoryListing.jsx` 73 (simpler); `ProductDetail.jsx` 235 (no rounding) |
| D8 | Steel diameter price | `ProductDetail.jsx` 425-432 and 1018-1022 |

### E. Proposed extractions (behaviour-preserving)

Order them so the money ones come with tests first. Each moves existing lines into one shared place and makes the pages call it; no formula changes.

| New file | Takes code from | Notes |
| :--- | :--- | :--- |
| `src/utils/checkoutMath.js` (pure functions + unit tests) | `Cart.jsx` 281-291; `Checkout.jsx` 224-259 | `deliveryQuote`, `couponDiscount`, `maxWalletApplicable`, `orderTotal`. Write tests with the rules.md 2.2 example (488 at 5% gives 24) before moving anything. |
| `src/utils/coupons.js` | `Cart.jsx` 17-21, 226-240, 242-272; `Checkout.jsx` 263-295; `Profile.jsx` 64-70 | `validateCoupon(list, code, subtotal)`, `activeCoupons(list)`, one fallback list. |
| `src/hooks/useLiveCoupons.js` | `Cart.jsx` 185-225; `Profile.jsx` 46-64 | One fetch-and-refresh hook. |
| `src/hooks/useWallet.js` | `Checkout.jsx` 97-121; `Profile.jsx` 89-126 | Fetch + cache; expose `balance` from the server value. |
| `src/utils/catalogFilters.js` | `Home.jsx` 204-218; `Categories.jsx` 88-104; `SearchResults.jsx` 29-41; `ProductDetail.jsx` 135-145, 540-556; `ServiceBooking.jsx` 269-286; `Cart.jsx` 85-124; `Checkout.jsx` 423-436 | `isInRegion`, `isSellable`, `isCartItemUnavailable`. The copies differ, so keep per-caller options and add tests that pin today's behaviour of each caller. |
| `src/utils/profileName.js` | `Checkout.jsx` 145-163; `Addresses.jsx` 70-88 | Identical code. |
| `src/utils/orderStatus.js` | `Orders.jsx` 16-27, 141-146; `OrderDetail.jsx` 10-26, 37-45 | One status map and one step function. |
| `src/utils/myOrders.js` | `Orders.jsx` 42-58; `Profile.jsx` 76-83 | Keep the two phone-matching variants until the owner picks one. |
| `src/hooks/useOtpCooldown.js` | `Login.jsx` 57-99; `Register.jsx` 22-51 | Takes the storage key as a parameter. |
| `src/utils/passwordRules.js` | `Login.jsx` 307-324, 400-417 | One `validatePartnerPassword(password, phone)`. |
| `src/pages/auth/login/` (4 files) | `Login.jsx` 503-660 (PartnerRegisterForm), 661-763 (ForgotPasswordForm), 765-852 (PartnerLoginForm), 853-956 (CustomerOtpForm), each with its handlers from 101-443 | `Login.jsx` becomes a small switch between them. |
| `src/pages/public/product/normalizeProduct.js` | `ProductDetail.jsx` 108-334 | Pure function `(listing, catalog, region) -> product`; fold the four `customPacks` readers (243-306) into one helper. |
| `src/pages/public/product/buildCartItem.js` | `ProductDetail.jsx` 713-786 | One builder used by Add to Cart and Buy Now. |
| `src/pages/public/product/useProductReviews.js` + `ReviewsSection.jsx` | `ProductDetail.jsx` 572-705, 788-860 (logic); 1253-1474 (screen) | |
| `src/pages/public/product/similarProducts.js` | `ProductDetail.jsx` 470-570 | Pure function. |
| `src/pages/public/product/DiameterPicker.jsx`, `PackPicker.jsx` | `ProductDetail.jsx` 1005-1051, 1053-1112 | |
| `src/pages/customer/checkout/useCheckoutAddresses.js` | `Checkout.jsx` 166-222, 297-367 | Fix B3 separately, not in the same change. |
| `src/pages/customer/checkout/useOrderIdempotencyKey.js` | `Checkout.jsx` 73-95 | Do not change key format. |
| `src/pages/customer/checkout/AddressSection.jsx`, `AddAddressModal.jsx`, `OrderSuccessModal.jsx`, `BillSummary.jsx` | `Checkout.jsx` 596-773, 1034-1134, 1136-1254, 878-1032 | |
| `src/pages/customer/cart/CartItemRow.jsx`, `CouponBox.jsx`, `CouponsModal.jsx`, `PriceSummary.jsx` | `Cart.jsx` 373-488, 493-589, 764-815, 630-728 | |
| `src/pages/public/services/` (step components) | `ServiceBooking.jsx` 662-801 (BookingSuccess), 802-956 (ChoosePackage), 957-1085 (ChooseTier), 1086-1303 (CustomizeMaterials), 1304-1909 (DetailsForm); helpers 69-157 to `serviceVisuals.jsx`; 173-226 and 396-418 to `useWizardUrl.js` | |
| `src/data/homeBrands.jsx` | `Home.jsx` 33-171 | Brand logos and default banners out of the page. |
| `src/components/BannerSlider.jsx` | `Home.jsx` 179-200, 285-343, 422-529 | |
| `src/utils/categoryMatch.js` | `Categories.jsx` 117-154, 202-217 | One keyword table used for both the list and the tile counts (counts may change slightly; confirm with the owner). |
| move `src/pages/vendor/utils/productImage.js` export used at `Categories.jsx` 16 into `src/utils/` | | Removes the public -> vendor folder dependency. |

Suggested safety order: (1) add unit tests for `checkoutMath` and `coupons` against today's behaviour; (2) extract pure utilities (no screen changes); (3) split big files into components; (4) only then decide the B-list bugs one by one as separate issues.
