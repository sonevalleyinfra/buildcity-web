# 05 · Frontend: staff pages (admin, DR, vendor)

Covers `src/pages/admin/**`, `src/pages/dr/**`, `src/pages/vendor/**`. Read `docs/architecture.md` first for the overall picture.

Line numbers are from the working tree on 2026-12-18. `Lnn` means "line nn of that file".

How the three areas are reached (`src/App.jsx` L27-29, L284-300): each dashboard is one route wrapped in `ProtectedRoute`, so only a logged-in user with the matching role gets in. Inside a dashboard there are no further URLs: the "tabs" are a piece of React state, and the dashboard shows one tab's markup at a time.

| Area | Entry file | Who sees it | How tabs are built |
|---|---|---|---|
| Admin | `admin/AdminDashboard.jsx` | Super admin | One 4,708-line file holds every tab and every edit pop-up |
| DR | `dr/DrDashboard.jsx` | District representative | Parent file holds data + handlers, each tab is its own file in `dr/sections/` |
| Vendor | `vendor/VendorDashboard.jsx` | Vendor / partner shop | Parent file only wires things; data lives in `vendor/hooks/`, screens in `vendor/sections/` |

The vendor area is the cleanest and is the model the admin file should be moved toward.

Terms used below:
- **State**: a value the screen remembers while it is open (a typed form, which tab is open, a "saving…" flag).
- **Context function**: a function supplied by a shared provider (`useAdmin()`, `useOrders()`, `useAuth()`, `useAlert()`, `useNotifications()`). Those providers make the actual server calls; they are covered in the context walkthrough.
- **Handler**: the function that runs when a button is pressed or a form is submitted.

---

## 1. Admin

### 1.1 `admin/AdminShell.jsx` (229 lines)

The frame around every admin tab: left sidebar on desktop, top bar plus slide-in menu on phones. No server calls.

| Lines | What |
|---|---|
| 22-58 | `ADMIN_NAV`: the menu, grouped (Operations, People, Catalog, Growth). Each `id` must be exactly the string `AdminDashboard` compares its `tab` state against (for example `"District Reps (DR)"`). Renaming one side breaks the tab. |
| 60-71 | `Badge`: the small count bubble (caps at `999+`). |
| 73-105 | `NavList`: draws the menu, highlights the open tab. |
| 107-125 | `UserFooter`: admin's name and the log-out button. |
| 128-229 | `AdminShell`: state `menuOpen` (phone menu). L132-142 closes the menu on Escape and stops the page behind from scrolling. L144-148 `select` changes tab, closes the menu and scrolls to top. L150 shows a dot on the phone menu button when listings or orders are waiting. |

Props it receives: `tab`, `onTabChange`, `user`, `onLogout`, `badges`, `children`.

### 1.2 `admin/AdminDashboard.jsx` (4,708 lines)

One React component. Lines 57-968 are data, state and handlers for all tabs mixed together; lines 969-4708 are the markup for all 13 tabs followed by 7 edit pop-ups.

Data it pulls in:
- `useAuth()` L58: `user`, `logout`.
- `useAlert()` L59: `showAlert`, `showConfirm`.
- `useAdmin()` L64-119: lists (`drs`, `vendors`, `users`, `orders`, `categories`, `subCategories`, `regions`, `coupons`, `banners`, `masterProducts`, `products`), paging (`usersPage`, `loadMoreUsers`, `loadingMoreUsers`), `ordersSummary`, `walletSettings`, and about 35 add/update/remove/toggle functions.
- `useOrders()` L121-128: `orders`, `fetchAllOrders`, `hasMoreOrders`, `loadMoreOrders`, `loadingMoreOrders`, `ordersSummary`.
- `useNotifications()` L344-352: broadcast list plus send/remove/clear functions.

This file makes no direct `fetch` calls; everything goes through those contexts.

#### Full line-range table

| Lines | Tab or section | What it does |
|---|---|---|
| 1-31 | Imports | React, 5 contexts, id/date formatters, image helper, category spec helper, `LoadMoreButton`, `WalletSettingsTab`, `AdminShell`, 17 icons. |
| 33-39 | Shared constant | `PRESET_IMAGES`: five built-in category pictures offered in the product forms. |
| 41-55 | Shared constant | `STATUS_STYLE`: badge colours per status. Used for DR status (L1533), vendor status (L1827) and order status (L2732). |
| 57-63 | Setup | Component starts. `confirmConvert` asks "Convert customer?" when a phone number being made a DR/vendor already belongs to a customer. |
| 64-128 | Setup | Pulls data and functions from `useAdmin()` and `useOrders()`. |
| 130-166 | Live refresh | On open: load everything. Then refresh orders every 5 minutes (only while the browser tab is visible), on window focus, and when the app fires `buildcity_orders_updated` / `buildcity_order_placed`. |
| 168-178 | Orders (shared) | `displayOrders`: merges the two order lists (order context + admin context), removes duplicates, newest first. |
| 180-193 | Overview numbers (shared) | Total orders, delivered orders, revenue, customer count. Revenue counts only DELIVERED/COMPLETED orders and prefers the server's summary (`revenueBasis === "delivered_orders_total"`); otherwise it adds up the loaded orders. |
| 195-199 | Tab state | `tab` (starts `"Overview"`), `searchTerm` (Customers tab only), `listingFilter`, `vendorStatusTabFilter`. |
| 201-214 | Form/pop-up state | `show…Form` flags for the five "add" forms; `editing…` holds the record open in each edit pop-up. |
| 216-227 | Vendors | `handleToggleVendorStatus`: approve / suspend, with a per-row busy flag. |
| 229-259 | Orders | `handleAdminOrderStatusChange`: change an order's status. COMPLETED asks for confirmation first because it is permanent. |
| 261-265 | Form state | `drForm`, `vendorForm`, `catForm`, `regionForm`. |
| 266-316 | Regions (free delivery) | `deliverySettings` state, load from wallet settings (L273-284), `handleSaveDeliverySettings` saves via `updateWalletSettings`. |
| 317-327 | Coupons | `couponForm` and its busy flags. |
| 329-341 | Banners | `bannerForm`, `editingBanner` and busy flags. |
| 343-388 | Notifications | Notification context, title/message/category state, `handleSendBroadcast`. |
| 390-445 | Coupons | `handleAddCoupon`, `handleUpdateCouponSubmit` (closes and says "updated" before the server answers), `handleDeleteCoupon`. |
| 447-499 | Banners | `handleAddBanner`, `handleUpdateBannerSubmit`, `handleDeleteBanner`. |
| 500-519 | Products / Categories | `productForm`, per-category subcategory input text, image slot counters (3 to 6). |
| 521-527 | Busy flags | Vendor, category, region, DR, listing "working…" flags. |
| 529-548 | Vendors | `handleDeleteVendor` (confirm, then `removeVendor`). |
| 550-570 | Customers | `handleDeleteCustomer` (confirm, then `removeCustomer`). |
| 572-612 | Vendors | `handleAddVendorSubmit`: checks fields, password at least 8 characters, saves as APPROVED. |
| 614-664 | District reps | `handleDeleteDr`, `handleCreateDr` (same checks as vendor). |
| 666-687 | District reps | `handleUpdateDrSubmit`. |
| 689-708 | Vendors | `handleUpdateVendorSubmit`. |
| 710-748 | Products | `handleAddProduct`: creates a master product, filling defaults ("Generic", "Standard", "50kg Bag", price 100) for blank fields. |
| 750-776 | Products (edit) | Works out how many image boxes the edit pop-up shows and what is in each. |
| 778-781 | Banners | `sortedBanners`: banners in slide order. |
| 783-797 | Products (edit) | `handleEditImageSlotChange`: change one image box. |
| 799-836 | Products (edit) | `handleUpdateProductSubmit`: closes the pop-up first, then saves. |
| 838-859 | Products | `handleDeleteProduct`. |
| 861-890 | Categories | `handleAddCategory`, `handleUpdateCategorySubmit`. |
| 892-925 | Regions | `handleAddRegion`, `handleUpdateRegionSubmit`. |
| 927-931 | Listings | `filteredListings`: vendor listings filtered by approval status. |
| 933-945 | Shared helper | `renderTableSkeleton`: grey placeholder rows while loading (DR, Vendors, Products tables). |
| 947-967 | Overview + menu badges | Orders per status, pending listings / orders / vendors, live listings; `adminBadges` for the sidebar. |
| 969-970 | Frame | Opens `AdminShell`. |
| 971-1185 | **Overview tab** | Greeting, 4 headline cards (revenue, orders, customers, live listings), "Needs attention" list, coverage counts, 6 most recent orders, orders-by-status bar. Every card jumps to another tab with `setTab`. |
| 1186-1415 | **Customers tab** (`"Users"`) | Refresh button, three counts, search box, customer table (address worked out L1283-1308), Call and Delete buttons, "Load more customers". |
| 1416-1602 | **District reps tab** | "Assign new DR" form (L1432-1506) and DR table with Edit / Activate-Deactivate / Delete. |
| 1603-1900 | **Vendors tab** | "Add vendor" form (L1622-1706), status filter pills (L1709-1776), vendor table with Edit / Approve / Suspend / Delete (L1778-1896). |
| 1901-2506 | **Master products tab** | "New product" form that changes with the chosen category (L1914-2398: category and subcategory L1936-1994, brand/type/grade with preset chips L2007-2095, paint packs / steel diameters / tile sizes / pipe sizes L2097-2220, unit, price, stock L2222-2270, up to 6 images L2271-2366, description L2367-2377), then the master catalogue table (L2400-2504). |
| 2507-2671 | **Listings & approvals tab** | Filter pills and a table of every vendor listing with Approve / Reject. |
| 2672-2848 | **Orders tab** | Every order: id, customer, address (fallbacks L2709-2729), items with vendor name, amount, coupon, and the status dropdown (L2793-2830, hidden once COMPLETED). "Load more" at L2839. |
| 2849-3030 | **Categories tab** | "Auto-Assign Subcategories" button (L2858-2879), add-category form, category cards with subcategory chips and Activate / Edit / Delete. |
| 3031-3206 | **Regions tab** | Free-delivery switch and minimum amount (L3034-3106), add-region form (L3118-3146), region cards with delivery fee and Activate / Edit / Delete (L3149-3202). |
| 3207-3366 | **Coupons tab** | New-coupon form (L3220-3296), empty state, coupon cards with Activate / Edit / Delete. |
| 3367-3701 | **Banners tab** | Add-banner form with preset images, link shortcuts, slide position and live preview (L3388-3567); banner cards with slide position control, Show/Hide, Edit, Delete (L3569-3698). |
| 3702-3904 | **Notifications tab** | Broadcast form (category, title, message) and the list of active broadcasts with Refresh / Clear all / Delete. |
| 3905-3906 | **Wallet & rewards tab** | Renders `<WalletSettingsTab />` (separate file). |
| 3908-3974 | Pop-up: edit coupon | |
| 3975-4112 | Pop-up: edit banner | Same fields as the add form. |
| 4113-4187 | Pop-up: edit DR | Name, phone, optional new password, district. |
| 4188-4269 | Pop-up: edit vendor | Shop, owner, phone, commission, optional new password. |
| 4270-4624 | Pop-up: edit master product | A second copy of the add-product form, working on `editingProduct`. |
| 4625-4661 | Pop-up: edit category | |
| 4662-4706 | Pop-up: edit region | Name and delivery fee. |
| 4707-4708 | Frame | Closes `AdminShell` and the component. |

### 1.3 `admin/WalletSettingsTab.jsx` (1,372 lines)

Admin's "Wallet & rewards" tab. Already its own component, but it is one long function.

Uses from `useAdmin()` (L8-17): `walletSettings`, `fetchWalletSettings`, `updateWalletSettings`, `walletUsers`, `fetchWalletUsers`, `adjustUserWallet`, `fetchReferralNetwork`, `fetchWalletHistory`.

| Lines | What |
|---|---|
| 20-37 | `form`: every wallet rule (cashback on/off, rate, minimum order, cap; referral rewards; wallet redemption limits; free-delivery fields). |
| 39-48 | `saving`, `saveSuccess`, `visibleWalletUsersCount` (10 at a time), `searchPhone`, `referralModal`. |
| 50-99 | `handleOpenReferralModal`: shows who referred a customer and whom they referred. Shows what is already loaded first, then replaces it with the server answer. |
| 101-136 | `walletHistoryModal` and `handleOpenWalletHistoryModal`: one customer's wallet passbook. |
| 138-145 | `adjustModal`: manual credit / debit pop-up state. |
| 148-174 | Load settings and customers on open; copy settings into `form`. |
| 176-199 | `handleSaveSettings`: saves the whole form. |
| 201-216 | `handleSearchSubmit`, `handleOpenAdjust`. |
| 218-243 | `handleExecuteAdjust`: credit or debit a wallet, then reload the list. |
| 245-253 | Example cashback on a ₹10,000 order, shown in the form. |
| 257-312 | Header card with "Save settings". |
| 314-414 | Three on/off cards: referral, cashback, wallet redemption. |
| 416-675 | Rule forms: cashback rate / minimum / cap (L418-526), referral commission (L530-616), checkout redemption limits (L618-675). |
| 677-815 | Customer wallet table: search by phone, referral button, history button, adjust button, "show more". |
| 817-915 | Pop-up: manual wallet adjustment. |
| 917-1122 | Pop-up: referral network (upline and downline). |
| 1124-1372 | Pop-up: wallet passbook with balance, total credits, total debits and the transaction list. |

---

## 2. District representative (DR)

### 2.1 `dr/DrDashboard.jsx` (1,339 lines)

Holds all DR data, state and handlers, and hands them down to the tab files. Unlike the admin file, it makes direct server calls with `authFetch` as well as using the contexts.

Server calls made here:
- `GET /api/v1/orders/summary?regionId=…` (L230) district totals.
- `GET /api/v1/orders?…` (L238, L267) district orders, paged.
- `GET /api/v1/vendors` (L284).
- `GET /api/v1/vendor/listings?mine=1` (L310).
- `GET /api/v1/returns` (L482) past returns.
- `GET /api/v1/returns/search?q=…` (L528) find an order to return.
- `POST /api/v1/returns` (L613) file a return.

Context functions (L112-129): `addVendor`, `updateVendor`, `removeVendor`, `setVendorStatus`, `assignMasterProductToVendor`, `updateListingApprovalStatus`, `markRecentEdit`, `fetchCloudData`, `updateOrderStatus`.

Saved in the browser (`localStorage`): `buildcity_dr_live_orders`, `buildcity_dr_live_vendors`, `buildcity_dr_live_products`, `buildcity_dr_processed_returns`. These let the screen show the last known data instantly on open.

| Lines | What |
|---|---|
| 18-23 | `EMPTY_LISTING_FORM`. |
| 25-40 | `getCanonicalDistrict` / `isSameDistrict`: treat spellings like "Banaras", "Kashi", "VNS" as Varanasi, "Allahabad" as Prayagraj. |
| 42-102 | `areOrdersEqual`, `areVendorsEqual`, `areProductsEqual`: "did anything change?" checks so the screen does not redraw for nothing. |
| 105-129 | Component start, contexts, `confirmConvert`. |
| 131-153 | `markRecentDrEdit` / `getRecentDrEdit`: remember a change the DR just made for 6 seconds so a slow server answer does not undo it on screen. |
| 155-173 | Order state: `directOrders`, paging cursor, `districtSummary`. |
| 175-198 | `handleDrUpdateOrderStatus`: show the new status at once, call the server, put the old status back if the server refuses. |
| 200-222 | `directVendors`, `directProducts` (both start from the saved copy). |
| 224-279 | `fetchLiveOrdersDirect`, `loadMoreDistrictOrders`. |
| 281-364 | `fetchLiveVendorsDirect`, `fetchLiveProductsDirect` (L314-350 reshape each listing and fill blanks with defaults). |
| 366-409 | Live refresh: on open, every 5 minutes while visible, on focus, and on the app events `buildcity_orders_updated`, `buildcity_order_placed`, `buildcity_vendors_updated`, `buildcity_products_updated`. |
| 411-443 | `orders`, `allVendors`, `allProducts`: prefer the directly fetched lists, fall back to the shared context lists. |
| 445-455 | Tabs: `activeTab` (starts `"orders"`), `tabHistory` for the Android back button, `searchTerm`, `listingFilter`, `orderStatusFilter`. |
| 457-477 | Return desk state: search text and results, selected order, quantities per item, reason, cashback deduction, extra delivery deduction and its reason, busy flags, past returns. |
| 479-497 | `fetchProcessedReturns`. |
| 499-514 | `selectOrderForReturn`: start all quantities at 0 and pre-fill the cashback deduction with the cashback still left on the order. |
| 516-584 | `searchOrderByIdForReturn` / `handleSearchReturnOrder`: only DELIVERED or COMPLETED orders can be returned. |
| 586-589 | `handleReturnQtyChange`: keeps a quantity between 0 and what can still be returned. |
| 591-654 | `handleProcessReturn`: sends the return to the server and shows the server's figures (cash to refund, wallet credited). |
| 656-697 | Pop-up flags, Android back handling (close pop-up, else previous tab), stop background scroll while a pop-up is open. |
| 699-709 | `vendorForm`, `productForm`. |
| 711-753 | Works out which DR is logged in and which district they own (`currentDr`, `districtName`, `drRegionId`). |
| 755-789 | `districtVendors`, `districtProducts`: only this district's records. |
| 791-852 | `getOrderDistrict`: decide which district an order belongs to. |
| 854-877 | `districtRegionParam` (region ids sent to the server) and `districtOrders`. |
| 879-948 | `filteredDistrictOrders` (search + status; "All" means open orders, pending first), `filteredVendors`, `filteredProducts`. |
| 950-985 | `stats` for the headline cards. |
| 987-1009 | Busy flags; `handleListingAction` (approve / reject a listing). |
| 1011-1051 | `handleToggleVendorStatus`, `handleDeleteVendor`. |
| 1053-1133 | `handleCreateVendor`, `handleUpdateVendorSubmit`. |
| 1135-1181 | `openAddListing`, `handleCreateListing` (put a master product on a vendor's shelf with a price and stock). |
| 1183-1337 | Markup: `DrShell` with `DrModals`, then one section file per tab. |

### 2.2 `dr/DrShell.jsx` (426 lines)

Frame for the DR area: desktop sidebar, phone header, phone bottom bar. On the Orders tab only, it also shows the four headline cards, the "pending approvals" alert and the quick-action buttons (L278-364). No state, no server calls.

- L20-67: three icons (`RotateCcwIcon`, `EditIcon`, `TrashIcon`) exported for the section files.
- L69-80: `DR_TABS` (Orders, Approvals, Vendors, Catalog, Returns) and `SIDEBAR_TABS` (adds Account).
- L89-124: `CountBadge`, `StatCard`.
- L126-426: `DrShell`. It borrows `CountUp`, `cx`, `inr`, `inrCompact` and the stylesheet from the vendor folder (L14-16).

### 2.3 `dr/sections/` (one file per tab)

All are display components: they receive data and handlers from `DrDashboard` and make no server calls.

| File | Tab | Own state | Key points |
|---|---|---|---|
| `DrOrdersTab.jsx` (398) | Orders | `statusTransition` L49 | Filter chips with counts (L51-71, server summary preferred). `handleOrderStatusSelect` L73-104 asks for confirmation before COMPLETED. Order cards L146-390: customer and Call, address, items, total, status dropdown (L340-352), progress stepper (reuses the vendor `ProgressTrack`). "Load more" L392. |
| `DrApprovalsTab.jsx` (342) | Approvals | none | Filter chips L19-24 and L63; phone cards L121-223 and desktop table L225+; Approve / Reject call `onListingAction`. |
| `DrVendorsTab.jsx` (369) | Vendors | none | `VendorStatusBadge` L20-44; phone cards L109-243, desktop table L245+; Edit, Approve / Suspend, Delete, Add vendor. |
| `DrCatalogTab.jsx` (518) | Catalog | none | Switch between "district listings" (L125-380) and "master catalogue" (L382+). Master rows have a "list this" action that opens the add-listing pop-up. |
| `DrReturnsTab.jsx` (887) | Returns | `showOrderList` L45, `visibleHistoryCount` L55, `isRefreshing` L58 | The return desk. L73-138 calculate the refund preview (see Refactor notes, DO-NOT-CHANGE). Search L160-196, order picker L198-330, bill breakdown L364-395, quantity steppers L397-497, reason and deductions L499-585, settlement summary L587-712, past returns L714-880. |
| `DrProfileTab.jsx` (150) | Account | none | Profile card, quick actions, details, log out. |
| `DrModals.jsx` (399) | pop-ups | none | Add vendor (L40-164), add listing (L166-293, master products grouped by category L26-34), edit vendor (L295+). |

---

## 3. Vendor

### 3.1 `vendor/VendorDashboard.jsx` (305 lines)

Wiring only. It calls six hooks, then passes their results to the screens.

- Contexts: `useAuth` (L28), `useAlert` (L30), `useAdmin` (L31-39: `masterProducts`, `vendors`, `products`, `categories`, `assignMasterProductToVendor`, `updateVendorProductListing`), `useOrders` (L40: `fetchVendorOrders`, `fetchVendorOrdersPage`, `updateOrderStatus`, `ordersSummary`).
- State: `activeTab` (starts `"orders"`) and `tabHistory` (L45-51).
- L53-91: creates `feed`, `orderFilters`, `catalog`, `editor`, `productView`.
- L93-96 `handleLogout`: log out and go to `/vendor/login`.
- L99-104: ask for notification permission and register the phone for push notifications.
- L107-128: Android back button: close an open sheet, else go to the previous tab.
- L131-138: stop background scroll while a sheet is open.
- L141-151 `requestStatusChange`: cancelling an order needs a confirmation; other status changes go straight through.
- L155-166 `openOrders` / `openOrder`: jump from Overview to the Orders tab.
- L168-304: markup. `VendorShell` with three overlays (new-order toast, catalogue sheet, edit-listing sheet), then one of four tabs.

### 3.2 `vendor/VendorShell.jsx` (154 lines)

Frame: desktop sidebar (L30-84), phone top bar (L86-118), phone bottom tabs (L120+). `VENDOR_TABS` L6-11. No state.

### 3.3 `vendor/hooks/`

| File | What it owns | Key lines |
|---|---|---|
| `useVendorIdentity.js` (63) | Works out which vendor record belongs to the logged-in user, plus display names. | L13-24 match by phone or id. L26-31 fallbacks. L34-60 `isItemForThisVendor`: does an order line belong to this shop (id, then phone, then shop/owner name). |
| `useVendorOrders.js` (387) | The order feed. | L15-83 instant first paint from saved copies (`buildcity_vendor_orders_<id>`, `buildcity_last_vendor_orders`) and a placeholder order when the app was opened from a push notification. L122-149 `triggerOrderHighlight` scrolls to and glows an order for 5 seconds. L152-250 sync: on open, every 60 seconds while visible, on focus, on app events; a new order plays the alert (L171-178). L253-268 `loadMore`. L271-320 `vendorOrders`: keeps only this vendor's lines and works out the total to show. L323-350 `changeStatus`: server first, then a 2.5-second "moving" state. L353-371 `stats` (server summary preferred). |
| `useOrderFilters.js` (101) | Orders tab filters. | State `sectionTab` (ACTIVE / COMPLETED), `statusFilter`, `search`. L37-50 repeat-customer counts. L53-74 split, filter, sort (pending first). Also exports `useNow` (L22-29), a one-minute tick for "12m ago" labels. |
| `useVendorProducts.js` (53) | This vendor's listings and the Products tab filters. | L19-30 match listings to the vendor. L32-40 category list. L42-50 search / category filter. |
| `useCatalogOffer.js` (198) | The "add from catalogue" sheet. | State: `open`, filters, `selected`, `offer` (MRP, discount %, price), `stockQty`, `bulkEnabled`, `customPacks`. L92-138 `submit` sends the listing for DR approval. L151-194 field handlers. |
| `useListingEditor.js` (270) | The "edit listing" sheet. | L9-75 `open` prepares the listing (packs, per-diameter steel rates). L78-140 `save` closes the sheet and confirms first, then saves in the background via `updateVendorProductListing`. L147-268 field handlers. Reads/writes `buildcity_mm_pricing`, `buildcity_bulk_enabled`, `buildcity_mm_rates` in `localStorage`. |

### 3.4 `vendor/sections/`

| File | Screen | Notes |
|---|---|---|
| `OrdersTab.jsx` (139) | Orders tab | Active / Completed switch, status chips, search, list of `OrderCard`, "load older orders" (L126). |
| `OrderCard.jsx` (113) | One order | Uses `getOrderView` to normalise the order, then shows who / how much (L47-90) and progress + actions (L92+). |
| `order/OrderAddress.jsx` (51) | Address block | Two-line clamp with "more", Map link. State `expanded`, `isClamped`. |
| `order/OrderItems.jsx` (89) | Item lines | Folds long orders to 3 rows + "+N more"; tap a row for the unit rate. |
| `order/ProgressTrack.jsx` (36) | Stepper | Placed, Processing, Dispatched, Delivered. Also used by the DR Orders tab. |
| `order/StatusControl.jsx` (65) | Call button + status dropdown | Options L4: PENDING, PROCESSING, OUT_FOR_DELIVERY, DELIVERED, CANCELLED. There is no COMPLETED option, and the control locks once an order is COMPLETED (L9). |
| `ProductsTab.jsx` (209) | Products tab | Category chips, search, product rows. Also exports `ProductThumb` and `ProductRowSkeleton` used by other sections. |
| `OverviewTab.jsx` (247) | Overview tab | Greeting, 4 figures, recent orders, weekly chart, products preview, support card. |
| `WeeklyActivity.jsx` (81) | 7-day orders chart | State `active` (hovered day). |
| `ProfileTab.jsx` (80) | Account tab | Shop details, call / WhatsApp support, log out. |
| `NewOrderToast.jsx` (40) | Pop-up toast for a new order | "View order" jumps to it. |
| `CatalogSheet.jsx` (279) | Add-from-catalogue sheet | `OfferForm` L8-198 (price, stock, bulk rates), sheet L200+. |
| `EditListingSheet.jsx` (609) | Edit-listing sheet | Base rates L238-288, customer preview L290-301, per-diameter steel rates L303-433, pack sizes / bulk rates L435+. Keeps its own `mmPricingEnabled` (L54) and `bulkEnabled` (L91) state. |

### 3.5 `vendor/ui/`, `vendor/utils/`, others

| File | What |
|---|---|
| `ui/primitives.jsx` (323) | Building blocks: `StatusBadge`, `ApprovalBadge`, `Button`, `Card`, `PageHeader`, `SectionTitle`, `SearchField`, `Chip`, `ChipRow`, `Segmented`, `EmptyState`, `Spinner`, `Field`, `Sheet`, `CountUp`. The DR area imports these too. |
| `ui/icons.jsx` (182) | 22 icons. |
| `ui/format.js` (94) | `cx` (join class names), `inr`, `inrCompact`, `ORDER_STATUS` (colour and label per status), `avatarTone`, `ORDER_STEPS`. |
| `ui/time.js` (54) | `formatOrderTime`, `formatAge`, `ordinal` (all in IST). |
| `orderView.js` (104) | Turns the several shapes an order can arrive in into one shape for the card: `itemQty`, `pricedLine`, `getOrderParty`, `customerKey`, `mapsUrl`, `getOrderView`. |
| `utils/pricing.js` (18) | Keeps MRP, discount % and selling price in step: `discountFor`, `withMrp`, `withDiscount`, `withPrice`. |
| `utils/productImage.js` (122) | Picks a product picture, falling back to a bundled category picture: `resolveProductImage`, `resolveCategoryBubbleImage`, `listingImage`, `cleanProductImage`. |
| `support.js` (5) | Support phone and WhatsApp link. |
| `vendor.css` (151) | Styles for the vendor and DR areas. |

---

## 4. Refactor notes

Everything below was checked against the code. Nothing has been changed.

### 4.1 DO-NOT-CHANGE: code that implements `docs/rules.md`

Move these as whole blocks if files are split; do not "tidy" the arithmetic.

| Rule | Where | Note |
|---|---|---|
| 1.1 - 1.3 return maths (3-box settlement) | `dr/sections/DrReturnsTab.jsx` L73-138 (calculation), L587-712 (the on-screen breakdown) | This is the DR's on-screen preview. The amount actually paid is decided by the server (`POST /api/v1/returns`); the success message at `DrDashboard.jsx` L632-643 shows the server's figures. |
| 1.3 / 2.3 return request | `dr/DrDashboard.jsx` L499-514 (default cashback deduction), L586-589 (quantity limits), L591-654 (what is sent to the server) | |
| Status table: COMPLETED is permanent | `admin/AdminDashboard.jsx` L247-258, L2795, L2812; `dr/sections/DrOrdersTab.jsx` L90-99, L181; `vendor/sections/order/StatusControl.jsx` L4, L9 | Vendor dropdown has no COMPLETED option (rule 4: vendors are blocked from completing). |
| 2.1 cashback on materials only, minimum order, cap | `admin/WalletSettingsTab.jsx` L245-253 (example), L418-526 (settings form) | The form only edits the settings; the server applies them. |
| 2.2 wallet redemption limits | `admin/WalletSettingsTab.jsx` L618-675 | Settings only. |
| Revenue counts delivered orders only | `admin/AdminDashboard.jsx` L181-192; `dr/DrDashboard.jsx` L951-960; `vendor/hooks/useVendorOrders.js` L353-371 | |
| 4 / 5 district scoping for DRs | `dr/DrDashboard.jsx` L711-789, L791-877 | The server enforces this too; the screen filter is a second layer. |

Two places where the code and `rules.md` do not match. Flagged for the owner to decide; not changed:
1. Rule 1.2 says whole rupees everywhere. `DrReturnsTab.jsx` does no rounding (`toExact` L8 is just `Number()`), and its `inr` formatter (L10-16) prints two decimals when an amount has paise. Partial returns multiply by a ratio (L108-119), so paise can appear on screen. The server uses `roundPaise` (`server/src/index.js` L4594), not whole-rupee rounding.
2. The return desk has an extra "return delivery / logistics charge" deduction (`DrReturnsTab.jsx` L137-138, L541-585; sent at `DrDashboard.jsx` L622-623) that the 3-box formula in `rules.md` does not mention. With it, cash + wallet no longer equals the material value.

### 4.2 Dead or inert code (verified)

| Where | Finding |
|---|---|
| `admin/AdminDashboard.jsx` L711 | `isSubmittingEditProduct` is created with no setter, so it is always `false`. The "saving" state of the edit-product button (L4606-4609) can never show. |
| `admin/AdminDashboard.jsx` L505 | `productForm.vendorId` is never read or sent. |
| `admin/AdminDashboard.jsx` L2264-2267 | The "Stock Quantity" box in the new-product form is collected but `handleAddProduct` (L723-737) never sends it. The admin types a number that goes nowhere. |
| `admin/AdminDashboard.jsx` L262 vs L655 | `drForm` starts without a `password` field but is reset with one. Harmless, inconsistent. |
| `admin/WalletSettingsTab.jsx` L1 | `React` default import is unused. |
| `admin/WalletSettingsTab.jsx` L35-36, L170-171, L189-190 | The form carries `freeDeliveryEnabled` / `freeDeliveryMinAmount` and re-saves them, but this tab has no input for them (they are edited on the Regions tab). |
| `dr/DrDashboard.jsx` L1197 | `onLogout` is passed to `DrShell`, which does not accept it (`DrShell.jsx` L126-138). Log-out works only from the Account tab. |
| `dr/DrDashboard.jsx` L1235 | `fetchLiveOrdersDirect` is passed to `DrOrdersTab`, which does not accept it. |
| `dr/DrDashboard.jsx` L983 | `stats.returnsCount` is calculated and never read anywhere. |
| `vendor/VendorDashboard.jsx` L225 | `isSaving={false}` is hard-coded, so the "saving" branch in `EditListingSheet.jsx` L216-220 never shows (the editor closes the sheet before saving). |

No commented-out code blocks and no TODO/FIXME markers were found in these three folders. No unused files: every file in the three folders is imported somewhere.

Hard-coded stand-in values that show up as if they were real data (not dead, but worth a decision):
- `AdminDashboard.jsx` L2708: an order with no customer phone shows `7607650875`.
- `AdminDashboard.jsx` L2567: a listing with no vendor name shows "Shree Cement Traders".
- `useVendorIdentity.js` L28: a vendor with no phone shows `9876543210`.
- "Mirzapur" / "Varanasi" used as the default district in several places (`AdminDashboard.jsx` L589, L2723, L2728; `DrDashboard.jsx` L316-317, L751, L793, L851, L1068-1069; `VendorDashboard.jsx` L79-80; `useVendorIdentity.js` L30).

Inconsistent behaviour inside the admin file:
- Three deletes use the browser's plain `confirm()` box (category L3004, region L3180, clear notifications L3825) while every other delete uses the app's `showConfirm` dialog.
- Coupon, category and region edits close the pop-up and show "updated successfully" before the server replies; if the save fails the admin is not told, only a console warning is written (L416-427, L879-890, L914-925). The master-product edit (L799-836) also closes the pop-up first, but waits for the server before showing success or an error. DR, vendor and banner edits keep the pop-up open until the server answers.

### 4.3 Duplicated UI and logic

| What | Copy 1 | Copy 2 |
|---|---|---|
| Free-delivery setting kept and saved in two places with different defaults (₹2,000 vs ₹25,000) | `AdminDashboard.jsx` L266-316 | `WalletSettingsTab.jsx` L35-36, L170-171, L189-190 |
| Add-product form vs edit-product pop-up (same fields, presets, pack sizes, image boxes) | `AdminDashboard.jsx` L1914-2398 | `AdminDashboard.jsx` L4270-4624 |
| Add-banner form vs edit-banner pop-up | `AdminDashboard.jsx` L3388-3567 | `AdminDashboard.jsx` L3975-4112 |
| Customer search test written twice | `AdminDashboard.jsx` L1269-1281 | `AdminDashboard.jsx` L1378-1389 |
| "Is this listing approved / pending?" expression | `AdminDashboard.jsx` L928, L957, L961, L2556 | `DrDashboard.jsx` L943, L972 |
| Order address fallback ("Site Location for Mobile …") | `AdminDashboard.jsx` L2709-2729 | `DrOrdersTab.jsx` L161-177 |
| COMPLETED confirmation + status change | `AdminDashboard.jsx` L232-259 | `DrOrdersTab.jsx` L73-104 |
| `confirmConvert` helper | `AdminDashboard.jsx` L60-63 | `DrDashboard.jsx` L108-111 |
| Vendor add / edit / delete / approve-suspend handlers | `AdminDashboard.jsx` L219-227, L530-548, L573-612, L689-708 | `DrDashboard.jsx` L1011-1133 |
| Live-refresh effect (timer + focus + app events) | `AdminDashboard.jsx` L131-166 | `DrDashboard.jsx` L367-409; `useVendorOrders.js` L152-250 |
| Tab history + Android back handler + scroll lock. Both write the same global `window.__buildcity_vendor_back_handler` (read in `App.jsx` L59-60). | `DrDashboard.jsx` L446-452, L662-697 | `VendorDashboard.jsx` L45-51, L107-138 |
| District name matched four ways in a repeated block (8 copies in one function) | `DrDashboard.jsx` L792-852 | (same function) |
| Three near-identical "lists equal?" functions | `DrDashboard.jsx` L43-60, L63-78, L81-102 | |
| Three near-identical "read saved copy" state starters | `DrDashboard.jsx` L156-165, L201-210, L213-222 | |
| Pack clean-up before saving a listing | `useCatalogOffer.js` L97-113 | `useListingEditor.js` L91-107 |
| Bulk / per-diameter on-off state held twice | `useListingEditor.js` L18-52 | `EditListingSheet.jsx` L54-72, L91-100 |
| Headline stat card | `DrShell.jsx` L82-124 (`StatCard`) | `vendor/sections/OverviewTab.jsx` L9-43 (`Stat`) |
| `CountBadge` | `DrShell.jsx` L89 | `VendorShell.jsx` L15 |
| `DetailRow` | `DrProfileTab.jsx` L14 | `vendor/sections/ProfileTab.jsx` L5 |
| `inr` money formatter (two different behaviours) | `DrReturnsTab.jsx` L10-16 | `vendor/ui/format.js` L3 |
| Icons: 17 icon names exist in both files | `vendor/ui/icons.jsx` | `components/ui/Icons.jsx` |
| Inline spinner SVG repeated instead of the `Spinner` component | `AdminDashboard.jsx` L2803-2809, L3836-3842, L3885-3891; `WalletSettingsTab.jsx` L281-287 | `vendor/ui/primitives.jsx` L210 |

Folder ownership is muddled: the DR area imports its building blocks from `pages/vendor/ui/*`, `pages/vendor/sections/order/ProgressTrack` and `pages/vendor/vendor.css`; and the shared `src/utils/productImage.js` is a one-line re-export of `pages/vendor/utils/productImage.js`. These shared pieces belong in a neutral place (for example `src/components/staff/`), with the vendor and DR folders importing from there.

### 4.4 Proposed split of `AdminDashboard.jsx`

Goal: one file per tab, each holding its own state, handlers, markup and edit pop-up. Because every tab already gets its data from `useAdmin()` / `useOrders()`, each new file can call those hooks itself; very little has to be passed down.

| New file | Markup lines | State + handler lines that move with it | Needs from outside |
|---|---|---|---|
| `admin/AdminDashboard.jsx` (stays, about 80 lines) | 969-970, tab switch, 4707-4708 | `tab` L196; live-refresh effect L130-166; badges L962-967 | `useAdminOrderStats()` for the badges |
| `admin/hooks/useAdminOrderStats.js` | none | L168-193, L947-961 | `useAdmin`, `useOrders`. Returns `displayOrders`, totals, revenue, `statusCounts`, pending counts. Used by the dashboard, Overview and Orders. |
| `admin/shared.jsx` | none | `PRESET_IMAGES` L33-39, `STATUS_STYLE` L41-55, `renderTableSkeleton` L933-945, `confirmConvert` L60-63 | `useAlert` |
| `admin/tabs/OverviewTab.jsx` | 971-1185 | none | `setTab`, `user`, order stats, `regions`, `drs`, `vendors` |
| `admin/tabs/CustomersTab.jsx` | 1186-1415 | `searchTerm` L197; L550-570 | `users`, `usersPage`, `loadMoreUsers`, `removeCustomer`, `fetchCloudData` |
| `admin/tabs/DistrictRepsTab.jsx` | 1416-1602 + pop-up 4113-4187 | L202, L209, L262, L526, L614-687 | `drs`, `regions`, DR functions, shared skeleton, `STATUS_STYLE`, `confirmConvert` |
| `admin/tabs/VendorsTab.jsx` | 1603-1900 + pop-up 4188-4269 | L199, L203, L210, L216-227, L263, L521-523, L529-548, L572-612, L689-708 | `vendors`, `products`, `regions`, vendor functions, shared skeleton, `STATUS_STYLE`, `confirmConvert` |
| `admin/tabs/MasterProductsTab.jsx` | 1901-2506 + pop-up 4270-4624 | L206, L211, L500-515, L518-519, L710-776, L783-859 | `masterProducts`, `categories`, `subCategories`, product functions, `PRESET_IMAGES`, shared skeleton. Best split again into `ProductForm.jsx` shared by add and edit (a second, separate step). |
| `admin/tabs/ListingsTab.jsx` | 2507-2671 | L198, L527, L927-931 | `products`, `updateListingApprovalStatus` |
| `admin/tabs/OrdersTab.jsx` | 2672-2848 | L229-259 | order stats (`displayOrders`, `totalOrdersCount`), `vendors`, `updateOrderStatus`, paging from `useOrders`, `STATUS_STYLE` |
| `admin/tabs/CategoriesTab.jsx` | 2849-3030 + pop-up 4625-4661 | L204, L212, L264, L516-517, L524, L861-890 | `categories`, `subCategories`, `masterProducts`, `products`, category functions |
| `admin/tabs/RegionsTab.jsx` | 3031-3206 + pop-up 4662-4706 | L205, L213, L265-316, L525, L892-925 | `regions`, region functions, `walletSettings`, `fetchWalletSettings`, `updateWalletSettings` |
| `admin/tabs/CouponsTab.jsx` | 3207-3366 + pop-up 3908-3974 | L214, L317-327, L390-445 | `coupons`, coupon functions |
| `admin/tabs/BannersTab.jsx` | 3367-3701 + pop-up 3975-4112 | L329-341, L447-499, L778-781 | `banners`, banner functions |
| `admin/tabs/NotificationsTab.jsx` | 3702-3904 | L343-388 | `useNotifications` |
| `admin/WalletSettingsTab.jsx` | unchanged | | Could move to `admin/tabs/` for consistency. |

Things to keep the same so behaviour does not change:
1. **Tab state survives switching today.** All state sits in the one parent, so a half-typed form, an open "add" form or a chosen filter is still there when the admin comes back to a tab. If each tab becomes a component that is only drawn while selected, that state is thrown away on every switch. To keep today's behaviour exactly, keep the tab components mounted and hide the inactive ones, or decide with the owner that resetting is acceptable.
2. **Tab ids are strings shared with `AdminShell.jsx`** (L22-58). Put them in one constants file used by both.
3. **Order of work.** Lowest-risk first: `shared.jsx` and `useAdminOrderStats.js`, then the self-contained tabs (Notifications, Coupons, Banners, Listings, Customers), then DR / Vendors / Categories / Regions, then Orders and Overview, and Master products last (largest, with the duplicated form).
4. **One tab per change**, cut and paste with no edits to the logic, and compare the screen before and after. De-duplication from 4.3 comes afterwards as separate changes.

The same pattern applies, at lower priority, to `DrDashboard.jsx`: move the return-desk state and handlers (L457-654) into a `useReturnDesk` hook and the three fetchers (L155-443) into a `useDrLiveData` hook, mirroring `vendor/hooks/`. `WalletSettingsTab.jsx` can be split into the settings form (L257-675), the customer table (L677-815) and three pop-up files (L817-915, L917-1122, L1124-1372).
