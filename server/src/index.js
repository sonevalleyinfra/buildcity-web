require("dotenv").config();
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const compression = require("compression");
const { Prisma, PrismaClient } = require("@prisma/client");
const { issueToken, setSessionCheck, requireAuth, optionalAuth, requireRole, requireSelfOrAdmin } = require("./middleware/auth");
const appEnv = require("./appEnv");
const { enforceBoot, getEnvInfo } = appEnv;
const outbox = require("./outbox");
const { canonicalDistrict, createDrRegionResolver, drSelfWhere, DrScopeUnavailableError } = require("./drScope");
const { ensureSubCategoriesAndBackfill } = require("./subcategories");
const { checkOtp, consumeOtp, saveOtp } = require("./otpAttempts");
const {
  otpRequestLimiter,
  otpRequestIpLimiter,
  otpVerifyLimiter,
  partnerOtpLimiter,
  partnerOtpIpLimiter,
  partnerLoginLimiter,
  partnerLoginIpLimiter,
  reviewLimiter,
  checkoutLimiter,
  MAX_WAITING_ORDERS,
  smsCap,
} = require("./limits");
const { fewAtOnce } = require("./fewAtOnce");
const { ASSISTANT_PATH, createAssistant } = require("./assistant");
const { createCatalogCache } = require("./catalogCache");
const { createHealthCheck } = require("./health");
const { createSessionGuard, isCurrent } = require("./sessions");
const { ReviewError, saveReview } = require("./reviews");
const { realName, nameError, emailError } = require("./customerName");
const { WalletAdjustError, adjustWallet, readWalletBalance } = require("./walletAdjust");
const {
  OTP_TTL_MS,
  OTP_GENERIC_ERROR,
  STAFF_NUMBER_ERROR,
  ALLOWED_OTP_TYPES,
  normalizePhone,
  isValidPhoneInput,
  hashOtp,
  legacyOtpHints,
  planOtpRequest,
  ensureOtpSchema,
} = require("./otp");
const {
  SESSION_EXPIRED_BODY,
  PARTNER_LOGIN_ERROR,
  ADMIN_PHONE,
  SPECIAL_PHONES,
  STAFF_ERRORS,
  StaffError,
  normalizeStaffPhone,
  checkNewPassword,
  isActiveStatus,
  decidePartnerLogin,
  findPartnerForReset,
  stripPasswords,
  planStaffAccount,
  createOrConvertStaffUser,
  writeAudit,
  retireStaffUser,
  ensureStaffSchema,
} = require("./staff");
const { ensureNotificationSchema } = require("./notifications");
const { ensureOrderItemSchema } = require("./orderItemSchema");
const { ensureMartSchema, listMarts, saveMart, tmtShortfalls, validateMartUpdate } = require("./marts");
const {
  MAX_TMT_KG_QTY,
  unitWord,
  formatQty,
  readSizeRates,
  resolveTmt,
  isLoose,
  sizedName,
  splitLines,
  looseShortfalls,
  NO_SIZE,
  MAX_LOOSE_QTY,
  findSize,
  lowestSize,
  priceTmtLines,
  round2,
  validateMasterSizeRates,
  validateListingSizeRates,
} = require("./steelPricing");
const { parseCartId, packPrice, samePrice, soldInPacksOnly } = require("./packs");
const { cheapestTin, offeredTins, readPaintRates, tinLabel, tinLitres, validatePaintRates } = require("./paintPricing");
const { cheapestGrade, offeredGrades, readGradeRates, validateGradeRates } = require("./gradePricing");
const { paintLine } = require("./paintOrder");
const { ensureColorantColumn, saveColorantRates } = require("./shopColorants");
const { sharePreview } = require("./sharePreview");
const staffNotices = require("./staffNotices");
const { startLateOrderReminders } = require("./lateOrders");
const { priceAboveMrp } = require("./listingPrice");
const { districtFee, orderTotals } = require("./orderTotals");
const { ORDER_STATUSES, RETURN_REFUND_TEXT, RETURN_REFUND_WHERE, OrderStatusError, changeOrderStatus, withWalletReturned } = require("./orderStatus");
const { ensureAddressSchema, addressError, editAddress, removeAddress } = require("./orderAddress");
const { noticeStatusChange, noticeReturn } = require("./orderNotices");
const { orderLabel, nextOrderNumbers, ensureOrderNumbers } = require("./orderNumber");
const { indiaToday, readCoupon } = require("./coupons");
const { createRepeatGuard } = require("./repeatGuard");
const { inUse, plural } = require("./inUse");
const STAGING_OTP = "654321";
const TEST_PHONE_RE = /^10000\d{5}$/;

const app = express();
app.set("trust proxy", 1);
const prisma = new PrismaClient();
try {
  const { setPrismaClient } = require("./pushService");
  setPrismaClient(prisma);
} catch {}
const assistant = createAssistant();
const sessions = createSessionGuard(prisma);
setSessionCheck(sessions.check);
const PORT = process.env.PORT || 5000;

// High-Speed Gzip/Brotli Compression (Reduces network payload & egress by 85-90%)
app.use(compression());

// Security Headers & Protection
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
app.disable("x-powered-by");

// Enable CORS & JSON Parsing
// If ALLOWED_ORIGINS is configured, only those origins (plus the Capacitor app shells) may call the API from a browser.
// Auth uses Bearer tokens (not cookies), so an unset list falls back to open CORS without exposing credentials.
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const nativeAppOrigins = ["capacitor://localhost", "http://localhost", "https://localhost", "ionic://localhost"];
app.use(
  cors(
    allowedOrigins.length > 0
      ? {
          origin: (origin, cb) => cb(null, !origin || allowedOrigins.includes(origin) || nativeAppOrigins.includes(origin)),
        }
      : {}
  )
);
// A photo of a list is larger than anything else that is sent as JSON
app.use(ASSISTANT_PATH, express.json({ limit: "1mb" }));
app.use(express.json());
app.use(createRepeatGuard());

// Defense-in-depth: never serialize password hashes in any API response,
// even when a Prisma query includes a full `user`/`vendor`/`dr` relation.
app.set("json replacer", (key, value) => (key === "password" ? undefined : value));

// Error thrown for request validation failures whose message is safe to show the client
class ClientError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Logs the real error server-side and returns a generic message (no Prisma/stack internals)
function sendServerError(res, err, label = "Request") {
  if (err instanceof DrScopeUnavailableError) {
    console.error(`${label} error: DR scope lookup failed:`, err.cause);
    return res.status(err.status).json({ error: err.message });
  }
  if (err instanceof ClientError || err instanceof ReviewError || err instanceof WalletAdjustError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err instanceof OrderStatusError) {
    return res.status(err.status).json(err.body);
  }
  if (err?.code === "P2002") {
    return res.status(409).json({ error: "A record with these details already exists." });
  }
  if (err?.code === "P2025") {
    return res.status(404).json({ error: "Record not found." });
  }
  console.error(`${label} error:`, err);
  return res.status(500).json({ error: "Something went wrong. Please try again." });
}

// Staff create/update/delete errors: fixed 4xx bodies, a unique-phone race as 409, everything else generic
function sendStaffError(res, err, label) {
  if (err instanceof StaffError) return res.status(err.status).json(err.body);
  if (err?.code === "P2002") return res.status(409).json(STAFF_ERRORS.PHONE_IN_USE);
  return sendServerError(res, err, label);
}

const SAFE_USER_SELECT = { id: true, name: true, phone: true, email: true, role: true };

// ---------------------------------------------------------------------------
// Pagination (keyset / cursor based: stable while new orders keep arriving)
// ---------------------------------------------------------------------------
const PAGE_DEFAULT_LIMIT = 50;
const PAGE_MAX_LIMIT = 100;
// Requests without ?limit/?cursor keep the legacy plain-array response (installed APKs ship a
// frozen frontend), but are capped so a single call can never read an unbounded table.
const LEGACY_LIST_CAP = 500;
const NEWEST_FIRST = [{ createdAt: "desc" }, { id: "desc" }];
const CLOSED_ORDER_STATUSES = ["DELIVERED", "COMPLETED", "CANCELLED"];
const MAX_OPEN_ORDERS_INCLUDED = 200;

// Returns { take, cursor } when the client asked for pagination, or null for a legacy request
function getPageParams(req) {
  const { limit, cursor } = req.query;
  if (limit === undefined && cursor === undefined) return null;
  const take = Math.min(Math.max(parseInt(limit, 10) || PAGE_DEFAULT_LIMIT, 1), PAGE_MAX_LIMIT);
  return { take, cursor: typeof cursor === "string" && cursor ? cursor : null };
}

// Fetches one newest-first page from a Prisma model; reads one extra row to know if more exist
async function findPage(model, args, page) {
  const rows = await model.findMany({
    ...args,
    orderBy: NEWEST_FIRST,
    take: page.take + 1,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > page.take;
  const items = hasMore ? rows.slice(0, page.take) : rows;
  return { items, hasMore, nextCursor: hasMore ? items[items.length - 1].id : null };
}

// Lists orders for `where`: a paginated envelope when requested, else the capped legacy array.
// With ?includeOpen=1 the first page also carries every still-open order (even older ones),
// so pending work can never hide on a later page.
async function listOrders(req, where, args) {
  const page = getPageParams(req);
  if (!page) {
    const orders = await prisma.order.findMany({ ...args, where, orderBy: NEWEST_FIRST, take: LEGACY_LIST_CAP });
    return { legacy: true, orders };
  }

  const result = await findPage(prisma.order, { ...args, where }, page);
  let orders = result.items;
  if (!page.cursor && req.query.includeOpen === "1" && result.hasMore) {
    const oldestOnPage = orders[orders.length - 1];
    const olderOpen = await prisma.order.findMany({
      ...args,
      where: {
        AND: [
          where || {},
          { status: { notIn: CLOSED_ORDER_STATUSES } },
          { createdAt: { lte: oldestOnPage.createdAt } },
          { id: { notIn: orders.map((o) => o.id) } },
        ],
      },
      orderBy: NEWEST_FIRST,
      take: MAX_OPEN_ORDERS_INCLUDED,
    });
    orders = orders.concat(olderOpen);
  }
  return { legacy: false, orders, nextCursor: result.nextCursor, hasMore: result.hasMore };
}

function sendOrderList(res, list, orders) {
  if (list.legacy) return res.json(orders);
  return res.json({ orders, nextCursor: list.nextCursor, hasMore: list.hasMore });
}

// Orders that belong to a district: delivery address in the region, or (no address) a vendor there.
// Accepts one region id or a comma-separated list (a district can span duplicate region records).
function orderRegionWhere(regionIdParam) {
  if (!regionIdParam || typeof regionIdParam !== "string") return {};
  const regionIds = regionIdParam.split(",").map((id) => id.trim()).filter(Boolean).slice(0, 20);
  if (regionIds.length === 0) return {};
  return {
    OR: [
      { address: { regionId: { in: regionIds } } },
      { addressId: null, items: { some: { vendor: { regionId: { in: regionIds } } } } },
    ],
  };
}

// Exact totals for dashboards, independent of how many pages the client has loaded
async function computeOrdersSummary(where, { vendorId } = {}) {
  const [totalOrders, byStatusRows, revenue] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], where, _count: { _all: true } }),
    vendorId
      // Vendor revenue = their item subtotals on delivered/completed orders (matches the vendor dashboard)
      ? prisma.orderItem.aggregate({ where: { vendorId, order: { status: { in: ["DELIVERED", "COMPLETED"] } } }, _sum: { totalPrice: true } })
      : prisma.order.aggregate({ where: { ...where, status: { in: ["DELIVERED", "COMPLETED"] } }, _sum: { totalAmount: true } }),
  ]);
  const byStatus = Object.fromEntries(byStatusRows.map((r) => [r.status, r._count._all]));
  const openOrders = Object.entries(byStatus)
    .filter(([status]) => !CLOSED_ORDER_STATUSES.includes(status))
    .reduce((sum, [, n]) => sum + n, 0);
  const deliveredOrders = (byStatus.DELIVERED || 0) + (byStatus.COMPLETED || 0);
  return {
    totalOrders,
    deliveredOrders,
    openOrders,
    byStatus,
    totalRevenue: Number(vendorId ? revenue._sum.totalPrice || 0 : revenue._sum.totalAmount || 0),
    revenueBasis: vendorId ? "delivered_vendor_items" : "delivered_orders_total",
  };
}

// Resolves the Vendor row owned by the authenticated VENDOR (token sub is the vendor's user id)
// (falls back to the phone in the signed token for legacy vendor rows without a linked user).
// Only a live, APPROVED row counts (same rule as login and /users/me), so an old token of a deleted
// or suspended vendor gets no vendor scope at once.
async function resolveOwnVendor(req) {
  const byUser = await prisma.vendor.findFirst({
    where: { OR: [{ userId: req.auth.userId }, { id: req.auth.userId }], disabledAt: null, status: "APPROVED" },
  }).catch(() => null);
  if (byUser) return byUser;

  const cleanPhone = String(req.auth?.phone || "").replace(/\D/g, "");
  if (cleanPhone.length !== 10) return null;
  return prisma.vendor.findFirst({ where: { phone: cleanPhone, disabledAt: null, status: "APPROVED" } }).catch(() => null);
}

// Region IDs covering the logged-in DR's assigned district(s); rejects with DrScopeUnavailableError
// (-> 503 via sendServerError) when the lookup fails, so a DB error never widens or drops the scope.
const drRegionResolver = createDrRegionResolver(prisma);
const resolveCallerDrRegionIds = (auth) => drRegionResolver.resolve(auth);

// DRs may only manage shops (and their listings) in their own district
async function drCanManageVendor(auth, vendorOrId) {
  const vendor = typeof vendorOrId === "string"
    ? await prisma.vendor.findUnique({ where: { id: vendorOrId }, select: { regionId: true } }).catch(() => null)
    : vendorOrId;
  if (!vendor?.regionId) return false;
  const drRegionIds = await resolveCallerDrRegionIds(auth);
  return drRegionIds.includes(vendor.regionId);
}

// FCM device tokens: a non-empty string of at most 4096 chars (trimmed), else null
function cleanDeviceToken(v) {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= 1 && t.length <= 4096 ? t : null;
}

// Exact vendor lookup for a DR/ADMIN-supplied id (vendor id or the vendor's user id); never fuzzy
function findVendorByExactId(id) {
  if (typeof id !== "string" || !id) return null;
  return prisma.vendor.findFirst({ where: { OR: [{ id }, { userId: id }] } });
}

// Orders a DR may access: delivered into, or fulfilled by a shop in, one of the given regions
function ordersInRegionsWhere(regionIds) {
  return {
    OR: [
      { address: { regionId: { in: regionIds } } },
      { items: { some: { vendor: { regionId: { in: regionIds } } } } },
    ],
  };
}

// Auto-Invalidate Catalog Cache on Mutations (POST, PUT, PATCH, DELETE).
// Per-user writes (auth, cart, addresses, notifications...) don't touch cached catalog data,
// so skipping them keeps the public catalog cache warm under normal customer traffic.
// Only a change that worked, made by someone logged in, clears anything: anyone can send a POST that fails.
const CACHE_NEUTRAL_PREFIXES = [
  "/api/v1/auth/",
  "/api/v1/cart",
  "/api/v1/addresses",
  "/api/v1/notifications",
  "/api/v1/reviews",
  "/api/v1/users",
  "/api/v1/vendor/fcm-token",
  ASSISTANT_PATH,
];
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    // Read now: a mounted router shortens req.path while it answers
    const { path } = req;
    res.on("finish", () => {
      if (res.statusCode >= 400 || !req.auth) return;
      // An admin or DR may just have changed a staff account (password, status, role)
      if (["ADMIN", "DR"].includes(req.auth.role)) sessions.clear();
      if (!CACHE_NEUTRAL_PREFIXES.some((p) => path.startsWith(p))) invalidateCache();
    });
  }
  next();
});

// --- High-Speed In-Memory Cache (TTL: 60s) for Sub-Millisecond Page Loads ---
const memoryCache = new Map();
function getCached(key) {
  const item = memoryCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiry) {
    memoryCache.delete(key);
    return null;
  }
  return item.data;
}
function setCached(key, data, ttlMs = 60000) {
  memoryCache.set(key, { data, expiry: Date.now() + ttlMs });
}
function invalidateCache(prefix) {
  if (!prefix) {
    memoryCache.clear();
    publicCatalog.invalidate();
    drRegionResolver.clear();
  } else {
    for (const k of memoryCache.keys()) {
      if (k.startsWith(prefix)) memoryCache.delete(k);
    }
  }
}

// Health check (Coolify/Railway healthcheck): cheap DB round-trip, 503 when the DB is unreachable.
// See health.js: always answers within a few seconds, also when the database hangs.
const checkDbHealth = createHealthCheck(() => prisma.$queryRaw`SELECT 1`);
app.get(["/health", "/api/v1/health"], async (req, res) => {
  const h = await checkDbHealth();
  if (h.ok) {
    return res.json({ status: "ok", timestamp: new Date().toISOString(), memoryUsage: process.memoryUsage().heapUsed });
  }
  console.error("[health] DB check failed:", h.error);
  res.status(503).json({ status: "error", db: "unavailable", timestamp: new Date().toISOString() });
});

// Which environment this API runs as (set at boot from APP_ENV + the DB marker). Public, no secrets.
app.get("/api/v1/env", (req, res) => {
  res.json(getEnvInfo());
});

// Sandbox outbox (SMS/push that were not sent). 404 in production; ADMIN only elsewhere.
app.get("/api/v1/_staging/outbox", outbox.notInProduction(() => appEnv.isProduction()), requireAuth, requireRole("ADMIN"), outbox.listHandler);

// Database & Environment Diagnostic Check
app.get("/api/v1/db-check", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const hasDbUrl = !!process.env.DATABASE_URL;
  const dbHost = process.env.DATABASE_URL
    ? (process.env.DATABASE_URL.match(/@([^:/]+)/) || [])[1] || "configured"
    : "NOT_SET";
  const hasDirectUrl = !!process.env.DIRECT_URL;
  const hasJwt = !!process.env.JWT_SECRET;
  const hasSms = !!process.env.SMS_USERNAME && !!process.env.SMS_APIKEY;

  let dbStatus = "unknown";
  let userCount = 0;
  let dbError = null;

  try {
    userCount = await prisma.user.count();
    dbStatus = "connected";
  } catch (err) {
    dbStatus = "error";
    dbError = err.message;
  }

  res.json({
    status: dbStatus,
    hasDbUrl,
    dbHost,
    hasDirectUrl,
    hasJwt,
    hasSms,
    userCount,
    dbError,
  });
});

// Optional self-ping keep-alive for sleeping free-tier hosts (e.g. Render). Off unless KEEP_ALIVE_URL is set.
if (process.env.KEEP_ALIVE_URL) {
  setInterval(async () => {
    try {
      await fetch(`${process.env.KEEP_ALIVE_URL}/health`);
    } catch {
      // ignore ping errors
    }
  }, 8 * 60 * 1000);
}

// Coupon for checkout: only a coupon saved in the database is valid
const findCheckoutCoupon = (code) => prisma.coupon.findUnique({ where: { code } });

// Shown only while the banners table is empty
const bannersList = [
  {
    id: "b-1",
    tag: "",
    title: "",
    imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788936739/buildcitybanner.jpg",
    targetUrl: "/categories",
    isActive: true,
    displayOrder: 1,
  },
  {
    id: "b-2",
    tag: "",
    title: "",
    imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788938503/banner3.png",
    targetUrl: "/categories",
    isActive: true,
    displayOrder: 2,
  },
  {
    id: "b-3",
    tag: "",
    title: "",
    imageUrl: "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791021553/banner_6.png.png",
    targetUrl: "/categories",
    isActive: true,
    displayOrder: 3,
  },
];

// ⚡ Unified Public Storefront Catalog (1 Single HTTP Request for 0.05s Storefront Loading)
// Every read must succeed: a failed one is never shown as "no products" (see catalogCache.js)
async function buildPublicCatalog() {
  const [categories, regions, listings, coupons, masterProducts, dbBanners, marts] = await Promise.all([
    prisma.category.findMany({
      include: { subCategories: { orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    }),
    prisma.region.findMany({ orderBy: { name: "asc" } }),
    // Storefront only: approved, active listings of shops that are neither suspended nor soft-deleted
    prisma.vendorProduct.findMany({
      where: { approvalStatus: "APPROVED", isActive: true, vendor: { status: { not: "SUSPENDED" }, disabledAt: null } },
      include: {
        vendor: {
          select: {
            id: true,
            shopName: true,
            status: true,
            colorantRates: true,
            regionId: true,
            region: true,
          },
        },
        masterProduct: true,
      },
      orderBy: { submittedOn: "desc" },
    }),
    prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.productMaster.findMany({ include: { category: true, subCategory: true }, orderBy: { createdAt: "desc" } }),
    prisma.banner.findMany({ orderBy: { displayOrder: "asc" } }),
    listMarts(prisma),
  ]);

  return {
    categories,
    subCategories: categories.flatMap((cat) => (cat.subCategories || []).map((sc) => ({ ...sc, categoryName: cat.name }))),
    regions,
    listings,
    coupons: coupons.filter((c) => c.isActive === true),
    masterProducts,
    banners: dbBanners.length > 0 ? dbBanners : bannersList,
    marts,
    assistant: assistant.isOn,
  };
}
const publicCatalog = createCatalogCache({ build: buildPublicCatalog, ttlMs: () => 15 * 60 * 1000 });

app.get("/api/v1/public-catalog", async (req, res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  try {
    const { body, state } = await publicCatalog.get();
    res.setHeader("X-Cache", state);
    res.type("json").send(body);
  } catch {
    // Already logged by the cache
    res.setHeader("Retry-After", "5");
    res.status(503).json({ error: "Products could not be loaded. Please try again in a moment." });
  }
});

app.get("/api/v1/share/product/:id", sharePreview(publicCatalog));

// The listings of a deleted shop stay in the database for its past orders; nobody works with them any more
const OF_A_KEPT_SHOP = { vendor: { disabledAt: null } };
// A listing belongs to a district through its shop or its own region
const listingsInRegionsWhere = (regionIds) => ({
  ...OF_A_KEPT_SHOP,
  OR: [{ vendor: { regionId: { in: regionIds } } }, { regionId: { in: regionIds } }],
});

const CLOUD_SYNC_CACHE_TTL_MS = 15000;
const SYNC_ORDERS_PAGE_SIZE = 50;
const SYNC_USERS_PAGE_SIZE = 100;
// A deleted customer's row stays for their past orders, but is no longer in any list
const NOT_DELETED_USER = { status: { not: "DELETED" } };
const NEWEST_ADDRESS = { where: { archivedAt: null }, orderBy: { createdAt: "desc" }, take: 1, select: { street: true, city: true, state: true, pincode: true } };
const SYNC_USER_SELECT = {
  id: true, name: true, phone: true, email: true, role: true, status: true, productCount: true, createdAt: true,
  addresses: NEWEST_ADDRESS, _count: { select: { orders: true } },
};

// Single Unified Cloud Sync Endpoint (100% Real-time Live DB query for Staff and Partners)
app.get("/api/v1/cloud-sync", requireAuth, requireRole("ADMIN", "DR", "VENDOR"), async (req, res) => {
  const role = req.auth.role;
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  try {
    // Vendors only get their own shop and the orders that contain their items
    let ownVendor = null;
    if (role === "VENDOR") {
      ownVendor = await resolveOwnVendor(req);
      if (!ownVendor) {
        return res.status(403).json({ error: "Vendor profile not found for this account" });
      }
    }
    const isVendor = role === "VENDOR";
    // DRs get only their own district's team, shops and orders
    const drRegionIds = role === "DR" ? await resolveCallerDrRegionIds(req.auth) : null;
    // Only the admin dashboard reads orders, totals, coupons and banners from the sync
    const skipsSyncOrders = role !== "ADMIN";

    // Short per-role cache: a full sync reads almost every table, so many open dashboards (or a
    // client refresh bug) must not translate 1:1 into database egress. Any catalog/order mutation
    // clears the cache (see invalidateCache middleware), so staff still see changes immediately.
    // A DR's sync includes its own DR record, so DR entries are also keyed by caller
    const cacheKey = `cloud_sync_${role}_${ownVendor ? ownVendor.id : ""}_${drRegionIds ? `${req.auth.userId}_${[...drRegionIds].sort().join(",")}` : ""}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    const ordersScope = isVendor
      ? { items: { some: { vendorId: ownVendor.id } } }
      : drRegionIds ? ordersInRegionsWhere(drRegionIds) : {};

    // DRs see only their own DR record; vendors see none
    const drsWhere = role === "DR" ? drSelfWhere(req.auth) : undefined;
    // A list that can't be read fails the sync: an empty one would look like "no products". The dashboard keeps what it
    // has and asks again. Only the orders and totals, which it also loads by themselves, may be missing.
    const fetchPromises = [
      isVendor || (role === "DR" && !drsWhere) ? Promise.resolve([]) : prisma.dR.findMany({
        where: drsWhere ? { AND: [drsWhere, { disabledAt: null }] } : { disabledAt: null },
        include: { region: true, user: { select: { id: true, name: true, phone: true, email: true, role: true } } },
        orderBy: { joinedOn: "desc" },
      }).then((list) => list.map(({ password, ...safe }) => safe)),
      prisma.vendor.findMany({
        where: { ...(isVendor ? { id: ownVendor.id } : drRegionIds ? { regionId: { in: drRegionIds } } : {}), disabledAt: null },
        include: { region: true, user: { select: { id: true, name: true, phone: true, email: true, role: true } } },
        orderBy: { joinedOn: "desc" },
      }).then((list) => list.map(({ password, ...safe }) => safe)),
      prisma.productMaster.findMany({ include: { category: true, subCategory: true }, orderBy: { createdAt: "desc" } }),
      prisma.category.findMany({ include: { subCategories: { orderBy: { name: "asc" } } }, orderBy: { name: "asc" } }),
      prisma.region.findMany({ orderBy: { name: "asc" } }),
      // Orders: newest page plus every still-open order; older ones load via GET /orders?cursor=
      // Vendors and DRs skip this: their dashboards load orders and totals themselves
      // (/orders/vendor/:id, /orders, /orders/summary), so computing them here too
      // only slowed down the sync right after login.
      skipsSyncOrders ? Promise.resolve({ orders: [], nextCursor: null, hasMore: false }) : listOrders(
        { query: { limit: String(SYNC_ORDERS_PAGE_SIZE), includeOpen: "1" } },
        ordersScope,
        { include: STAFF_ORDER_INCLUDE }
      ).then((list) => ({
        nextCursor: list.nextCursor,
        hasMore: list.hasMore,
        orders: withVendorNames(list.orders).map((o) => ({
          ...o,
          items: o.items.filter((it) => !isVendor || it.vendorId === ownVendor.id),
        })),
      })).catch((err) => {
        console.error("Cloud sync orders error:", err);
        return { orders: [], nextCursor: null, hasMore: false };
      }),
      // Vendors only ever use their own listings and DRs only their district's; sending every shop's
      // catalog made this the slowest query in the sync and bloated the payload right after login.
      prisma.vendorProduct.findMany({
        where: isVendor
          ? { vendorId: ownVendor.id }
          : drRegionIds ? listingsInRegionsWhere(drRegionIds) : OF_A_KEPT_SHOP,
        include: {
          vendor: {
            select: {
              id: true,
              shopName: true,
              status: true,
              colorantRates: true,
              regionId: true,
              region: true,
            },
          },
          masterProduct: true,
        },
        orderBy: { submittedOn: "desc" },
      }),
      // Coupons and banners are unused on the vendor and DR dashboards
      skipsSyncOrders ? Promise.resolve([]) : prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }),
      skipsSyncOrders ? Promise.resolve([]) : prisma.banner.findMany({ orderBy: { displayOrder: "asc" } }),
      listMarts(prisma),
    ];

    fetchPromises.push(
      skipsSyncOrders ? Promise.resolve(null) : computeOrdersSummary(ordersScope).catch((err) => {
        console.error("Cloud sync summary error:", err);
        return null;
      })
    );

    if (role === "ADMIN") {
      fetchPromises.push(
        Promise.all([
          findPage(prisma.user, { where: NOT_DELETED_USER, select: SYNC_USER_SELECT }, { take: SYNC_USERS_PAGE_SIZE, cursor: null }),
          prisma.user.count({ where: NOT_DELETED_USER }),
          prisma.user.count({ where: { ...NOT_DELETED_USER, role: "CUSTOMER" } }),
          prisma.user.count({ where: { ...NOT_DELETED_USER, role: "CUSTOMER", addresses: { some: { archivedAt: null } } } }),
          prisma.user.count({ where: { ...NOT_DELETED_USER, role: "CUSTOMER", orders: { some: {} } } }),
        ]).catch((err) => {
          console.error("Cloud sync users error:", err);
          return [{ items: [], nextCursor: null, hasMore: false }, 0, 0, 0, 0];
        })
      );
    }

    const results = await Promise.all(fetchPromises);
    const [drs, vendors, masterProducts, categories, regions, ordersPage, listings, coupons, dbBanners, marts, ordersSummary, usersResult] = results;
    const [usersPage, usersTotal, customersTotal, withAddress, withOrders] = usersResult || [null, 0, 0, 0, 0];

    const subCategories = (categories || []).flatMap((cat) =>
      (cat.subCategories || []).map((sc) => ({ ...sc, categoryName: cat.name }))
    );

    const data = {
      drs,
      vendors,
      masterProducts,
      categories,
      subCategories,
      regions,
      orders: ordersPage.orders,
      ordersPage: { nextCursor: ordersPage.nextCursor, hasMore: ordersPage.hasMore, pageSize: SYNC_ORDERS_PAGE_SIZE },
      ordersSummary,
      listings,
      coupons: coupons || [],
      users: usersPage ? usersPage.items : [],
      usersPage: usersPage ? { nextCursor: usersPage.nextCursor, hasMore: usersPage.hasMore, total: usersTotal, customers: customersTotal, withAddress, withOrders } : null,
      banners: skipsSyncOrders ? [] : dbBanners && dbBanners.length > 0 ? dbBanners : bannersList,
      marts,
      assistant: assistant.isOn,
    };

    setCached(cacheKey, data, CLOUD_SYNC_CACHE_TTL_MS);
    res.setHeader("X-Cache", "MISS");
    res.json(data);
  } catch (err) {
    sendServerError(res, err);
  }
});

const checkPassword = fewAtOnce({ atOnce: 2, waiting: 40 });

// Password Login Endpoint — Phone & Password Login for Admin, DR, and Vendor Partners
app.post("/api/v1/auth/vendor/login", partnerLoginIpLimiter, partnerLoginLimiter, async (req, res) => {
  try {
    const { phone, password, fcmToken } = req.body;
    if (!phone || !password) {
      return res.status(400).json({ error: "Mobile number and Password are required." });
    }

    const rawPhone = String(phone);
    const phone10 = normalizeStaffPhone(rawPhone) || rawPhone.trim().replace(/\D/g, "");
    const cleanPassword = String(password).trim();
    // Legacy rows may store the phone exactly as typed, so the raw value is matched too
    const phones = [...new Set([phone10, rawPhone])];

    // The User for this phone, else the user behind a legacy DR/vendor row with that phone
    let user = phone10 ? await prisma.user.findUnique({ where: { phone: phone10 } }) : null;
    if (!user && rawPhone !== phone10) user = await prisma.user.findUnique({ where: { phone: rawPhone } });
    if (!user) {
      const legacyRow =
        (await prisma.dR.findFirst({ where: { phone: { in: phones } }, select: { userId: true } })) ||
        (await prisma.vendor.findFirst({ where: { phone: { in: phones } }, select: { userId: true } }));
      if (legacyRow) user = await prisma.user.findUnique({ where: { id: legacyRow.userId } });
    }
    const [dr, vendor] = user
      ? await Promise.all([
          prisma.dR.findFirst({
            where: { userId: user.id, disabledAt: null, status: { equals: "ACTIVE", mode: "insensitive" } },
            include: { user: true, region: true },
          }),
          prisma.vendor.findFirst({
            where: { userId: user.id, disabledAt: null, status: { in: ["APPROVED", "PENDING"] } },
            include: { region: true, user: true },
            orderBy: [{ status: "desc" }, { joinedOn: "desc" }], // an approved shop before a pending one
          }),
        ])
      : [null, null];

    // One generic 401 for every failure: unknown phone, wrong password, disabled/deleted/suspended accounts.
    // Only the right password learns that the shop is waiting for approval.
    const { busy, value: decision } = await checkPassword(() => decidePartnerLogin({ phone10, password: cleanPassword, user, dr, vendor }, (p, h) => bcrypt.compare(p, h)));
    if (busy) return res.status(503).json({ error: "Many people are signing in right now. Please try again in a moment." });
    if (decision.pending) {
      return res.status(403).json({ error: "Your BuildCity Partner application is waiting for approval. You can sign in once our team approves it.", code: "PENDING_APPROVAL" });
    }
    if (!decision.ok) {
      return res.status(401).json(PARTNER_LOGIN_ERROR);
    }

    if (decision.kind === "ADMIN") {
      const adminObj = {
        id: user.id,
        name: user.name || "Super Admin",
        phone: ADMIN_PHONE,
        role: "ADMIN",
        tokenVersion: user.tokenVersion || 1,
      };
      const token = issueToken(adminObj);

      return res.json({
        success: true,
        token,
        user: {
          id: adminObj.id,
          name: adminObj.name,
          phone: adminObj.phone,
          role: adminObj.role,
        },
      });
    }

    if (decision.kind === "DR") {
      const safeDr = stripPasswords(dr);
      const drUserObj = {
        id: user.id,
        name: dr.name || user.name || "District Representative",
        phone: phone10,
        role: "DR",
        regionId: dr.regionId || dr.region?.id,
        regionName: dr.region?.name,
        drInfo: safeDr,
        tokenVersion: user.tokenVersion || 1,
      };
      const token = issueToken(drUserObj);

      return res.json({
        success: true,
        token,
        user: drUserObj,
        dr: safeDr,
      });
    }

    const { password: _userPassword, ...safeUser } = user;
    const safeVendor = stripPasswords(vendor);
    const vendorUserObj = {
      ...safeUser,
      role: "VENDOR",
      vendorInfo: safeVendor,
      tokenVersion: user.tokenVersion || 1,
    };
    const token = issueToken(vendorUserObj);

    // FCM device token registration during login. saveToken() puts the token in its in-memory
    // map synchronously (so pushes work immediately), then persists it to the DB with several
    // round trips; those run in the background so they don't hold up the login response.
    const loginDeviceToken = cleanDeviceToken(fcmToken);
    if (loginDeviceToken) {
      const vId = vendor.id;
      const { saveToken } = require("./pushService");
      saveToken(vId, loginDeviceToken, phone10)
        .then(() => console.log(`✅ FCM device token saved during login for vendor ${vId}`))
        .catch((fcmErr) => console.warn("Login FCM save note:", fcmErr.message));
    }

    res.json({
      success: true,
      token,
      user: vendorUserObj,
      vendor: safeVendor,
    });
  } catch (err) {
    sendServerError(res, err, "Vendor login");
  }
});

// Coupons Endpoints with Prisma PostgreSQL DB
app.get("/api/v1/coupons", async (req, res) => {
  try {
    res.json(await prisma.coupon.findMany({ where: { isActive: true }, orderBy: { createdAt: "desc" } }));
  } catch (err) {
    // Not an empty list: the cart would take away a coupon that is still valid
    sendServerError(res, err, "List coupons");
  }
});

app.post("/api/v1/coupons", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { value, error } = readCoupon(req.body);
    if (error) return res.status(400).json({ error });
    res.status(201).json(await prisma.coupon.create({ data: value }));
  } catch (err) {
    if (err?.code === "P2002") return res.status(409).json({ error: "A coupon with this code already exists." });
    sendServerError(res, err, "Create coupon");
  }
});

app.patch("/api/v1/coupons/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const current = await prisma.coupon.findUnique({ where: { id: req.params.id } });
    if (!current) return res.status(404).json({ error: "Coupon not found" });
    const { value, error } = readCoupon(req.body, current);
    if (error) return res.status(400).json({ error });
    res.json(await prisma.coupon.update({ where: { id: current.id }, data: value }));
  } catch (err) {
    if (err?.code === "P2002") return res.status(409).json({ error: "A coupon with this code already exists." });
    sendServerError(res, err, "Update coupon");
  }
});

app.delete("/api/v1/coupons/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { count } = await prisma.coupon.deleteMany({ where: { id: req.params.id } });
    if (count === 0) return res.status(404).json({ error: "Coupon not found" });
    res.json({ success: true, message: "Coupon deleted" });
  } catch (err) {
    sendServerError(res, err, "Delete coupon");
  }
});

// Banners Endpoints with Supabase PostgreSQL Direct Sync
app.get("/api/v1/banners", async (req, res) => {
  try {
    const activeOnly = req.query.activeOnly === "true";
    const cacheKey = `banners_${activeOnly}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    let list = await prisma.banner.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: { displayOrder: "asc" },
    });

    if (list.length === 0) {
      list = activeOnly ? bannersList.filter((b) => b.isActive !== false) : bannersList;
    }
    setCached(cacheKey, list, 900000); // 15 mins
    res.setHeader("X-Cache", "MISS");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.json(list);
  } catch (err) {
    sendServerError(res, err);
  }
});

// The admin sees the built-in banners while the table is empty, so they are saved before the first change to any of them
async function saveBuiltInBanners() {
  if ((await prisma.banner.count()) === 0) await prisma.banner.createMany({ data: bannersList, skipDuplicates: true });
}

app.post("/api/v1/banners", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { tag, title, imageUrl, targetUrl, isActive, displayOrder } = req.body;
  if (!imageUrl || !imageUrl.trim()) {
    return res.status(400).json({ error: "Banner Image URL is required" });
  }

  try {
    await saveBuiltInBanners();
    const cleanOrder = Number(displayOrder) || (await prisma.banner.count()) + 1;
    const created = await prisma.banner.create({
      data: {
        // Shown over the picture only when the admin wrote something
        tag: String(tag ?? "").trim(),
        title: String(title ?? "").trim(),
        imageUrl: imageUrl.trim(),
        targetUrl: targetUrl ? targetUrl.trim() : "/categories",
        isActive: isActive !== false,
        displayOrder: cleanOrder,
      },
    });

    invalidateCache();

    console.log(`✅ Banner created directly in Supabase DB: "${created.title}" (${created.id})`);
    return res.status(201).json(created);
  } catch (err) {
    sendServerError(res, err, "Create banner");
  }
});

app.patch("/api/v1/banners/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { id } = req.params;
  const { tag, title, imageUrl, targetUrl, isActive, displayOrder } = req.body;

  const updateData = {
    ...(tag !== undefined ? { tag: tag.trim() } : {}),
    ...(title !== undefined ? { title: title.trim() } : {}),
    ...(imageUrl !== undefined ? { imageUrl: imageUrl.trim() } : {}),
    ...(targetUrl !== undefined ? { targetUrl: targetUrl.trim() } : {}),
    ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
    ...(displayOrder !== undefined ? { displayOrder: Number(displayOrder) } : {}),
  };

  try {
    await saveBuiltInBanners();
    const result = await prisma.banner.update({ where: { id }, data: updateData });
    invalidateCache();

    console.log(`✅ Banner ${id} updated live in Supabase DB: isActive=${result.isActive}, title="${result.title}"`);
    return res.json(result);
  } catch (err) {
    sendServerError(res, err, "Update banner");
  }
});

app.delete("/api/v1/banners/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { id } = req.params;
  try {
    await saveBuiltInBanners();
    const { count } = await prisma.banner.deleteMany({ where: { id } });
    if (count === 0) return res.status(404).json({ error: "Banner not found" });
    invalidateCache();
    res.json({ success: true, deleted: true });
  } catch (err) {
    sendServerError(res, err, "Delete banner");
  }
});

// ==========================================
// WALLET & REWARDS SYSTEM CONFIGURATION & APIS
// ==========================================

const DEFAULT_WALLET_SETTINGS = {
  id: "wallet_config",
  referralEnabled: true,
  cashbackEnabled: true,
  cashbackType: "PERCENTAGE", // "PERCENTAGE" or "FLAT"
  cashbackValue: 2.0,
  minOrderForCashback: 5000.0,
  maxCashbackCap: 500.0,
  referralRewardType: "PERCENTAGE", // "PERCENTAGE" or "FLAT"
  referrerReward: 2.0, // 2% of first delivered order value in PERCENTAGE mode, or flat ₹ amount
  maxReferralRewardCap: 1000.0,
  refereeRewardType: "FLAT", // "FLAT" or "PERCENTAGE"
  refereeReward: 50.0,
  walletRedeemEnabled: true,
  maxWalletUsagePercent: 10.0,
  maxWalletUsageFlat: 500.0,
  freeDeliveryEnabled: true,
  freeDeliveryMinAmount: 2000.0,
};

// In-memory cache for wallet settings for lightning fast responses
let cachedWalletSettings = { ...DEFAULT_WALLET_SETTINGS };

// Helper to get active wallet settings
async function getActiveWalletSettings() {
  try {
    let settings = await prisma.appSetting.findUnique({
      where: { id: "wallet_config" },
    }).catch(() => null);

    if (!settings) {
      settings = await prisma.appSetting.create({
        data: { ...DEFAULT_WALLET_SETTINGS },
      }).catch(() => null);
    }

    if (settings) {
      cachedWalletSettings = {
        ...DEFAULT_WALLET_SETTINGS,
        ...settings,
        cashbackValue: Number(settings.cashbackValue),
        minOrderForCashback: Number(settings.minOrderForCashback),
        maxCashbackCap: Number(settings.maxCashbackCap),
        referralRewardType: settings.referralRewardType || "PERCENTAGE",
        referrerReward: Number(settings.referrerReward),
        maxReferralRewardCap: Number(settings.maxReferralRewardCap ?? 1000),
        refereeRewardType: settings.refereeRewardType || "FLAT",
        refereeReward: Number(settings.refereeReward),
        maxWalletUsagePercent: Number(settings.maxWalletUsagePercent),
        maxWalletUsageFlat: Number(settings.maxWalletUsageFlat),
        freeDeliveryEnabled: settings.freeDeliveryEnabled !== undefined ? Boolean(settings.freeDeliveryEnabled) : true,
        freeDeliveryMinAmount: Number(settings.freeDeliveryMinAmount ?? DEFAULT_WALLET_SETTINGS.freeDeliveryMinAmount),
      };
    }
  } catch (err) {
    console.warn("Wallet settings fallback to defaults:", err.message);
  }
  return cachedWalletSettings;
}

// 1. Get Wallet & Rewards settings (Accessible by frontend and admin)
app.get("/api/v1/settings/wallet", async (req, res) => {
  try {
    const settings = await getActiveWalletSettings();
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.json(settings);
  } catch {
    res.json(DEFAULT_WALLET_SETTINGS);
  }
});

// 2. Admin: Update Wallet & Rewards settings
app.put("/api/v1/admin/wallet-settings", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const {
      referralEnabled,
      cashbackEnabled,
      cashbackValue,
      minOrderForCashback,
      maxCashbackCap,
      referrerReward,
      maxReferralRewardCap,
      refereeRewardType,
      refereeReward,
      walletRedeemEnabled,
      maxWalletUsagePercent,
      maxWalletUsageFlat,
      freeDeliveryEnabled,
      freeDeliveryMinAmount,
    } = req.body;

    const current = await getActiveWalletSettings();
    // 0 is a real value. A field that wasn't sent keeps its value; anything that isn't a number is refused.
    const amount = (sent, saved, label) => {
      if (sent === undefined) return saved;
      const n = sent === null || String(sent).trim() === "" ? NaN : Number(sent);
      if (!Number.isFinite(n) || n < 0) throw new ClientError(`${label} must be a number, 0 or more.`);
      return n;
    };
    const percent = (sent, saved, label) => {
      const n = amount(sent, saved, label);
      if (sent !== undefined && n > 100) throw new ClientError(`${label} can't be more than 100%.`);
      return n;
    };
    const newRefereeType = refereeRewardType === undefined ? current.refereeRewardType : refereeRewardType === "PERCENTAGE" ? "PERCENTAGE" : "FLAT";
    const flag = (sent, saved) => (sent === undefined ? saved : Boolean(sent));

    const updatedData = {
      referralEnabled: flag(referralEnabled, current.referralEnabled),
      cashbackEnabled: flag(cashbackEnabled, current.cashbackEnabled),
      cashbackType: "PERCENTAGE",
      cashbackValue: percent(cashbackValue, current.cashbackValue, "Cashback"),
      minOrderForCashback: amount(minOrderForCashback, current.minOrderForCashback, "Minimum order for cashback"),
      maxCashbackCap: amount(maxCashbackCap, current.maxCashbackCap, "Maximum cashback"),
      referralRewardType: "PERCENTAGE",
      referrerReward: percent(referrerReward, current.referrerReward, "Referral reward"),
      maxReferralRewardCap: amount(maxReferralRewardCap, current.maxReferralRewardCap, "Maximum referral reward"),
      refereeRewardType: newRefereeType,
      refereeReward: (newRefereeType === "PERCENTAGE" ? percent : amount)(refereeReward, current.refereeReward, "New customer reward"),
      walletRedeemEnabled: flag(walletRedeemEnabled, current.walletRedeemEnabled),
      maxWalletUsagePercent: percent(maxWalletUsagePercent, current.maxWalletUsagePercent, "Wallet use per order"),
      maxWalletUsageFlat: amount(maxWalletUsageFlat, current.maxWalletUsageFlat, "Wallet use per order (₹)"),
      freeDeliveryEnabled: flag(freeDeliveryEnabled, current.freeDeliveryEnabled),
      freeDeliveryMinAmount: amount(freeDeliveryMinAmount, current.freeDeliveryMinAmount, "Free delivery minimum"),
    };

    // A failed save must reach the admin, so it is not caught here
    await prisma.appSetting.upsert({
      where: { id: "wallet_config" },
      update: updatedData,
      create: { id: "wallet_config", ...updatedData },
    });

    cachedWalletSettings = {
      ...updatedData,
      id: "wallet_config",
      updatedAt: new Date().toISOString(),
    };

    console.log("✅ Admin updated Wallet & Rewards Settings successfully (Referral % active)");
    res.json({ success: true, settings: cachedWalletSettings });
  } catch (err) {
    sendServerError(res, err);
  }
});

// Helper: Calculate realtime wallet balance dynamically from the transactions ledger
// strict: throw when it can't be read, instead of answering 0 (checkout must not ignore the wallet silently)
async function getRealtimeWalletBalance(userId, { strict = false } = {}) {
  if (!userId) return 0;
  try {
    return await readWalletBalance(prisma, userId);
  } catch (err) {
    if (strict) throw err;
    console.warn("Realtime wallet calculation note:", err.message);
    return 0;
  }
}

// 3. Admin: Search Users with Wallet Balances
app.get("/api/v1/admin/wallet-users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { search = "" } = req.query;
    const cleanSearch = String(search).trim();

    let whereClause = { ...NOT_DELETED_USER, role: "CUSTOMER" };
    if (cleanSearch) {
      whereClause = {
        ...whereClause,
        OR: [
          { phone: { contains: cleanSearch, mode: "insensitive" } },
          { name: { contains: cleanSearch, mode: "insensitive" } },
          { referralCode: { contains: cleanSearch, mode: "insensitive" } },
        ],
      };
    }

    const users = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        name: true,
        phone: true,
        walletBalance: true,
        referralCode: true,
        referredBy: true,
        createdAt: true,
        walletTransactions: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }).catch(() => []);

    const formatted = users.map((u) => ({
      ...u,
      walletBalance: Number(u.walletBalance) || 0,
      walletTransactions: (u.walletTransactions || []).map((t) => ({
        ...t,
        amount: Number(t.amount) || 0,
      })),
    }));

    res.json(formatted);
  } catch (err) {
    sendServerError(res, err);
  }
});


// Admin: Get Referral Network for a user (Upline referrer & Downline referees)
app.get("/api/v1/admin/referral-network/:userId", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        phone: true,
        referralCode: true,
        referredBy: true,
        walletBalance: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "Customer not found" });
    }

    // 1. Upline: Who referred this customer?
    let referrer = null;
    if (user.referredBy) {
      referrer = await prisma.user.findFirst({
        where: {
          OR: [
            { id: user.referredBy },
            { referralCode: user.referredBy },
          ],
        },
        select: {
          id: true,
          name: true,
          phone: true,
          referralCode: true,
          createdAt: true,
          walletBalance: true,
        },
      });
    }

    // 2. Downline: Who did this customer refer?
    const referees = await prisma.user.findMany({
      where: {
        OR: [
          { referredBy: user.id },
          ...(user.referralCode ? [{ referredBy: user.referralCode }] : []),
        ],
      },
      select: {
        id: true,
        name: true,
        phone: true,
        referralCode: true,
        walletBalance: true,
        createdAt: true,
        orders: {
          select: {
            id: true,
            status: true,
            totalAmount: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
      orderBy: { createdAt: "desc" },
    });

    // 3. Referral commissions earned from wallet transactions
    const referralEarnings = await prisma.walletTransaction.findMany({
      where: {
        userId: user.id,
        type: { in: ["REFERRAL", "REFERRAL_BONUS"] },
      },
      select: {
        id: true,
        amount: true,
        description: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }).catch(() => []);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        referralCode: user.referralCode,
        walletBalance: Number(user.walletBalance) || 0,
        createdAt: user.createdAt,
      },
      referrer: referrer
        ? {
            id: referrer.id,
            name: referrer.name,
            phone: referrer.phone,
            referralCode: referrer.referralCode,
            walletBalance: Number(referrer.walletBalance) || 0,
            createdAt: referrer.createdAt,
          }
        : null,
      referees: referees.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        referralCode: r.referralCode,
        walletBalance: Number(r.walletBalance) || 0,
        createdAt: r.createdAt,
        orderCount: (r.orders || []).length,
        deliveredOrdersCount: (r.orders || []).filter((o) => o.status === "DELIVERED").length,
      })),
      totalReferredCount: referees.length,
      referralEarnings: referralEarnings.map((e) => ({
        ...e,
        amount: Number(e.amount) || 0,
      })),
    });
  } catch (err) {
    sendServerError(res, err);
  }
});

// Admin: Get Full Wallet Transaction History for a user
app.get("/api/v1/admin/wallet-history/:userId", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        phone: true,
        walletBalance: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const transactions = await prisma.walletTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    res.json({
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        walletBalance: Number(user.walletBalance) || 0,
      },
      transactions: transactions.map((t) => ({
        ...t,
        amount: Number(t.amount) || 0,
      })),
    });
  } catch (err) {
    sendServerError(res, err);
  }
});

// 4. Admin: Manual Wallet Adjustment (+Credit / -Debit)
app.post("/api/v1/admin/wallet-adjust", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { userId, amount, action = "CREDIT", reason = "Admin Manual Adjustment" } = req.body;
    const cleanAmount = Math.round(Math.abs(Number(amount)) * 100) / 100;

    if (!userId || !Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      return res.status(400).json({ error: "Valid userId and positive amount required" });
    }

    const isDebit = action === "DEBIT";
    const { newBalance, transaction } = await adjustWallet(prisma, {
      userId: String(userId),
      amount: isDebit ? -cleanAmount : cleanAmount,
      description: String(reason || "").trim() || `Admin ${isDebit ? "deducted" : "credited"} ₹${cleanAmount}`,
    });

    res.json({
      success: true,
      newBalance,
      transaction: { ...transaction, amount: Number(transaction.amount) },
    });
  } catch (err) {
    sendServerError(res, err);
  }
});

// Helper: Generate unique 6-character referral code (e.g. BC7842)
async function generateUniqueReferralCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 5; attempt++) {
    let code = "BC";
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const existing = await prisma.user.findUnique({ where: { referralCode: code } }).catch(() => null);
    if (!existing) return code;
  }
  return "BC" + Math.floor(1000 + Math.random() * 9000);
}

// 5. Customer: Get Own Wallet Balance & Passbook Transactions
app.get("/api/v1/wallet", requireAuth, async (req, res) => {
  try {
    if (req.auth.role !== "CUSTOMER") {
      return res.status(403).json({ error: "BuildCity Wallet is exclusively for Customer accounts." });
    }

    let user = await prisma.user.findUnique({
      where: { id: req.auth.userId },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        walletBalance: true,
        referralCode: true,
        referredBy: true,
      },
    });

    if (!user || user.role !== "CUSTOMER") {
      return res.status(404).json({ error: "Customer account not found" });
    }

    // Auto-generate referral code for existing customer if missing
    if (!user.referralCode) {
      const code = await generateUniqueReferralCode();
      user = await prisma.user.update({
        where: { id: user.id },
        data: { referralCode: code },
        select: {
          id: true,
          name: true,
          phone: true,
          walletBalance: true,
          referralCode: true,
          referredBy: true,
        },
      }).catch(() => user);
    }

    const transactions = await prisma.walletTransaction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    }).catch(() => []);

    const realtimeBalance = await getRealtimeWalletBalance(user.id);
    const settings = await getActiveWalletSettings();

    res.json({
      success: true,
      balance: realtimeBalance,
      referralCode: user.referralCode,
      referredBy: user.referredBy,
      settings: {
        referralEnabled: settings.referralEnabled,
        cashbackEnabled: settings.cashbackEnabled,
        cashbackType: settings.cashbackType,
        cashbackValue: settings.cashbackValue,
        minOrderForCashback: settings.minOrderForCashback,
        maxCashbackCap: settings.maxCashbackCap,
        referralRewardType: settings.referralRewardType,
        referrerReward: settings.referrerReward,
        maxReferralRewardCap: settings.maxReferralRewardCap,
        refereeRewardType: settings.refereeRewardType,
        refereeReward: settings.refereeReward,
        walletRedeemEnabled: settings.walletRedeemEnabled,
        maxWalletUsagePercent: settings.maxWalletUsagePercent,
        maxWalletUsageFlat: settings.maxWalletUsageFlat,
        freeDeliveryEnabled: settings.freeDeliveryEnabled !== false,
        freeDeliveryMinAmount: settings.freeDeliveryMinAmount,
      },
      transactions: transactions.map((t) => ({
        ...t,
        amount: Number(t.amount) || 0,
      })),
    });
  } catch (err) {
    sendServerError(res, err);
  }
});

// 6. Validate Referral Code (During Signup or Profile)
app.post("/api/v1/wallet/validate-code", async (req, res) => {
  try {
    const { code } = req.body;
    if (!code || !String(code).trim()) {
      return res.status(400).json({ valid: false, error: "Referral code required" });
    }

    const clean = String(code).trim().toUpperCase();
    const referrer = await prisma.user.findFirst({
      where: { referralCode: clean },
      select: { id: true },
    }).catch(() => null);

    if (!referrer) {
      return res.status(404).json({ valid: false, error: "Invalid referral code" });
    }

    const settings = await getActiveWalletSettings();

    res.json({
      valid: true,
      code: clean,
      // Never the customer's name: anybody can ask this. Older apps show the text.
      referrerName: "BuildCity Member",
      rewardAmount: settings.refereeReward,
    });
  } catch (err) {
    sendServerError(res, err);
  }
});

const { sendRealSMSOTP } = require("./smsService");

// 1. AUTHENTICATION & USERS ENDPOINTS (INSTANT HIGH SPEED OPTIMIZED)
app.post("/api/v1/auth/otp/request", otpRequestIpLimiter, otpRequestLimiter, async (req, res) => {
  const { phone } = req.body || {};
  const type = req.body?.type ?? "login";
  if (typeof type !== "string" || !ALLOWED_OTP_TYPES.includes(type)) {
    return res.status(400).json({ error: "Invalid request type" });
  }
  if (!isValidPhoneInput(phone)) {
    return res.status(400).json({ error: "Valid 10-digit phone number required" });
  }
  const phone10 = normalizePhone(phone);

  try {
    // Off-production only the reserved test numbers may request an OTP (no real user is ever messaged).
    if (!appEnv.isProduction() && !TEST_PHONE_RE.test(phone10)) {
      return res.status(403).json({ error: "Staging: use a test number" });
    }

    const isSpecial = SPECIAL_PHONES.includes(phone10);
    const existingUser = isSpecial
      ? null
      : await prisma.user.findUnique({ where: { phone: phone10 }, select: { role: true } });

    const plan = planOtpRequest({
      phone10,
      type,
      existingRole: existingUser ? existingUser.role : null,
      isSpecial,
      canReset: type === "forgot_password" && !!(await findPartnerForReset(prisma, phone10)),
      legacyHints: legacyOtpHints(),
    });
    if (!plan.issue) return res.status(plan.status).json(plan.body);

    // Cryptographically secure OTP (Math.random is predictable)
    const generatedOtp = appEnv.isProduction() ? crypto.randomInt(100000, 1000000).toString() : STAGING_OTP;

    // Debounce: prevent duplicate SMS if OTP was already dispatched in last 15 seconds
    const recentOtp = await prisma.oTPVerification.findFirst({
      where: {
        phone: phone10,
        createdAt: { gte: new Date(Date.now() - 15 * 1000) },
      },
      orderBy: { createdAt: "desc" },
    }).catch(() => null);

    if (recentOtp) {
      return res.status(plan.status).json(plan.body);
    }

    if (!smsCap.take({ isNew: !existingUser })) {
      return res.status(503).json({ error: "We can't send OTPs right now. Please try again after some time." });
    }

    // Save the new OTP (hashed) before responding so verify never races
    try {
      await saveOtp(prisma, phone10, hashOtp(phone10, generatedOtp), new Date(Date.now() + OTP_TTL_MS));
    } catch (e) {
      console.error("[otp] could not save OTP row:", e.message);
      return sendServerError(res, e, "OTP dispatch");
    }

    // Dispatch Live SMS via parallel fastest-gateway in background
    sendRealSMSOTP(phone10, generatedOtp).catch((smsErr) => {
      console.warn("[Background SMS Notice]:", smsErr.message);
    });

    // Instant Response to Frontend (<100ms) so OTP entry screen opens immediately
    return res.status(plan.status).json(plan.body);
  } catch (err) {
    sendServerError(res, err, "OTP dispatch");
  }
});

app.post("/api/v1/auth/otp/verify", otpVerifyLimiter, async (req, res) => {
  const { phone, otp, name } = req.body || {};
  if (!phone || otp === undefined || otp === null || otp === "" || !["string", "number"].includes(typeof otp)) {
    return res.status(400).json({ error: "Phone and OTP required" });
  }
  const phone10 = normalizePhone(phone);
  if (phone10.length !== 10) return res.status(400).json({ error: "Phone and OTP required" });
  const code = String(otp).trim();
  // Older apps send the name along. One that can't be used is left out: the customer is asked for it afterwards.
  const newName = nameError(name) ? "" : realName(name);

  try {
    const row = await checkOtp(prisma, phone10, code);
    // One-time use: a concurrent verify with the same code gets 401
    if (!row || !(await consumeOtp(prisma, row, phone10))) {
      return res.status(401).json({ error: OTP_GENERIC_ERROR });
    }

    // Fast Indexed User Lookup
    let user = await prisma.user.findUnique({
      where: { phone: phone10 },
    });

    // A disabled account gets the same answer as a wrong code
    if (user && !isActiveStatus(user.status)) {
      return res.status(401).json({ error: OTP_GENERIC_ERROR });
    }

    // Block Staff accounts if found
    if (user && ["ADMIN", "DR", "VENDOR"].includes(user.role)) {
      return res.status(403).json({ error: STAFF_NUMBER_ERROR, isStaffBlocked: true });
    }

    if (user) {
      // If customer provided a new/updated name during registration, save it
      const updates = {};
      if (newName && user.name !== newName) updates.name = newName;
      if (req.body.preferredRegionId && !user.preferredRegionId) {
        updates.preferredRegionId = req.body.preferredRegionId;
        updates.preferredRegionName = req.body.preferredRegionName || "Varanasi";
      }
      if (!user.referralCode) {
        updates.referralCode = await generateUniqueReferralCode();
      }
      if (Object.keys(updates).length > 0) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: updates,
        }).catch(() => user);
      }
    } else {
      // Create new user in DB with exact Name, preferred region, and referral code
      const customerName = newName || `Customer ${phone10.slice(-4)}`;
      const myRefCode = await generateUniqueReferralCode();

      // Check if a valid referral code was passed during signup
      let referrerId = null;
      const cleanRefInput = req.body.referralCode ? String(req.body.referralCode).trim().toUpperCase() : null;
      if (cleanRefInput) {
        const referrerUser = await prisma.user.findFirst({
          where: { referralCode: cleanRefInput },
          select: { id: true },
        }).catch(() => null);
        if (referrerUser && referrerUser.id) {
          referrerId = referrerUser.id;
          console.log(`🤝 Linked a new customer to referrer ${referrerId}`);
        }
      }

      user = await prisma.user.create({
        data: {
          phone: phone10,
          name: customerName,
          role: "CUSTOMER",
          preferredRegionId: req.body.preferredRegionId || null,
          preferredRegionName: req.body.preferredRegionName || null,
          referralCode: myRefCode,
          referredBy: referrerId,
          tokenVersion: 1,
        },
      });
    }

    const token = issueToken(user);

    return res.json({
      success: true,
      token,
      user: stripPasswords(user),
    });
  } catch (err) {
    sendServerError(res, err, "OTP verify");
  }
});

// Fetch Current Authenticated User Profile (Zero PII in URL)
app.get("/api/v1/users/me", requireAuth, async (req, res) => {
  try {
    // No .catch here: a DB error must be a 500, never a 401 that logs a healthy session out
    let user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
    if (!user && req.auth.phone) {
      user = await prisma.user.findUnique({ where: { phone: req.auth.phone } });
    }

    // A staff session from before a password reset or suspension must not get a fresh token
    if (user && user.role !== "CUSTOMER" && !isCurrent(user, req.auth)) {
      return res.status(401).json(SESSION_EXPIRED_BODY);
    }
    // Disabled, converted or deleted accounts: the token is not refreshed (no silent role change)
    if (user && (!isActiveStatus(user.status) || user.role !== req.auth.role)) {
      return res.status(401).json(SESSION_EXPIRED_BODY);
    }
    // No account row (every role, ADMIN included): never mint a synthetic profile or a fresh token
    if (!user) {
      return res.status(401).json(SESSION_EXPIRED_BODY);
    }

    // Always attach DR profile details if user has DR role
    if (req.auth.role === "DR" || user?.role === "DR") {
      const dr = await prisma.dR.findFirst({
        where: {
          OR: [
            ...(req.auth.userId ? [{ id: req.auth.userId }, { userId: req.auth.userId }] : []),
            ...(user?.id ? [{ id: user.id }, { userId: user.id }] : []),
            ...(req.auth.phone ? [{ phone: req.auth.phone }] : []),
            ...(user?.phone ? [{ phone: user.phone }] : []),
          ],
          disabledAt: null,
          status: { equals: "ACTIVE", mode: "insensitive" },
        },
        include: { region: true, user: true },
      });
      if (!dr) return res.status(401).json(SESSION_EXPIRED_BODY);

      if (dr || user) {
        const safeDr = stripPasswords(dr);
        const baseUser = user || dr?.user || {};
        const { password: _dp, ...safeUser } = baseUser;
        const drPayload = {
          ...safeUser,
          id: safeUser.id || dr?.userId || dr?.id || req.auth.userId,
          name: safeUser.name || dr?.name || "DR Partner",
          phone: safeUser.phone || dr?.phone || req.auth.phone,
          role: "DR",
          regionId: safeUser.regionId || dr?.regionId || dr?.region?.id,
          regionName: safeUser.regionName || dr?.region?.name,
          drInfo: safeDr,
        };
        const refreshedToken = issueToken(drPayload);
        return res.json({
          ...drPayload,
          token: refreshedToken,
        });
      }
    }

    // Always attach Vendor profile details if user has VENDOR role
    if (req.auth.role === "VENDOR" || user?.role === "VENDOR") {
      const vendor = await prisma.vendor.findFirst({
        where: {
          OR: [
            ...(req.auth.userId ? [{ id: req.auth.userId }, { userId: req.auth.userId }] : []),
            ...(user?.id ? [{ id: user.id }, { userId: user.id }] : []),
            ...(req.auth.phone ? [{ phone: req.auth.phone }] : []),
            ...(user?.phone ? [{ phone: user.phone }] : []),
          ],
          disabledAt: null,
          status: "APPROVED",
        },
        include: { region: true, user: true },
      });
      if (!vendor) return res.status(401).json(SESSION_EXPIRED_BODY);

      if (vendor || user) {
        const safeVendor = stripPasswords(vendor);
        const baseUser = user || vendor?.user || {};
        const { password: _vp, ...safeUser } = baseUser;
        const vendorPayload = {
          ...safeUser,
          id: safeUser.id || vendor?.userId || vendor?.id || req.auth.userId,
          name: safeUser.name || vendor?.ownerName || vendor?.shopName || "Vendor Partner",
          phone: safeUser.phone || vendor?.phone || req.auth.phone,
          role: "VENDOR",
          regionId: safeUser.regionId || vendor?.regionId || vendor?.region?.id,
          regionName: safeUser.regionName || vendor?.region?.name,
          vendorInfo: safeVendor,
        };
        const refreshedToken = issueToken(vendorPayload);
        return res.json({
          ...vendorPayload,
          token: refreshedToken,
        });
      }
    }

    if (user.role === "CUSTOMER") {
      if (!user.referralCode) {
        const code = await generateUniqueReferralCode();
        user = await prisma.user.update({
          where: { id: user.id },
          data: { referralCode: code },
        }).catch(() => user);
      }
      const realtimeBal = await getRealtimeWalletBalance(user.id);
      user.walletBalance = realtimeBal;
    }

    const { password, ...safeUser } = user;
    const refreshedToken = issueToken({ ...safeUser, role: req.auth.role || safeUser.role });
    res.json({ ...safeUser, token: refreshedToken });
  } catch (err) {
    sendServerError(res, err);
  }
});

// Fetch Cloud Cart from Database for Logged-In User
app.get("/api/v1/cart", requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
    if (!user) return res.status(404).json({ error: "User not found", invalidSession: true, cartItems: [] });
    const cartItems = Array.isArray(user.cartItems) ? user.cartItems : [];
    res.json({ success: true, cartItems });
  } catch (err) {
    console.warn("Fetch cart error (handled):", err.message);
    res.status(503).json({ success: false, error: "Your cart could not be loaded. Please try again." });
  }
});

// Sync and Save Cart to Database for Logged-In User
app.put("/api/v1/cart", requireAuth, async (req, res) => {
  try {
    const { items } = req.body;
    const safeItems = Array.isArray(items) ? items : [];
    const updated = await prisma.user.update({
      where: { id: req.auth.userId },
      data: { cartItems: safeItems },
      select: { cartItems: true },
    });
    res.json({ success: true, cartItems: updated.cartItems });
  } catch (err) {
    if (err.code === "P2025") {
      return res.status(404).json({ error: "User not found", invalidSession: true, success: false });
    }
    console.warn("Save cart warning (handled):", err.message);
    res.json({ success: false, error: "Cart sync delayed" });
  }
});

// Update Preferred Delivery Region in Supabase PostgreSQL
app.patch("/api/v1/users/preferred-region", requireAuth, async (req, res) => {
  try {
    const { regionId, regionName } = req.body;
    if (!regionId && !regionName) {
      return res.status(400).json({ error: "Region ID or Name is required" });
    }

    const user = await prisma.user.update({
      where: { id: req.auth.userId },
      data: {
        preferredRegionId: regionId || undefined,
        preferredRegionName: regionName || undefined,
      },
    });

    const { password, ...safeUser } = user;
    res.json({ success: true, user: safeUser });
  } catch (err) {
    console.error("Update preferred region error:", err);
    sendServerError(res, err);
  }
});

// Fetch User Profile by Phone Number from Supabase PostgreSQL
app.get("/api/v1/users/by-phone/:phone", requireAuth, requireSelfOrAdmin((req) => req.params.phone), async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { phone: req.params.phone } });
    if (!user) return res.status(404).json({ error: "User not found" });
    const { password, ...safeUser } = user;
    res.json(safeUser);
  } catch (err) {
    sendServerError(res, err);
  }
});

// Update Profile (Name, Email, Preferred Region) in Supabase PostgreSQL
app.put("/api/v1/users/profile", requireAuth, async (req, res) => {
  try {
    const { name, email, preferredRegionId, preferredRegionName } = req.body || {};
    const problem = (name !== undefined && nameError(name)) || (email !== undefined && emailError(email));
    if (problem) return res.status(400).json({ error: problem });

    // Always act on the authenticated account (never on a phone number from the request body)
    let user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
    if (!user && req.auth.phone) {
      user = await prisma.user.findUnique({ where: { phone: req.auth.phone } });
    }
    if (!user || !isActiveStatus(user.status)) {
      return res.status(404).json({ error: "User not found", invalidSession: true });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: name !== undefined ? realName(name) : user.name,
          email: email !== undefined ? String(email || "").trim() || null : user.email,
          ...(preferredRegionId ? { preferredRegionId } : {}),
          ...(preferredRegionName ? { preferredRegionName } : {}),
        },
      });
    }

    const { password, ...safeUser } = user;
    res.json({ success: true, user: safeUser });
  } catch (err) {
    sendServerError(res, err, "Profile update");
  }
});

// The form a new customer fills in after the first OTP. A referral code counts only here, once, before the account has
// a name or an order, and only from a customer who joined earlier: the same limits as a code given at sign-up.
app.post("/api/v1/users/onboarding", requireAuth, requireRole("CUSTOMER"), async (req, res) => {
  try {
    const problem = nameError(req.body?.name);
    if (problem) return res.status(400).json({ error: problem, field: "name" });
    const code = String(req.body.referralCode ?? "").trim().toUpperCase();

    const user = await prisma.user.findUnique({ where: { id: req.auth.userId } });
    if (!user || !isActiveStatus(user.status)) {
      return res.status(404).json({ error: "User not found", invalidSession: true });
    }

    let referredBy = null;
    if (code) {
      const taken = user.referredBy || realName(user.name) || (await prisma.order.count({ where: { customerId: user.id } })) > 0;
      if (taken) return res.status(400).json({ error: "A referral code can only be added when you join.", field: "referralCode" });
      const referrer = await prisma.user.findFirst({ where: { referralCode: code, createdAt: { lt: user.createdAt } }, select: { id: true } });
      if (!referrer || referrer.id === user.id) {
        return res.status(400).json({ error: "This referral code was not found. Correct it, or leave the box empty.", field: "referralCode" });
      }
      referredBy = referrer.id;
    }

    const saved = await prisma.user.update({
      where: { id: user.id },
      data: { name: realName(req.body.name), ...(referredBy ? { referredBy } : {}) },
    });
    const { password, ...safeUser } = saved;
    res.json({ success: true, user: safeUser });
  } catch (err) {
    sendServerError(res, err, "Onboarding");
  }
});

// People whose name, number or referral code contains what the admin typed; a number may have spaces or +91 in it
function userMatching(typed) {
  const text = typeof typed === "string" ? typed.trim().slice(0, 60) : "";
  if (!text) return {};
  const digits = text.replace(/\D/g, "").slice(-10);
  return {
    OR: [
      { name: { contains: text, mode: "insensitive" } },
      { referralCode: { contains: text, mode: "insensitive" } },
      ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
    ],
  };
}

// Supports ?limit=&cursor= (paginated envelope), ?search= and ?role=CUSTOMER; without a limit it returns the capped legacy array
app.get("/api/v1/users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const page = getPageParams(req);
    const args = {
      where: { ...NOT_DELETED_USER, ...(req.query.role === "CUSTOMER" ? { role: "CUSTOMER" } : {}), ...userMatching(req.query.search) },
      include: {
        addresses: { where: { archivedAt: null }, orderBy: { createdAt: "desc" } },
        _count: { select: { orders: true } },
        orders: {
          take: 3,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            orderNumber: true,
            createdAt: true,
            totalAmount: true,
            status: true,
            address: true,
          },
        },
      },
    };

    const stripPassword = (list) => list.map((u) => {
      const { password, ...safeUser } = u;
      return safeUser;
    });

    if (!page) {
      const users = await prisma.user.findMany({ ...args, orderBy: NEWEST_FIRST, take: LEGACY_LIST_CAP });
      return res.json(stripPassword(users));
    }
    const result = await findPage(prisma.user, args, page);
    res.json({ users: stripPassword(result.items), nextCursor: result.nextCursor, hasMore: result.hasMore });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { phone, name, role, email } = req.body;
    if (!phone || !/^\d{10}$/.test(String(phone).trim())) {
      return res.status(400).json({ error: "Valid 10-digit phone number required" });
    }
    if (role && !["CUSTOMER", "VENDOR", "DR", "ADMIN"].includes(String(role).toUpperCase())) {
      return res.status(400).json({ error: "Invalid role" });
    }
    const newUser = await prisma.user.create({
      data: {
        phone: String(phone).trim(),
        name: name || "User",
        email,
        role: role ? String(role).toUpperCase() : "CUSTOMER",
        tokenVersion: 1,
      },
    });
    res.status(201).json(newUser);
  } catch (err) {
    sendServerError(res, err);
  }
});

// Delete a customer. Their past orders, returns and wallet entries stay, on an account that no longer says who they were.
app.delete("/api/v1/users/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const user = await prisma.user.findFirst({ where: { ...NOT_DELETED_USER, OR: [{ id: rawId }, { phone: rawId }] } });
    if (!user) return res.status(404).json({ error: "Customer not found" });
    if (user.role !== "CUSTOMER") return res.status(403).json({ error: "This is a staff or vendor account. Only customers can be deleted here." });

    await prisma.$transaction(async (tx) => {
      const openOrders = await tx.order.count({ where: { customerId: user.id, status: { notIn: ["DELIVERED", "COMPLETED", "CANCELLED"] } } });
      if (openOrders > 0) {
        throw new ClientError(`This customer has ${plural(openOrders, "open order")}. Deliver or cancel ${openOrders === 1 ? "it" : "them"} first.`, 409);
      }

      const gone = { phone: `deleted-${user.id}`, name: "Deleted customer" };
      await tx.orderReturn.updateMany({ where: { order: { customerId: user.id } }, data: { customerPhone: gone.phone, customerName: gone.name } });
      // An address on a past order keeps only its area
      await tx.address.deleteMany({ where: { userId: user.id, orders: { none: {} } } });
      await tx.address.updateMany({ where: { userId: user.id }, data: { fullName: gone.name, phone: "", street: "Removed" } });
      await tx.notification.deleteMany({ where: { userId: user.id } });
      await tx.oTPVerification.deleteMany({ where: { phone: user.phone } });
      // Nobody they referred earns them money any more
      await tx.user.updateMany({ where: { referredBy: { in: [user.id, user.referralCode].filter(Boolean) } }, data: { referredBy: null } });
      await tx.user.update({
        where: { id: user.id },
        data: {
          ...gone,
          email: null,
          password: null,
          cartItems: Prisma.DbNull,
          preferredRegionId: null,
          preferredRegionName: null,
          referralCode: null,
          referredBy: null,
          status: "DELETED",
          tokenVersion: { increment: 1 },
        },
      });
      await writeAudit(tx, req, "CUSTOMER_DELETE", { targetType: "CUSTOMER", targetUserId: user.id });
    });

    // Their phone stops getting messages from us
    const { removeCustomerToken } = require("./pushService");
    await removeCustomerToken(user.id).catch((err) => console.warn("Delete customer push token:", err.message));

    res.json({ success: true, message: "Customer account deleted successfully", id: user.id, phone: user.phone });
  } catch (err) {
    sendServerError(res, err, "Delete customer");
  }
});

// 2. DISTRICT REPRESENTATIVE (DR) ENDPOINTS
// Staff rows are soft-deleted (disabledAt set) and never listed again; their history and orders stay.
const DR_STATUSES = ["ACTIVE", "SUSPENDED"];
const VENDOR_STATUSES = ["PENDING", "APPROVED", "SUSPENDED"];

// { value } (upper-cased, null when not given) or { error }
function parseStaffStatus(raw, allowed) {
  if (!raw) return { value: null };
  const value = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return allowed.includes(value) ? { value } : { error: STAFF_ERRORS.INVALID_STATUS };
}

// Password reset on an edit: empty means "unchanged"; anything else must pass the new-password rules
function parseResetPassword(raw, phone) {
  if (raw === undefined || raw === null || (typeof raw === "string" && !raw.trim())) return { value: null };
  const pw = checkNewPassword(raw, { phone });
  return pw.ok ? { value: pw.value } : { error: { error: pw.error, code: "WEAK_PASSWORD" } };
}

// Phone edit on a DR/vendor row: { phone10, changed } or { status, body }
async function checkStaffPhoneChange(model, row, rawPhone) {
  if (!rawPhone) return { phone10: null, changed: false };
  const phone10 = normalizeStaffPhone(rawPhone);
  if (!phone10) return { status: 400, body: STAFF_ERRORS.INVALID_PHONE };
  if (phone10 === row.phone) return { phone10, changed: false };
  const otherUser = await prisma.user.findFirst({ where: { phone: phone10, ...(row.userId ? { id: { not: row.userId } } : {}) }, select: { id: true } });
  const otherRow = await prisma[model].findFirst({ where: { phone: phone10, disabledAt: null, id: { not: row.id } }, select: { id: true } });
  if (otherUser || otherRow) return { status: 409, body: STAFF_ERRORS.PHONE_IN_USE };
  return { phone10, changed: true };
}

// Mirrors name/phone/password onto the row's login and revokes its sessions when the status or password changes.
// The shared admin login (9999999999 / ADMIN) is never touched from a staff row, nor is a user whose role
// is not the row's (legacy inconsistent data: that user is not this row's login).
async function updateLinkedStaffUser(tx, userId, userData, statusChanged, expectedRole) {
  if (!userId) return;
  const linked = await tx.user.findUnique({ where: { id: userId }, select: { phone: true, role: true } });
  if (!linked || linked.phone === ADMIN_PHONE || linked.role === "ADMIN" || linked.role !== expectedRole) return;
  const data = { ...userData };
  if (statusChanged || userData.password) data.tokenVersion = { increment: 1 };
  if (Object.keys(data).length > 0) await tx.user.update({ where: { id: userId }, data });
}

app.get("/api/v1/drs", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    // A DR only ever gets its own record (no co-DR phones/emails)
    const self = req.auth.role === "DR" ? drSelfWhere(req.auth) : undefined;
    if (req.auth.role === "DR" && !self) return res.json([]);
    const drs = await prisma.dR.findMany({
      where: self ? { AND: [self, { disabledAt: null }] } : { disabledAt: null },
      include: { region: true, user: { select: { id: true, name: true, phone: true, email: true, role: true } } },
      orderBy: { joinedOn: "desc" },
    });
    const safeDrs = drs.map(d => { const { password, ...safe } = d; return safe; });
    res.json(safeDrs);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/drs", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { name, phone, password, regionId } = req.body || {};
    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "DR name is required." });
    }
    const phone10 = normalizeStaffPhone(phone);
    if (!phone10) return res.status(400).json(STAFF_ERRORS.INVALID_PHONE);
    const pw = checkNewPassword(password, { phone: phone10 });
    if (!pw.ok) return res.status(400).json({ error: pw.error, code: "WEAK_PASSWORD" });

    let targetRegionId = regionId;
    let validRegion = targetRegionId ? await prisma.region.findUnique({ where: { id: targetRegionId } }).catch(() => null) : null;
    if (!validRegion) {
      const firstReg = await prisma.region.findFirst().catch(() => null);
      if (firstReg) {
        targetRegionId = firstReg.id;
      } else {
        const newReg = await prisma.region.create({
          data: { name: "Varanasi", state: "Uttar Pradesh", baseDeliveryCharge: 49, isActive: true },
        });
        targetRegionId = newReg.id;
      }
    }

    const plan = await planStaffAccount(prisma, { model: "dR", phone10, confirmConvert: req.body.confirmConvert, label: "DR" });
    if (plan.error) return res.status(409).json(plan.error);

    const passwordHash = await bcrypt.hash(pw.value, 10);
    const newDr = await prisma.$transaction(async (tx) => {
      const userId = await createOrConvertStaffUser(tx, plan.existing, { role: "DR", name: name.trim(), phone10, passwordHash });
      const dr = await tx.dR.create({
        data: { userId, name: name.trim(), phone: phone10, password: passwordHash, regionId: targetRegionId, status: "ACTIVE" },
        include: { region: true, user: true },
      });
      await writeAudit(tx, req, plan.existing ? "STAFF_CONVERT" : "STAFF_CREATE", { targetType: "DR", targetId: dr.id, targetUserId: userId });
      return dr;
    });
    console.log(`✅ DR ${plan.existing ? "converted" : "created"} in DB: ${newDr.name}`);
    res.status(201).json(stripPasswords(newDr));
  } catch (err) {
    sendStaffError(res, err, "Add DR");
  }
});

app.patch("/api/v1/drs/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { name, phone, password, regionId, status } = req.body || {};

    let dr = await prisma.dR.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!dr) {
      dr = await prisma.dR.findFirst({ where: { OR: [{ id: rawId }, { phone: rawId }] } }).catch(() => null);
    }
    if (!dr) return res.status(404).json({ error: "DR not found" });
    if (dr.disabledAt) return res.status(409).json(STAFF_ERRORS.STAFF_DISABLED);

    const ph = await checkStaffPhoneChange("dR", dr, phone);
    if (ph.status) return res.status(ph.status).json(ph.body);
    const pw = parseResetPassword(password, ph.phone10 || dr.phone);
    if (pw.error) return res.status(400).json(pw.error);
    const st = parseStaffStatus(status, DR_STATUSES);
    if (st.error) return res.status(400).json(st.error);
    const hashedPassword = pw.value ? await bcrypt.hash(pw.value, 10) : null;
    const fromStatus = String(dr.status || "ACTIVE").toUpperCase();
    const statusChanged = !!st.value && st.value !== fromStatus;

    const dataToUpdate = {};
    const userUpdateData = {};
    if (name) dataToUpdate.name = userUpdateData.name = name;
    if (ph.changed) dataToUpdate.phone = userUpdateData.phone = ph.phone10;
    if (hashedPassword) dataToUpdate.password = userUpdateData.password = hashedPassword;
    if (regionId) dataToUpdate.regionId = regionId;
    if (st.value) dataToUpdate.status = st.value;

    const updatedDr = await prisma.$transaction(async (tx) => {
      const updated = await tx.dR.update({ where: { id: dr.id }, data: dataToUpdate, include: { region: true, user: true } });
      await updateLinkedStaffUser(tx, dr.userId, userUpdateData, statusChanged, "DR");
      const target = { targetType: "DR", targetId: dr.id, targetUserId: dr.userId };
      if (hashedPassword) await writeAudit(tx, req, "STAFF_PASSWORD_RESET", target);
      if (statusChanged) await writeAudit(tx, req, "STAFF_STATUS_CHANGE", { ...target, from: fromStatus, to: st.value });
      return updated;
    });
    console.log(`✅ DR updated in DB: ${updatedDr.name}`);
    return res.json(stripPasswords(updatedDr));
  } catch (err) {
    sendStaffError(res, err, "Update DR");
  }
});

// Soft delete: the row, user, orders and history stay; the login is disabled (or reverted to the customer it was
// converted from) and its sessions revoked
app.delete("/api/v1/drs/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    let dr = await prisma.dR.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!dr) {
      dr = await prisma.dR.findFirst({ where: { OR: [{ id: rawId }, { phone: rawId }] } }).catch(() => null);
    }
    if (!dr) return res.status(404).json({ error: "DR not found" });
    if (dr.disabledAt) return res.json({ success: true, message: "DR already deleted", id: dr.id });

    await prisma.$transaction(async (tx) => {
      const marked = await tx.dR.updateMany({ where: { id: dr.id, disabledAt: null }, data: { status: "DISABLED", disabledAt: new Date() } });
      if (marked.count !== 1) return; // a parallel delete already did it
      const mode = await retireStaffUser(tx, dr.userId, { exceptDrId: dr.id });
      await writeAudit(tx, req, "STAFF_DELETE", { targetType: "DR", targetId: dr.id, targetUserId: dr.userId, mode });
    });
    return res.json({ success: true, message: "DR deleted", id: dr.id });
  } catch (err) {
    sendStaffError(res, err, "Delete DR");
  }
});

// 3. VENDOR ENDPOINTS
app.get("/api/v1/vendors", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    const where = req.auth.role === "DR"
      ? { regionId: { in: await resolveCallerDrRegionIds(req.auth) }, disabledAt: null }
      : { disabledAt: null };
    const vendors = await prisma.vendor.findMany({
      where,
      include: { region: true, user: { select: { id: true, name: true, phone: true, email: true, role: true } } },
      orderBy: { joinedOn: "desc" },
    });
    const safeVendors = vendors.map(v => { const { password, ...safe } = v; return safe; });
    res.json(safeVendors);
  } catch (err) {
    sendServerError(res, err);
  }
});

// Vendor Add Endpoint — Admin ya DR dwara naya Vendor Supabase DB me create karne ke liye
app.post("/api/v1/vendors", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    const { shopName, ownerName, phone, password, regionId, regionName, districtName, commissionRate, addedByDr, status } = req.body || {};
    if (typeof shopName !== "string" || !shopName.trim()) {
      return res.status(400).json({ error: "Shop name is required." });
    }
    const phone10 = normalizeStaffPhone(phone);
    if (!phone10) return res.status(400).json(STAFF_ERRORS.INVALID_PHONE);
    const pw = checkNewPassword(password, { phone: phone10 });
    if (!pw.ok) return res.status(400).json({ error: pw.error, code: "WEAK_PASSWORD" });
    const st = parseStaffStatus(status, VENDOR_STATUSES);
    if (st.error) return res.status(400).json(st.error);
    const reqRegName = regionName || districtName || "Varanasi";

    // 1. Try finding region by regionId UUID if valid
    let validRegion = null;
    if (regionId && regionId.length > 10) {
      validRegion = await prisma.region.findUnique({ where: { id: regionId } }).catch(() => null);
    }

    // 2. Try finding region by name (case-insensitive)
    if (!validRegion && reqRegName) {
      validRegion = await prisma.region.findFirst({
        where: { name: { equals: reqRegName.trim(), mode: "insensitive" } },
      }).catch(() => null);
    }

    // DRs can only onboard shops into their own district
    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      if (!validRegion || !drRegionIds.includes(validRegion.id)) {
        return res.status(403).json({ error: "You can only add vendors in your own district." });
      }
    }

    // 3. Create real Region record in DB if not existing
    if (!validRegion) {
      validRegion = await prisma.region.create({
        data: {
          name: reqRegName.trim(),
          state: "Uttar Pradesh",
          baseDeliveryCharge: 49,
          isActive: true,
        },
      }).catch(async () => {
        return await prisma.region.findFirst().catch(() => null);
      });
    }

    if (!validRegion) {
      return res.status(400).json({ error: "Could not locate or create a valid Region in DB" });
    }

    const plan = await planStaffAccount(prisma, { model: "vendor", phone10, confirmConvert: req.body.confirmConvert, label: "vendor", mayConvert: req.auth.role === "ADMIN" });
    if (plan.error) return res.status(409).json(plan.error);

    const cleanShopName = shopName.trim();
    const cleanOwnerName = typeof ownerName === "string" && ownerName.trim() ? ownerName.trim() : cleanShopName;
    const passwordHash = await bcrypt.hash(pw.value, 10);
    const newVendor = await prisma.$transaction(async (tx) => {
      const userId = await createOrConvertStaffUser(tx, plan.existing, { role: "VENDOR", name: cleanOwnerName, phone10, passwordHash });
      const vendor = await tx.vendor.create({
        data: {
          userId,
          shopName: cleanShopName,
          ownerName: cleanOwnerName,
          phone: phone10,
          password: passwordHash,
          regionId: validRegion.id,
          commissionRate: Number(commissionRate) || 10,
          addedByDr: addedByDr || "Admin",
          status: st.value || "APPROVED",
        },
        include: { region: true, user: true },
      });
      await writeAudit(tx, req, plan.existing ? "STAFF_CONVERT" : "STAFF_CREATE", { targetType: "VENDOR", targetId: vendor.id, targetUserId: userId });
      return vendor;
    });

    console.log(`✅ Vendor ${plan.existing ? "converted" : "created"} in DB: ${newVendor.shopName} (${validRegion.name})`);
    res.status(201).json(stripPasswords(newVendor));
  } catch (err) {
    sendStaffError(res, err, "Add Vendor");
  }
});

// One transaction for a vendor edit: the row, its login, listing visibility on a status change, and the audit trail
function updateVendorTx(req, vendor, { data, userData = {}, newStatus, passwordReset, include }) {
  const statusChanged = !!newStatus && newStatus !== vendor.status;
  const saved = prisma.$transaction(async (tx) => {
    const updated = await tx.vendor.update({ where: { id: vendor.id }, data, include });
    await updateLinkedStaffUser(tx, vendor.userId, userData, statusChanged, "VENDOR");

    // A suspended shop's products are hidden and refused by its status alone, so isActive keeps the vendor's own
    // choice of disabled products. Suspending used to clear isActive on every product: a shop that comes back with
    // nothing active was suspended that way, and gets its approved products back.
    if (statusChanged && newStatus === "APPROVED") {
      const approved = { vendorId: vendor.id, approvalStatus: "APPROVED" };
      if ((await tx.vendorProduct.count({ where: { ...approved, isActive: true } })) === 0) {
        await tx.vendorProduct.updateMany({ where: approved, data: { isActive: true } });
      }
    }

    const target = { targetType: "VENDOR", targetId: vendor.id, targetUserId: vendor.userId };
    if (passwordReset) await writeAudit(tx, req, "STAFF_PASSWORD_RESET", target);
    if (statusChanged) await writeAudit(tx, req, "STAFF_STATUS_CHANGE", { ...target, from: vendor.status, to: newStatus });
    return updated;
  });
  if (vendor.status === "PENDING" && newStatus === "APPROVED") saved.then(staffNotices.noticeShopApproved, () => {});
  return saved;
}

// Update Vendor Details & Password Endpoint (Supports PATCH and PUT)
const handleUpdateVendor = async (req, res) => {
  try {
    const rawId = req.params.id;
    const { shopName, ownerName, phone, password, commissionRate, status, regionId } = req.body || {};

    let vendor = await prisma.vendor.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!vendor) {
      vendor = await prisma.vendor.findFirst({
        where: { OR: [{ id: rawId }, { phone: rawId }] },
      }).catch(() => null);
    }
    if (!vendor) return res.status(404).json({ error: "Vendor not found" });

    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      if (!drRegionIds.includes(vendor.regionId) || (regionId && !drRegionIds.includes(regionId))) {
        return res.status(403).json({ error: "You can only manage vendors in your own district." });
      }
    }
    if (vendor.disabledAt) return res.status(409).json(STAFF_ERRORS.STAFF_DISABLED);

    const ph = await checkStaffPhoneChange("vendor", vendor, phone);
    if (ph.status) return res.status(ph.status).json(ph.body);
    const pw = parseResetPassword(password, ph.phone10 || vendor.phone);
    if (pw.error) return res.status(400).json(pw.error);
    const st = parseStaffStatus(status, VENDOR_STATUSES);
    if (st.error) return res.status(400).json(st.error);
    const hashedPassword = pw.value ? await bcrypt.hash(pw.value, 10) : null;

    const prismaUpdateData = {};
    const userUpdateData = {};
    if (shopName) prismaUpdateData.shopName = shopName.trim();
    if (ownerName) prismaUpdateData.ownerName = userUpdateData.name = ownerName.trim();
    if (ph.changed) prismaUpdateData.phone = userUpdateData.phone = ph.phone10;
    if (hashedPassword) prismaUpdateData.password = userUpdateData.password = hashedPassword;
    if (commissionRate !== undefined) prismaUpdateData.commissionRate = Number(commissionRate);
    if (st.value) prismaUpdateData.status = st.value;
    if (regionId) prismaUpdateData.regionId = regionId;

    const updatedVendor = await updateVendorTx(req, vendor, {
      data: prismaUpdateData,
      userData: userUpdateData,
      newStatus: st.value,
      passwordReset: !!hashedPassword,
      include: { region: true, user: true },
    });

    console.log(`✅ Vendor updated successfully in Supabase DB: ${updatedVendor.shopName} (ID: ${vendor.id})`);
    return res.json(stripPasswords(updatedVendor));
  } catch (err) {
    sendStaffError(res, err, "Update Vendor");
  }
};

app.patch("/api/v1/vendors/:id", requireAuth, requireRole("ADMIN", "DR"), handleUpdateVendor);
app.put("/api/v1/vendors/:id", requireAuth, requireRole("ADMIN", "DR"), handleUpdateVendor);

// Vendor Status Update Endpoint — Admin & DR dwara Vendor ko Approve ya Suspend karne ke liye
app.patch("/api/v1/vendors/:id/status", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { status } = req.body || {}; // PENDING | APPROVED | SUSPENDED

    let vendor = await prisma.vendor.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!vendor) {
      vendor = await prisma.vendor.findFirst({
        where: {
          OR: [{ id: rawId }, { phone: rawId }],
        },
      }).catch(() => null);
    }
    if (!vendor) return res.status(404).json({ error: "Vendor not found" });

    if (req.auth.role === "DR" && !(await drCanManageVendor(req.auth, vendor))) {
      return res.status(403).json({ error: "You can only manage vendors in your own district." });
    }
    if (vendor.disabledAt) return res.status(409).json(STAFF_ERRORS.STAFF_DISABLED);

    const st = parseStaffStatus(status, VENDOR_STATUSES);
    if (st.error || !st.value) return res.status(400).json(STAFF_ERRORS.INVALID_STATUS);

    const updatedVendor = await updateVendorTx(req, vendor, { data: { status: st.value }, newStatus: st.value, passwordReset: false });
    return res.json(stripPasswords(updatedVendor));
  } catch (err) {
    sendStaffError(res, err, "Vendor status");
  }
});

// Vendor Delete Endpoint — soft delete: the row, listings and orders stay, the shop and its login stop working
app.delete("/api/v1/vendors/:id", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    const rawId = req.params.id;

    // Primary key ya mobile number se vendor search karein
    let vendor = await prisma.vendor.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!vendor) {
      vendor = await prisma.vendor.findFirst({
        where: {
          OR: [
            { id: rawId },
            { phone: rawId },
          ],
        },
      }).catch(() => null);
    }
    if (!vendor) return res.status(404).json({ error: "Vendor not found" });

    if (req.auth.role === "DR" && !(await drCanManageVendor(req.auth, vendor))) {
      return res.status(403).json({ error: "You can only manage vendors in your own district." });
    }
    if (vendor.disabledAt) return res.json({ success: true, message: "Vendor already deleted", id: vendor.id });

    await prisma.$transaction(async (tx) => {
      const marked = await tx.vendor.updateMany({ where: { id: vendor.id, disabledAt: null }, data: { status: "SUSPENDED", disabledAt: new Date() } });
      if (marked.count !== 1) return; // a parallel delete already did it
      await tx.vendorProduct.updateMany({ where: { vendorId: vendor.id }, data: { isActive: false } });
      await tx.vendorFcmToken.deleteMany({ where: { vendorId: vendor.id } });
      const mode = await retireStaffUser(tx, vendor.userId, { exceptVendorId: vendor.id });
      await writeAudit(tx, req, "STAFF_DELETE", { targetType: "VENDOR", targetId: vendor.id, targetUserId: vendor.userId, mode });
    });

    // Device tokens also live in memory and the local token file; cleared only once the delete is committed
    try {
      const { removeToken } = require("./pushService");
      await removeToken(vendor.id);
    } catch (pushErr) {
      console.error("Vendor delete: push token cleanup failed:", pushErr.message);
    }

    res.json({ success: true, message: "Vendor deleted", id: vendor.id });
  } catch (err) {
    sendStaffError(res, err, "Delete vendor");
  }
});

// Public Partner Self-Registration Endpoint — Naye Dealer / Vendor dwara app se sign up request bhejna
app.post("/api/v1/auth/vendor/register", partnerOtpIpLimiter, partnerOtpLimiter, async (req, res) => {
  try {
    const { shopName, ownerName, phone, password, regionId, regionName, districtName, address, otp, fcmToken } = req.body || {};

    if (typeof shopName !== "string" || !shopName.trim()) {
      return res.status(400).json({ error: "Shop / Business name is required." });
    }
    const phone10 = normalizeStaffPhone(phone);
    if (!phone10) return res.status(400).json(STAFF_ERRORS.INVALID_PHONE);

    // Validate password strength FIRST before touching OTP so weak passwords don't consume/invalidate the OTP
    const pw = checkNewPassword(password, { phone: phone10 });
    if (!pw.ok) return res.status(400).json({ error: pw.error, code: "WEAK_PASSWORD" });

    const reqRegName = regionName || districtName || "Varanasi";
    let validRegion = null;
    if (regionId && regionId.length > 10) {
      validRegion = await prisma.region.findUnique({ where: { id: regionId } }).catch(() => null);
    }
    if (!validRegion && reqRegName) {
      validRegion = await prisma.region.findFirst({
        where: { name: { equals: reqRegName.trim(), mode: "insensitive" } },
      }).catch(() => null);
    }
    if (!validRegion) {
      validRegion = await prisma.region.findFirst().catch(() => null);
    }
    if (!validRegion) {
      return res.status(400).json({ error: "Please select a valid district / region." });
    }

    const plan = await planStaffAccount(prisma, { model: "vendor", phone10, confirmConvert: true, label: "vendor" });
    if (plan.error) return res.status(409).json(plan.error);

    // Verify OTP — only increment attempts on failure, do NOT delete yet
    if (!otp || String(otp).trim().length < 4) {
      return res.status(400).json({ error: "Valid OTP is required to verify mobile number." });
    }
    const code = String(otp).trim();
    const badOtp = { error: "Invalid or expired OTP. Please verify your mobile number." };
    const otpRow = await checkOtp(prisma, phone10, code);
    if (!otpRow) return res.status(401).json(badOtp);

    const cleanShopName = shopName.trim();
    const cleanOwnerName = typeof ownerName === "string" && ownerName.trim() ? ownerName.trim() : cleanShopName;
    const passwordHash = await bcrypt.hash(pw.value, 10);
    // A shop of a district that isn't open is kept under one that is; whoever approves it sees where it is
    const askedFor = String(regionName || districtName || "").trim().slice(0, 40);
    const isElsewhere = askedFor && canonicalDistrict(askedFor) !== canonicalDistrict(validRegion.name);
    const about = [address && String(address).trim(), isElsewhere && `${askedFor} (not open yet)`].filter(Boolean).join(", ");

    const newVendor = await prisma.$transaction(async (tx) => {
      const userId = await createOrConvertStaffUser(tx, plan.existing, { role: "VENDOR", name: cleanOwnerName, phone10, passwordHash });
      const vendor = await tx.vendor.create({
        data: {
          userId,
          shopName: cleanShopName,
          ownerName: cleanOwnerName,
          phone: phone10,
          password: passwordHash,
          regionId: validRegion.id,
          commissionRate: 10,
          addedByDr: about ? `Self-Register: ${about}` : "Self-Register",
          status: "PENDING", // Super Admin approval required
        },
        include: { region: true, user: true },
      });
      // The OTP is used up only if the registration is saved
      if (!(await consumeOtp(tx, otpRow, phone10))) throw new StaffError(401, badOtp);
      await writeAudit(tx, req, "STAFF_SELF_REGISTER", { targetType: "VENDOR", targetId: vendor.id, targetUserId: userId });
      return vendor;
    });

    invalidateCache("cloud_sync_"); // the one change to the staff lists made by someone who isn't signed in
    console.log(`✅ New Partner Registration Request: ${newVendor.shopName} (${newVendor.id}, Region: ${validRegion.name})`);
    staffNotices.noticeNewShop(prisma, newVendor);
    // Its phone rings once the shop is approved
    const signUpDevice = cleanDeviceToken(fcmToken);
    if (signUpDevice) require("./pushService").saveToken(newVendor.id, signUpDevice, phone10).catch((e) => console.warn("Sign-up device note:", e.message));
    return res.status(201).json({
      success: true,
      message: "Application submitted successfully! Your account will be activated once approved by BuildCity Admin.",
      vendor: stripPasswords(newVendor),
    });
  } catch (err) {
    sendStaffError(res, err, "Register Vendor Partner");
  }
});

// Partner Password Reset Endpoint — OTP verify karke naya password set karna
app.post("/api/v1/auth/vendor/forgot-password", partnerOtpIpLimiter, partnerOtpLimiter, async (req, res) => {
  try {
    const { phone, otp, newPassword } = req.body || {};
    const phone10 = normalizeStaffPhone(phone);
    if (!phone10) return res.status(400).json(STAFF_ERRORS.INVALID_PHONE);

    // Validate password strength FIRST before touching OTP so weak passwords don't invalidate the OTP
    const pw = checkNewPassword(newPassword, { phone: phone10 });
    if (!pw.ok) return res.status(400).json({ error: pw.error, code: "WEAK_PASSWORD" });

    // Verify OTP
    if (!otp || String(otp).trim().length < 4) {
      return res.status(400).json({ error: "Valid OTP is required." });
    }
    const code = String(otp).trim();
    // One answer for a wrong OTP and for a number that may not reset (admin, customer, suspended, deleted, unknown)
    const badOtp = { error: "Invalid or expired OTP. Please try again." };
    const otpRow = await checkOtp(prisma, phone10, code);
    const user = otpRow && (await findPartnerForReset(prisma, phone10));
    if (!user) return res.status(401).json(badOtp);

    const passwordHash = await bcrypt.hash(pw.value, 10);

    // Delete OTP ONLY inside the transaction once password update succeeds!
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { password: passwordHash, tokenVersion: { increment: 1 } },
      });
      await tx.vendor.updateMany({
        where: { userId: user.id },
        data: { password: passwordHash },
      });
      await tx.dR.updateMany({
        where: { userId: user.id },
        data: { password: passwordHash },
      });
      if (!(await consumeOtp(tx, otpRow, phone10))) throw new StaffError(401, badOtp);
      await writeAudit(tx, req, "STAFF_PASSWORD_RESET_SELF", { targetType: "USER", targetId: user.id, targetUserId: user.id });
    });

    sessions.clear();
    console.log(`🔐 Password reset with an OTP for user ${user.id}`);
    return res.json({ success: true, message: "Password reset successful! You can now log in with your new password." });
  } catch (err) {
    sendStaffError(res, err, "Reset Password");
  }
});

// 4. MASTER PRODUCT CATALOG ENDPOINTS
app.get("/api/v1/master-products", async (req, res) => {
  try {
    const cached = getCached("master_products");
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    const products = await prisma.productMaster.findMany({
      include: { category: true, subCategory: true },
      orderBy: { createdAt: "desc" },
    });
    setCached("master_products", products, 900000); // 15 mins
    res.setHeader("X-Cache", "MISS");
    res.json(products);
  } catch (err) {
    sendServerError(res, err);
  }
});

// A TMT product's unit and headline price follow its size list (docs/rules.md section 6)
const tmtMasterFields = (sizeRates) => ({
  unit: unitWord(sizeRates.sellBy),
  suggestedPrice: Math.min(...sizeRates.sizes.map((s) => s.rate)),
});

// A TMT listing's unit, price and MRP follow its cheapest size on sale, so cards, sorting and filters stay right
const tmtListingFields = (masterCustomPacks, listingCustomPacks) => {
  const tmt = resolveTmt(masterCustomPacks, listingCustomPacks);
  if (!tmt) return {};
  const lowest = lowestSize(tmt);
  return { unit: unitWord(tmt.sellBy), ...(lowest ? { price: lowest.rate, mrp: lowest.mrp } : {}) };
};

const plainObject = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

// A paint listing's price and MRP follow its cheapest tin (docs/rules.md 8.2)
const paintListingFields = (paintRates) => {
  const { price, mrp } = cheapestTin(readPaintRates({ paintRates }));
  return { price, mrp };
};

const gradeListingFields = (gradeRates) => {
  const { price, mrp } = cheapestGrade(readGradeRates({ gradeRates }));
  return { price, mrp };
};

app.post("/api/v1/master-products", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { name, categoryId, subCategoryId, subCategoryName, brand, type, grade, unit, suggestedPrice, imageUrl, addedBy, description } = req.body;
    let { customPacks } = req.body;
    let tmtFields = {};
    if (plainObject(customPacks).sizeRates) {
      const checked = validateMasterSizeRates(customPacks.sizeRates);
      if (checked.error) return res.status(400).json({ error: checked.error });
      customPacks = { ...customPacks, sizeRates: checked.value };
      tmtFields = tmtMasterFields(checked.value);
    }
    
    let targetCatId = categoryId;
    if (!targetCatId) {
      const firstCat = await prisma.category.findFirst();
      targetCatId = firstCat.id;
    }

    let resolvedSubId = subCategoryId || null;
    let resolvedSubName = subCategoryName || null;
    if (resolvedSubId && !resolvedSubName) {
      const sc = await prisma.subCategory.findUnique({ where: { id: resolvedSubId } }).catch(() => null);
      if (sc) resolvedSubName = sc.name;
      else resolvedSubId = null;
    }

    const newProduct = await prisma.productMaster.create({
      data: {
        name,
        categoryId: targetCatId,
        subCategoryId: resolvedSubId,
        subCategoryName: resolvedSubName,
        brand: brand || "Generic",
        type: type || "Standard",
        grade: grade || "Standard Grade",
        unit: unit || "Unit",
        suggestedPrice: Math.max(0, Number(suggestedPrice) || 0), // optional: 0 means none
        imageUrl: imageUrl || "",
        description: description || null,
        addedBy: addedBy || "Admin",
        customPacks: customPacks || undefined,
        ...tmtFields,
      },
      include: { category: true, subCategory: true },
    });
    invalidateCache();
    res.status(201).json(newProduct);
  } catch (err) {
    sendServerError(res, err);
  }
});

const tidyUnit = (unit) => String(unit || "").replace(/\s+/g, " ").trim().toLowerCase();

// Master Product Update Endpoint — Admin dwara Product Title, Brand, Grade, Unit, Price, Image, Description update karne ke liye
app.patch("/api/v1/master-products/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { name, categoryId, subCategoryId, subCategoryName, brand, type, grade, unit, suggestedPrice, price, imageUrl, description } = req.body;
    let { customPacks } = req.body;

    let mp = await prisma.productMaster.findUnique({ where: { id: rawId } }).catch(() => null);

    if (mp) {
      const currentSizes = readSizeRates(mp.customPacks);
      let sizeRates = currentSizes;
      if (customPacks !== undefined) {
        const sent = plainObject(customPacks).sizeRates;
        if (sent) {
          const checked = validateMasterSizeRates(sent);
          if (checked.error) return res.status(400).json({ error: checked.error });
          sizeRates = checked.value;
          // A ₹64/kg rate must never start reading as ₹64 a bar on listings that already exist
          if (currentSizes && currentSizes.sellBy !== sizeRates.sellBy) {
            const listingCount = await prisma.vendorProduct.count({ where: { masterProductId: mp.id } });
            if (listingCount > 0) {
              return res.status(400).json({ error: "Vendors already sell this product, so per kg / per bar can't be changed. Add a new product instead." });
            }
          }
        }
        // An edit that doesn't mention the sizes (e.g. an older admin app) keeps them
        if (sizeRates) customPacks = { ...plainObject(customPacks), sizeRates };
      }

      // ₹400 per bag must never start reading as ₹400 per kg on listings that already exist
      if (unit && !sizeRates && tidyUnit(unit) !== tidyUnit(mp.unit)) {
        const listingCount = await prisma.vendorProduct.count({ where: { masterProductId: mp.id } });
        if (listingCount > 0) {
          return res.status(409).json({
            error: `The unit can't be changed: ${plural(listingCount, "vendor listing")} already ${listingCount === 1 ? "has a price" : "have prices"} per ${mp.unit}. Add a new product instead.`,
            code: "IN_USE",
          });
        }
      }

      const updateData = {};
      if (name) updateData.name = name;
      if (categoryId) updateData.categoryId = categoryId;
      if (subCategoryId !== undefined) {
        if (subCategoryId) {
          const sc = await prisma.subCategory.findUnique({ where: { id: subCategoryId } }).catch(() => null);
          updateData.subCategoryId = sc ? sc.id : null;
          updateData.subCategoryName = sc ? sc.name : (subCategoryName || null);
        } else {
          updateData.subCategoryId = null;
          updateData.subCategoryName = subCategoryName || null;
        }
      } else if (subCategoryName !== undefined) {
        updateData.subCategoryName = subCategoryName || null;
      }
      if (brand) updateData.brand = brand;
      if (type) updateData.type = type;
      if (grade) updateData.grade = grade;
      if (unit) updateData.unit = unit;
      if (description !== undefined) updateData.description = description;
      if (customPacks !== undefined) updateData.customPacks = customPacks;

      const targetPrice = suggestedPrice !== undefined ? Number(suggestedPrice) : (price !== undefined ? Number(price) : undefined);
      if (targetPrice !== undefined && !isNaN(targetPrice)) {
        updateData.suggestedPrice = Math.max(0, targetPrice);
      }
      if (imageUrl) updateData.imageUrl = imageUrl;
      if (sizeRates) Object.assign(updateData, tmtMasterFields(sizeRates));

      const updatedMp = await prisma.productMaster.update({
        where: { id: mp.id },
        data: updateData,
        include: { category: true, subCategory: true },
      });

      // Synchronize catalog metadata (name, brand, category, subCategory, type, grade, unit, description, imageUrl, customPacks)
      // to all existing vendor listings for this master product in DB.
      // NOTE: We NEVER overwrite vendors' individual selling prices (targetPrice only updates master suggestedPrice),
      // individual discounts, or store inventory stockQty.
      const vendorUpdateData = {};
      if (name) vendorUpdateData.name = name;
      if (categoryId) {
        vendorUpdateData.categoryId = categoryId;
        if (updatedMp.category?.name) vendorUpdateData.categoryName = updatedMp.category.name;
      }
      if (subCategoryId !== undefined || subCategoryName !== undefined) {
        vendorUpdateData.subCategoryId = updatedMp.subCategoryId || null;
        vendorUpdateData.subCategoryName = updatedMp.subCategoryName || null;
      }
      if (brand) vendorUpdateData.brand = brand;
      if (type) vendorUpdateData.type = type;
      if (grade) vendorUpdateData.grade = grade;
      if (unit && !sizeRates) vendorUpdateData.unit = unit;
      if (description !== undefined) vendorUpdateData.description = description;
      if (imageUrl) vendorUpdateData.imageUrl = imageUrl;

      if (Object.keys(vendorUpdateData).length > 0) {
        await prisma.vendorProduct.updateMany({
          where: { masterProductId: mp.id },
          data: vendorUpdateData,
        }).catch((err) => console.warn("Sync vendor listings error:", err.message));
      }

      // Synchronize customPacks (e.g., paint pack sizes, category attributes)
      if (customPacks !== undefined) {
        try {
          const existingListings = await prisma.vendorProduct.findMany({
            where: { masterProductId: mp.id },
            select: { id: true, customPacks: true },
          });

          for (const listing of existingListings) {
            // Sizes, unit and bar weights are read from the master; the vendor's own rates are never overwritten
            const { sizeRates: _masterSizes, paintRates: _paintRates, ...sharedCp } = plainObject(customPacks);
            let nextCp = sizeRates ? sharedCp : customPacks;
            if (listing.customPacks && typeof listing.customPacks === "object" && !Array.isArray(listing.customPacks)) {
              // Preserve vendor's custom bulk packs, toggles, and mmRates if present
              nextCp = {
                ...listing.customPacks,
                ...sharedCp,
              };
            }
            await prisma.vendorProduct.update({
              where: { id: listing.id },
              data: { customPacks: nextCp, ...tmtListingFields(updatedMp.customPacks, nextCp) },
            }).catch(() => null);
          }
        } catch (cpErr) {
          console.warn("Sync vendor listing customPacks error:", cpErr.message);
        }
      }

      invalidateCache();
      console.log(`✅ Master Product ${mp.id} updated in DB successfully!`);
      return res.json(updatedMp);
    }

    return res.status(404).json({ error: "Master Product not found" });
  } catch (err) {
    console.error("PATCH Master Product error:", err);
    sendServerError(res, err);
  }
});

app.delete("/api/v1/master-products/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const mp = await prisma.productMaster.findUnique({ where: { id: rawId }, select: { id: true, name: true } });
    if (!mp) return res.status(404).json({ error: "Master product not found" });
    // Deleting it would delete the listings with it, so the condition is part of the delete
    const { count } = await prisma.productMaster.deleteMany({ where: { id: mp.id, listings: { none: {} } } });
    if (count === 0) {
      const listings = await prisma.vendorProduct.count({ where: { masterProductId: mp.id } });
      return res.status(409).json(inUse(mp.name, [[Math.max(1, listings), "vendor listing"]], "To stop selling it, reject those listings instead."));
    }
    invalidateCache();
    res.json({ success: true, message: "Master product deleted" });
  } catch (err) {
    sendServerError(res, err);
  }
});

// 5. VENDOR PRODUCT LISTINGS & APPROVALS ENDPOINTS (Public Storefront - Zero PII / Zero Password)
app.get("/api/v1/vendor/listings", optionalAuth, async (req, res) => {
  try {
    // Opt-in `?mine=1` from a signed-in DR returns only their district; everyone else gets the full catalog
    const drRegionIds = req.query.mine === "1" && req.auth?.role === "DR" ? await resolveCallerDrRegionIds(req.auth) : null;
    // Listings under review, rejected or switched off are only for staff and for the shop that owns them
    const onSale = { approvalStatus: "APPROVED", isActive: true, vendor: { status: { not: "SUSPENDED" }, disabledAt: null } };
    let where = onSale;
    if (drRegionIds) where = listingsInRegionsWhere(drRegionIds);
    else if (["ADMIN", "DR"].includes(req.auth?.role)) where = OF_A_KEPT_SHOP;
    else if (req.auth?.role === "VENDOR") {
      const own = await resolveOwnVendor(req);
      if (own) where = { OR: [{ vendorId: own.id }, onSale] };
    }
    const listings = await prisma.vendorProduct.findMany({
      where,
      include: {
        vendor: {
          select: {
            id: true,
            shopName: true,
            status: true,
            regionId: true,
            region: {
              select: {
                id: true,
                name: true,
                state: true,
                baseDeliveryCharge: true,
                isActive: true,
              },
            },
          },
        },
        masterProduct: true,
      },
      orderBy: { submittedOn: "desc" },
    });
    res.json(listings);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/vendor/listings", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    let { masterProductId, vendorId, vendorName, regionId, price, stockQty } = req.body;
    const isVendorRole = req.auth.role === "VENDOR";

    const masterProd = masterProductId ? await prisma.productMaster.findUnique({ where: { id: masterProductId }, include: { category: true } }).catch(() => null) : null;
    if (!masterProd) {
      return res.status(400).json({ error: "Valid master product is required" });
    }

    const masterSizes = readSizeRates(masterProd.customPacks);
    let tmtListing = null;
    if (masterSizes) {
      const checked = validateListingSizeRates(plainObject(req.body.customPacks).sizeRates, masterSizes);
      if (checked.error) return res.status(400).json({ error: checked.error });
      tmtListing = { sizeRates: checked.value };
    }

    // Paint with a price for each tin. Without them (older app versions) it is listed at one price, as before.
    let paintListing = null;
    const sentPaintRates = plainObject(req.body.customPacks).paintRates;
    if (sentPaintRates) {
      const checked = validatePaintRates(sentPaintRates, offeredTins(masterProd));
      if (checked.error) return res.status(400).json({ error: checked.error });
      paintListing = { ...plainObject(masterProd.customPacks), paintRates: checked.value };
    }

    let gradeListing = null;
    const sentGradeRates = plainObject(req.body.customPacks).gradeRates;
    if (sentGradeRates) {
      const checked = validateGradeRates(sentGradeRates, offeredGrades(masterProd));
      if (checked.error) return res.status(400).json({ error: checked.error });
      gradeListing = { ...plainObject(masterProd.customPacks), gradeRates: checked.value };
    }

    let vendor = null;
    if (isVendorRole) {
      // Vendors can only list products for their own shop
      const own = await resolveOwnVendor(req);
      vendor = own ? await prisma.vendor.findUnique({ where: { id: own.id }, include: { region: true } }).catch(() => null) : null;
      if (!vendor) {
        return res.status(403).json({ error: "Vendor profile not found for this account" });
      }
    } else if (vendorId) {
      vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, include: { region: true } }).catch(() => null);
    }
    if (!vendor && !isVendorRole && (vendorName || vendorId)) {
      vendor = await prisma.vendor.findFirst({
        where: {
          OR: [
            { id: vendorId },
            { shopName: { equals: vendorName, mode: "insensitive" } },
            { ownerName: { equals: vendorName, mode: "insensitive" } },
          ],
        },
        include: { region: true },
      }).catch(() => null);
    }

    if (req.auth.role === "DR") {
      if (!vendor) {
        return res.status(404).json({ error: "Vendor not found." });
      }
      if (!(await drCanManageVendor(req.auth, vendor))) {
        return res.status(403).json({ error: "You can only add listings for vendors in your own district." });
      }
    }

    let targetRegName = req.body.regionName || req.body.districtName || vendor?.region?.name;
    
    // If regionId is passed as seed string ("r2" or "r1"), map to real names
    if (!targetRegName && regionId) {
      if (regionId === "r2" || regionId.toLowerCase().includes("mirzapur")) targetRegName = "Mirzapur";
      else if (regionId === "r1" || regionId.toLowerCase().includes("varanasi")) targetRegName = "Varanasi";
    }

    if (!targetRegName) targetRegName = "Varanasi";

    // Find matching region in DB (by UUID or name); vendor and DR listings always live in the shop's own district
    let matchedRegion = req.auth.role === "ADMIN" ? null : vendor.region;
    if (!matchedRegion && regionId && regionId.length > 10) {
      matchedRegion = await prisma.region.findUnique({ where: { id: regionId } }).catch(() => null);
    }

    if (!matchedRegion && targetRegName) {
      matchedRegion = await prisma.region.findFirst({
        where: { name: { equals: targetRegName.trim(), mode: "insensitive" } },
      }).catch(() => null);
    }

    if (!matchedRegion && vendor?.region) {
      matchedRegion = vendor.region;
    }

    if (!matchedRegion) {
      matchedRegion = await prisma.region.create({
        data: {
          name: targetRegName.trim(),
          state: "Uttar Pradesh",
          baseDeliveryCharge: 49,
          isActive: true,
        },
      }).catch(async () => {
        return await prisma.region.findFirst().catch(() => null);
      });
    }

    if (!vendor) {
      return res.status(400).json({ error: "Vendor not found" });
    }

    const finalRegionId = matchedRegion ? matchedRegion.id : null;
    const finalRegionName = matchedRegion ? matchedRegion.name : targetRegName;

    // Sync vendor region in DB if different
    if (vendor && matchedRegion && vendor.regionId !== matchedRegion.id) {
      await prisma.vendor.update({
        where: { id: vendor.id },
        data: { regionId: matchedRegion.id },
      }).catch(() => null);
    }

    // Only staff can publish directly; vendor submissions always go through review
    const isAutoApproved = req.auth.role === "ADMIN" || req.auth.role === "DR";
    // Never a made-up price: without the shop's own or a suggested one the listing is refused
    const sizedPrice = (tmtListing && tmtListingFields(masterProd.customPacks, tmtListing).price) || (paintListing && paintListingFields(paintListing.paintRates).price) || (gradeListing && gradeListingFields(gradeListing.gradeRates).price);
    const listingPrice = Number(price) || sizedPrice || Number(masterProd.suggestedPrice);
    if (!listingPrice) return res.status(400).json({ error: "Enter your selling price." });
    // Loose material: stock is not counted (docs/rules.md 7.6), so the listing never runs out
    const listingStock = isLoose(masterSizes) ? MAX_LOOSE_QTY : stockQty !== undefined && stockQty !== "" ? Number(stockQty) : 100;
    if (!(listingPrice > 0) || !Number.isInteger(listingStock) || listingStock < 0) {
      return res.status(400).json({ error: "Invalid price or stock quantity" });
    }
    // Without an MRP customers see no discount
    const listingMrp = Number(req.body.mrp) || Number(masterProd.mrp) || listingPrice;
    if (!tmtListing && !paintListing && !gradeListing) {
      const sentPacks = req.body.customPacks ?? req.body.custom_packs;
      const customPacks = Array.isArray(sentPacks) ? { packs: sentPacks, mmRates: req.body.mmRates } : sentPacks;
      const tooHigh = priceAboveMrp({ price: listingPrice, mrp: listingMrp, customPacks });
      if (tooHigh) return res.status(400).json({ error: tooHigh });
    }

    const newListing = await prisma.vendorProduct.create({
      data: {
        masterProductId: masterProd.id,
        vendorId: vendor.id,
        regionId: finalRegionId,
        regionName: finalRegionName,
        name: masterProd.name,
        categoryId: masterProd.categoryId,
        categoryName: masterProd.category?.name || "General",
        subCategoryId: masterProd.subCategoryId || null,
        subCategoryName: masterProd.subCategoryName || null,
        brand: masterProd.brand,
        type: masterProd.type,
        grade: masterProd.grade,
        unit: masterProd.unit,
        price: listingPrice,
        mrp: listingMrp,
        stockQty: listingStock,
        imageUrl: masterProd.imageUrl,
        description: masterProd.description || null,
        customPacks: tmtListing || paintListing || gradeListing || (() => {
          let cp = req.body.customPacks !== undefined ? req.body.customPacks : req.body.custom_packs;
          if (cp && typeof cp === "object" && !Array.isArray(cp)) return cp;
          if (Array.isArray(cp)) {
            return {
              bulkEnabled: req.body.bulkEnabled !== undefined ? Boolean(req.body.bulkEnabled) : true,
              mmPricingEnabled: req.body.mmPricingEnabled !== undefined ? Boolean(req.body.mmPricingEnabled) : false,
              mmRates: req.body.mmRates || null,
              packs: cp,
            };
          }
          if (req.body.bulkEnabled !== undefined || req.body.mmPricingEnabled !== undefined || req.body.mmRates !== undefined) {
            return {
              bulkEnabled: Boolean(req.body.bulkEnabled),
              mmPricingEnabled: Boolean(req.body.mmPricingEnabled),
              mmRates: req.body.mmRates || null,
              packs: [],
            };
          }
          return masterProd.customPacks || null;
        })(),
        ...(tmtListing ? tmtListingFields(masterProd.customPacks, tmtListing) : {}),
        ...(paintListing ? paintListingFields(paintListing.paintRates) : {}),
        ...(gradeListing ? gradeListingFields(gradeListing.gradeRates) : {}),
        approvalStatus: isAutoApproved ? "APPROVED" : "PENDING_REVIEW",
        isActive: isAutoApproved ? true : false,
        addedBy: isAutoApproved ? (req.auth.role === "ADMIN" ? "Admin" : "DR") : "Vendor",
      },
      include: { vendor: { include: { region: true } }, masterProduct: true },
    });

    // Increment user's productCount column in Supabase users table
    await prisma.user.update({
      where: { id: vendor.userId },
      data: { productCount: { increment: 1 } },
    }).catch(() => null);

    invalidateCache();
    if (!isAutoApproved) staffNotices.noticeProductWaiting(prisma, vendor);
    res.status(201).json(newListing);
  } catch (err) {
    console.error("Vendor product listing error:", err);
    sendServerError(res, err);
  }
});

// A listing went to review, or came back from it: the other side is told
function noticeReview(req, before, after, shop) {
  if (before.approvalStatus === after.approvalStatus) return;
  if (req.auth.role === "VENDOR") staffNotices.noticeProductWaiting(prisma, shop);
  else if (after.approvalStatus !== "PENDING_REVIEW") staffNotices.noticeProductDecided(prisma, after);
}

// Vendor Update Product Listing (Price & Stock Live Update)
app.patch("/api/v1/vendor/listings/:id", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { price, stockQty, approvalStatus, isActive } = req.body;

    let listing = await prisma.vendorProduct.findUnique({ where: { id: rawId }, include: { masterProduct: { select: { customPacks: true, unit: true } } } }).catch(() => null);

    if (listing && req.auth.role === "DR" && !(await drCanManageVendor(req.auth, listing.vendorId))) {
      return res.status(403).json({ error: "You can only manage listings for vendors in your own district." });
    }

    if (listing) {
      const isVendorRole = req.auth.role === "VENDOR";
      if (isVendorRole) {
        const own = await resolveOwnVendor(req);
        if (!own || own.id !== listing.vendorId) {
          return res.status(403).json({ error: "You do not have permission for this action" });
        }
      }

      const updateData = {};
      if (price !== undefined) {
        const p = Number(price);
        if (!(p > 0)) return res.status(400).json({ error: "Price must be greater than 0" });
        updateData.price = p;
      }
      if (stockQty !== undefined) {
        const q = Number(stockQty);
        if (!Number.isInteger(q) || q < 0) return res.status(400).json({ error: "Stock must be a whole number" });
        updateData.stockQty = q;
      }
      // Approval is a staff decision; vendors may only pause/resume an already-approved listing
      if (approvalStatus !== undefined && !isVendorRole) {
        if (!["PENDING_REVIEW", "APPROVED", "REJECTED"].includes(approvalStatus)) {
          return res.status(400).json({ error: "Invalid approval status" });
        }
        updateData.approvalStatus = approvalStatus;
        // Approving an approved listing again leaves it disabled if the vendor disabled it
        updateData.isActive = approvalStatus === "APPROVED" && (listing.approvalStatus !== "APPROVED" || listing.isActive);
      }
      if (isActive !== undefined) {
        const effectiveStatus = updateData.approvalStatus || listing.approvalStatus;
        updateData.isActive = isVendorRole ? Boolean(isActive) && effectiveStatus === "APPROVED" : Boolean(isActive);
      }
      if (req.body.description !== undefined) {
        updateData.description = req.body.description;
      }
      if (req.body.mrp !== undefined) {
        const m = Number(req.body.mrp);
        if (m > 0) updateData.mrp = m;
      }
      if (req.body.customPacks !== undefined || req.body.bulkEnabled !== undefined || req.body.mmPricingEnabled !== undefined || req.body.mmRates !== undefined) {
        let cp = req.body.customPacks !== undefined ? req.body.customPacks : (req.body.custom_packs !== undefined ? req.body.custom_packs : listing.customPacks);
        let cpObj = {};
        if (cp && typeof cp === "object" && !Array.isArray(cp)) {
          cpObj = { ...cp };
        } else if (Array.isArray(cp)) {
          cpObj = { packs: cp, bulkEnabled: true };
        }
        if (req.body.bulkEnabled !== undefined) cpObj.bulkEnabled = Boolean(req.body.bulkEnabled);
        if (req.body.mmPricingEnabled !== undefined) cpObj.mmPricingEnabled = Boolean(req.body.mmPricingEnabled);
        if (req.body.mmRates !== undefined) cpObj.mmRates = req.body.mmRates;
        if (Array.isArray(req.body.customPacks)) cpObj.packs = req.body.customPacks;
        updateData.customPacks = cpObj;
      }

      // TMT: only the size rates set the price. Anything else sent for price or packs (older app versions) is ignored.
      const masterSizes = readSizeRates(listing.masterProduct?.customPacks);
      if (masterSizes) {
        delete updateData.price;
        delete updateData.mrp;
        delete updateData.customPacks;
        if (isLoose(masterSizes)) delete updateData.stockQty;
        const sent = plainObject(req.body.customPacks).sizeRates;
        if (sent) {
          const checked = validateListingSizeRates(sent, masterSizes);
          if (checked.error) return res.status(400).json({ error: checked.error });
          updateData.customPacks = { ...plainObject(listing.customPacks), sizeRates: checked.value };
          Object.assign(updateData, tmtListingFields(listing.masterProduct.customPacks, updateData.customPacks));
        }
      }

      // Paint with a price for each tin: only those prices count. An older app's single price is refused, not lost.
      const savedPaint = readPaintRates(listing.customPacks);
      const sentPaint = plainObject(req.body.customPacks).paintRates;
      if (sentPaint) {
        const allowed = [...offeredTins(listing.masterProduct), ...(savedPaint?.sizes || []).map((s) => s.ml)];
        const checked = validatePaintRates(sentPaint, allowed);
        if (checked.error) return res.status(400).json({ error: checked.error });
        updateData.customPacks = { ...plainObject(listing.customPacks), bulkEnabled: false, packs: [], paintRates: checked.value };
        Object.assign(updateData, paintListingFields(checked.value));
      } else if (savedPaint) {
        if (["price", "mrp"].some((key) => updateData[key] !== undefined && updateData[key] !== Number(listing[key]))) {
          return res.status(400).json({ error: "This paint has a price for each tin size. Please refresh the app and change the price of the tin." });
        }
        delete updateData.price;
        delete updateData.mrp;
        delete updateData.customPacks;
      }

      const savedGrades = readGradeRates(listing.customPacks);
      const sentGrades = plainObject(req.body.customPacks).gradeRates;
      if (sentGrades) {
        const allowed = [...offeredGrades(listing.masterProduct), ...(savedGrades?.grades || []).map((g) => g.grade)];
        const checked = validateGradeRates(sentGrades, allowed);
        if (checked.error) return res.status(400).json({ error: checked.error });
        updateData.customPacks = { ...plainObject(listing.customPacks), bulkEnabled: false, packs: [], gradeRates: checked.value };
        Object.assign(updateData, gradeListingFields(checked.value));
      } else if (savedGrades) {
        if (["price", "mrp"].some((key) => updateData[key] !== undefined && updateData[key] !== Number(listing[key]))) {
          return res.status(400).json({ error: "This product has a price for each grade. Please refresh the app and change the price of the grade." });
        }
        delete updateData.price;
        delete updateData.mrp;
        delete updateData.customPacks;
      }

      const tooHigh = priceAboveMrp({ ...listing, ...updateData }, listing);
      if (tooHigh) return res.status(400).json({ error: tooHigh });

      // A rejected listing the vendor has corrected goes back to review
      if (isVendorRole && listing.approvalStatus === "REJECTED" && Object.keys(updateData).some((k) => k !== "isActive")) {
        updateData.approvalStatus = "PENDING_REVIEW";
        updateData.isActive = false;
      }

      const updatedListing = await prisma.vendorProduct.update({
        where: { id: listing.id },
        data: updateData,
        include: { vendor: { include: { region: true } }, masterProduct: true },
      });

      invalidateCache();
      noticeReview(req, listing, updatedListing, updatedListing.vendor);
      console.log(`✓ Live price update: Vendor listing ${listing.id} price set to ₹${updatedListing.price} in Supabase DB`);
      return res.json(updatedListing);
    }

    res.status(404).json({ error: "Vendor product listing not found" });
  } catch (err) {
    sendServerError(res, err, "Patch listing");
  }
});

// What a shop asks for a litre more in a light, medium and dark colour; all three empty: it mixes no colours (docs/rules.md 8.5).
// A shop only ever sets its own, whatever it sends; the admin names the shop.
app.put("/api/v1/vendor/colorant-rates", requireAuth, requireRole("VENDOR", "ADMIN"), async (req, res) => {
  try {
    const vendor = req.auth.role === "VENDOR" ? await resolveOwnVendor(req) : await findVendorByExactId(req.body?.vendorId);
    if (!vendor) return res.status(404).json({ error: "Vendor not found" });
    const { value, error, field } = await saveColorantRates(prisma, vendor.id, req.body);
    if (error) return res.status(400).json({ error, field });
    invalidateCache();
    res.json({ colorantRates: value });
  } catch (err) {
    sendServerError(res, err, "Save colorant rates");
  }
});

app.patch("/api/v1/vendor/listings/:id/status", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { approvalStatus } = req.body; // PENDING_REVIEW | APPROVED | REJECTED
    if (approvalStatus !== undefined && !["PENDING_REVIEW", "APPROVED", "REJECTED"].includes(approvalStatus)) {
      return res.status(400).json({ error: "Invalid approval status" });
    }

    let listing = await prisma.vendorProduct.findUnique({ where: { id: rawId } }).catch(() => null);

    if (!listing && rawId) {
      listing = await prisma.vendorProduct.findFirst({
        where: { id: rawId },
      }).catch(() => null);
    }

    if (listing && req.auth.role === "DR" && !(await drCanManageVendor(req.auth, listing.vendorId))) {
      return res.status(403).json({ error: "You can only review listings for vendors in your own district." });
    }

    if (listing) {
      // Approving an approved listing again leaves it disabled if the vendor disabled it
      const isApproved = approvalStatus === "APPROVED" && (listing.approvalStatus !== "APPROVED" || listing.isActive);
      const updatedListing = await prisma.vendorProduct.update({
        where: { id: listing.id },
        data: {
          approvalStatus: approvalStatus || "PENDING_REVIEW",
          isActive: isApproved,
        },
      });
      console.log(`✓ Listing ${listing.id} status updated to ${approvalStatus} (isActive: ${isApproved})`);
      noticeReview(req, listing, updatedListing);
      invalidateCache();
      return res.json(updatedListing);
    }

    res.status(404).json({ error: "Product listing not found" });
  } catch (err) {
    console.error("Update listing status error:", err.message);
    sendServerError(res, err);
  }
});

// 6. CATEGORIES & REGIONS ENDPOINTS
app.get("/api/v1/categories", async (req, res) => {
  try {
    const cached = getCached("categories");
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    const categories = await prisma.category.findMany({
      include: { subCategories: { orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    });
    setCached("categories", categories, 900000); // 15 mins
    res.setHeader("X-Cache", "MISS");
    res.json(categories);
  } catch (err) {
    sendServerError(res, err);
  }
});

// 6b. SUBCATEGORIES ENDPOINTS
app.get("/api/v1/subcategories", async (req, res) => {
  try {
    const { categoryId } = req.query;
    const subCategories = await prisma.subCategory.findMany({
      where: categoryId ? { categoryId: String(categoryId) } : undefined,
      include: { category: { select: { id: true, name: true } } },
      orderBy: { name: "asc" },
    });
    res.json(
      subCategories.map((sc) => ({
        ...sc,
        categoryName: sc.category?.name || "",
      }))
    );
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/subcategories", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { categoryId, name } = req.body;
    if (!categoryId || !name || !name.trim()) {
      return res.status(400).json({ error: "categoryId and subcategory name are required" });
    }
    const trimmed = name.trim();
    const cat = await prisma.category.findUnique({ where: { id: categoryId } }).catch(() => null);
    if (!cat) {
      return res.status(404).json({ error: "Parent category not found" });
    }
    const existing = await prisma.subCategory.findFirst({
      where: { categoryId: cat.id, name: { equals: trimmed, mode: "insensitive" } },
      include: { category: { select: { id: true, name: true } } },
    });
    if (existing) {
      return res.status(409).json({ error: `"${existing.name}" is already in ${cat.name}.` });
    }
    const created = await prisma.subCategory.create({
      data: { categoryId: cat.id, name: trimmed, isActive: true },
    });
    invalidateCache();
    res.status(201).json({ ...created, categoryName: cat.name });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.patch("/api/v1/subcategories/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, isActive } = req.body;
    const sc = await prisma.subCategory.findUnique({ where: { id } }).catch(() => null);
    if (!sc) {
      return res.status(404).json({ error: "SubCategory not found" });
    }
    const newName = name && name.trim() ? name.trim() : null;
    // The name is also copied on products and listings: all of them change, or none
    const [updated] = await prisma.$transaction([
      prisma.subCategory.update({
        where: { id: sc.id },
        data: {
          ...(newName ? { name: newName } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        },
        include: { category: { select: { id: true, name: true } } },
      }),
      ...(newName ? [
        prisma.productMaster.updateMany({ where: { subCategoryId: sc.id }, data: { subCategoryName: newName } }),
        prisma.vendorProduct.updateMany({ where: { subCategoryId: sc.id }, data: { subCategoryName: newName } }),
      ] : []),
    ]);
    invalidateCache();
    res.json({ ...updated, categoryName: updated.category?.name || "" });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.delete("/api/v1/subcategories/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { id } = req.params;
    const sc = await prisma.subCategory.findUnique({ where: { id } }).catch(() => null);
    if (!sc) {
      return res.status(404).json({ error: "SubCategory not found" });
    }
    const [products, listings] = await Promise.all([
      prisma.productMaster.count({ where: { subCategoryId: sc.id } }),
      prisma.vendorProduct.count({ where: { subCategoryId: sc.id } }),
    ]);
    const used = inUse(sc.name, [[products, "master product"], [listings, "vendor listing"]], "Move those products to another sub-category first.");
    if (used) return res.status(409).json(used);
    await prisma.subCategory.delete({ where: { id: sc.id } });
    invalidateCache();
    res.json({ success: true, id: sc.id });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/subcategories/backfill", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const summary = await ensureSubCategoriesAndBackfill(prisma);
    invalidateCache();
    res.json({ success: true, ...summary });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/categories", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { name, productCount } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Category name required" });
    }
    const existing = await prisma.category.findFirst({ where: { name: { equals: name.trim(), mode: "insensitive" } } });
    if (existing) {
      return res.status(409).json({ error: `The category "${existing.name}" already exists.` });
    }
    const newCategory = await prisma.category.create({
      data: {
        name: name.trim(),
        productCount: Number(productCount) || 0,
      },
    });
    res.status(201).json(newCategory);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.patch("/api/v1/categories/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { name, productCount, isActive } = req.body;

    let cat = await prisma.category.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!cat) {
      cat = await prisma.category.findFirst({
        where: { OR: [{ id: rawId }, { name: { equals: rawId.trim(), mode: "insensitive" } }] },
      }).catch(() => null);
    }

    if (!cat) {
      return res.status(404).json({ error: "Category not found" });
    }

    const newName = name && String(name).trim() ? String(name).trim() : null;
    if (newName) {
      const taken = await prisma.category.findFirst({ where: { id: { not: cat.id }, name: { equals: newName, mode: "insensitive" } } });
      if (taken) return res.status(409).json({ error: `The category "${taken.name}" already exists.` });
    }
    // Every listing carries a copy of the category name: all of them change, or none
    const [updated] = await prisma.$transaction([
      prisma.category.update({
        where: { id: cat.id },
        data: {
          ...(newName ? { name: newName } : {}),
          ...(productCount !== undefined ? { productCount: Number(productCount) } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        },
      }),
      ...(newName ? [prisma.vendorProduct.updateMany({ where: { categoryId: cat.id }, data: { categoryName: newName } })] : []),
    ]);
    invalidateCache();
    res.json(updated);
  } catch (err) {
    console.error("Patch category error:", err.message);
    sendServerError(res, err);
  }
});

app.delete("/api/v1/categories/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) {
      return res.status(400).json({ error: "Category ID or Name required" });
    }

    let cat = await prisma.category.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!cat) {
      cat = await prisma.category.findFirst({
        where: {
          OR: [
            { id: rawId },
            { name: { equals: rawId.trim(), mode: "insensitive" } },
          ],
        },
      }).catch(() => null);
    }

    if (!cat) {
      return res.status(404).json({ error: "Category not found" });
    }

    const [products, listings] = await Promise.all([
      prisma.productMaster.count({ where: { categoryId: cat.id } }),
      prisma.vendorProduct.count({ where: { categoryId: cat.id } }),
    ]);
    const used = inUse(cat.name, [[products, "master product"], [listings, "vendor listing"]], "Move those products to another category first.");
    if (used) return res.status(409).json(used);

    // Delete the category row from Supabase DB
    await prisma.category.delete({
      where: { id: cat.id },
    });

    console.log(`✓ Category "${cat.name}" (${cat.id}) deleted from DB`);
    res.json({ success: true, message: `Category "${cat.name}" deleted from DB` });
  } catch (err) {
    console.error("Delete category error:", err.message);
    sendServerError(res, err);
  }
});

// Switch a mart on or off and set its minimum order
app.patch("/api/v1/marts/:slug", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { value, error } = validateMartUpdate(req.body);
    if (error) return res.status(400).json({ error });
    const mart = await saveMart(prisma, req.params.slug, value);
    if (!mart) return res.status(404).json({ error: "Mart not found" });
    invalidateCache();
    res.json(mart);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.get("/api/v1/regions", async (req, res) => {
  try {
    const cached = getCached("regions");
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    const regions = await prisma.region.findMany({ orderBy: { name: "asc" } });
    setCached("regions", regions, 900000); // 15 mins
    res.setHeader("X-Cache", "MISS");
    res.json(regions);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/regions", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { name, state, baseDeliveryCharge, isActive } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "District region name required" });
    }
    const existing = await prisma.region.findFirst({ where: { name: { equals: name.trim(), mode: "insensitive" } } });
    if (existing) {
      return res.status(409).json({ error: `The region "${existing.name}" already exists.` });
    }
    const newRegion = await prisma.region.create({
      data: {
        name: name.trim(),
        state: state || "Uttar Pradesh",
        baseDeliveryCharge: districtFee({ baseDeliveryCharge }),
        isActive: isActive !== false,
      },
    });
    res.status(201).json(newRegion);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.patch("/api/v1/regions/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { name, state, baseDeliveryCharge, isActive } = req.body;

    let reg = await prisma.region.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!reg) {
      reg = await prisma.region.findFirst({
        where: { OR: [{ id: rawId }, { name: { equals: rawId.trim(), mode: "insensitive" } }] },
      }).catch(() => null);
    }

    if (!reg) {
      return res.status(404).json({ error: "Region not found" });
    }
    // 0 is free delivery; an empty box is not 0
    const fee = baseDeliveryCharge === null || String(baseDeliveryCharge).trim() === "" ? NaN : Number(baseDeliveryCharge);
    if (baseDeliveryCharge !== undefined && !(Number.isFinite(fee) && fee >= 0)) {
      return res.status(400).json({ error: "Enter the delivery charge as a number. Use 0 for free delivery." });
    }

    const updated = await prisma.region.update({
      where: { id: reg.id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(state ? { state } : {}),
        ...(baseDeliveryCharge !== undefined ? { baseDeliveryCharge: fee } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
    });

    // If region name was updated, cascade new regionName to all existing vendor products in this region
    if (name && name.trim() && name.trim() !== reg.name) {
      const newName = name.trim();
      await prisma.vendorProduct.updateMany({
        where: {
          OR: [
            { regionId: reg.id },
            { regionName: reg.name },
            { vendor: { regionId: reg.id } },
          ],
        },
        data: {
          regionName: newName,
          regionId: reg.id,
        },
      }).catch((err) => console.warn("Cascade region rename warning:", err.message));
    }

    res.json(updated);
  } catch (err) {
    console.error("Patch region error:", err.message);
    sendServerError(res, err);
  }
});

app.delete("/api/v1/regions/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    if (!rawId) {
      return res.status(400).json({ error: "Region ID or Name required" });
    }

    let reg = await prisma.region.findUnique({ where: { id: rawId } }).catch(() => null);
    if (!reg) {
      reg = await prisma.region.findFirst({
        where: {
          OR: [
            { id: rawId },
            { name: { equals: rawId.trim(), mode: "insensitive" } },
          ],
        },
      }).catch(() => null);
    }

    if (!reg) {
      return res.status(404).json({ error: "Region not found" });
    }

    const [vendors, drs, addresses, listings] = await Promise.all([
      prisma.vendor.count({ where: { regionId: reg.id } }),
      prisma.dR.count({ where: { regionId: reg.id } }),
      prisma.address.count({ where: { regionId: reg.id } }),
      prisma.vendorProduct.count({ where: { regionId: reg.id } }),
    ]);
    const used = inUse(
      reg.name,
      [[vendors, "vendor"], [drs, "District Representative"], [addresses, "customer address"], [listings, "vendor listing"]],
      "Switch the region off instead."
    );
    if (used) return res.status(409).json(used);

    // Delete region row from Supabase DB
    await prisma.region.delete({
      where: { id: reg.id },
    });

    console.log(`✓ Region "${reg.name}" (${reg.id}) deleted from DB`);
    res.json({ success: true, message: `Region "${reg.name}" deleted from DB` });
  } catch (err) {
    console.error("Delete region error:", err.message);
    sendServerError(res, err);
  }
});

// 7. ORDERS & CHECKOUT ENDPOINTS (With Vendor Isolation & Status Updates)
const STAFF_ORDER_INCLUDE = {
  items: {
    include: {
      vendor: {
        select: { id: true, shopName: true, phone: true, ownerName: true, regionId: true, region: true },
      },
      vendorProduct: {
        select: {
          id: true,
          imageUrl: true,
          masterProduct: { select: { id: true, imageUrl: true } },
        },
      },
    },
  },
  customer: { select: SAFE_USER_SELECT },
  address: { include: { region: true } },
};

// What the customer and the shop see of a return
const ORDER_RETURNS_SELECT = {
  select: { id: true, createdAt: true, returnItems: true, netRefundCash: true, returnReason: true },
  orderBy: { createdAt: "asc" },
};

const CUSTOMER_ORDER_INCLUDE = {
  items: {
    include: {
      vendor: {
        select: { id: true, shopName: true, phone: true, ownerName: true, regionId: true },
      },
      vendorProduct: {
        select: {
          id: true,
          imageUrl: true,
          masterProduct: { select: { id: true, imageUrl: true } },
        },
      },
    },
  },
  customer: { select: SAFE_USER_SELECT },
  address: true,
  returns: { ...ORDER_RETURNS_SELECT, select: { ...ORDER_RETURNS_SELECT.select, cashbackDeducted: true } },
};

const withVendorNames = (orders) =>
  (orders || []).map((o) => ({
    ...o,
    items: (o.items || []).map((it) => {
      const rawImg =
        it.vendorProduct?.imageUrl ||
        it.vendorProduct?.masterProduct?.imageUrl ||
        it.imageUrl ||
        it.img ||
        "";
      const cleanImg =
        typeof rawImg === "string"
          ? rawImg.split(",").map((s) => s.trim()).filter(Boolean)[0] || ""
          : "";

      return {
        ...it,
        imageUrl: cleanImg || undefined,
        img: cleanImg || undefined,
        vendorName: it.vendor?.shopName || it.vendorName || "District Vendor",
      };
    }),
  }));

// Orders a customer can see: only the ones they placed (customerId). A phone match on the customer or the
// delivery address would leak another customer's orders to whoever owns that number.
const NO_ORDERS_WHERE = { id: { in: [] } };
function customerOrdersWhere(userId) {
  return typeof userId === "string" && userId !== "" ? { customerId: userId } : NO_ORDERS_WHERE;
}

// All orders (Admin / DR). Supports ?limit=&cursor=&includeOpen=1 and ?regionId= for a district.
app.get("/api/v1/orders", requireAuth, requireRole("ADMIN", "DR"), async (req, res) => {
  try {
    let where = orderRegionWhere(req.query.regionId);
    if (req.auth.role === "DR") {
      // DRs only ever see orders in their own district
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      if (drRegionIds.length === 0) {
        return res.json(getPageParams(req) ? { orders: [], nextCursor: null, hasMore: false } : []);
      }
      where = { AND: [where, ordersInRegionsWhere(drRegionIds)] };
    }
    const list = await listOrders(req, where, { include: STAFF_ORDER_INCLUDE });
    sendOrderList(res, list, withVendorNames(list.orders));
  } catch (err) {
    sendServerError(res, err);
  }
});

// Exact order totals for the caller's scope (dashboard headline numbers, independent of paging)
app.get("/api/v1/orders/summary", requireAuth, async (req, res) => {
  try {
    const role = req.auth.role;
    if (role === "ADMIN") {
      return res.json(await computeOrdersSummary(orderRegionWhere(req.query.regionId)));
    }
    if (role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      return res.json(await computeOrdersSummary({ AND: [orderRegionWhere(req.query.regionId), ordersInRegionsWhere(drRegionIds)] }));
    }
    if (role === "VENDOR") {
      const own = await resolveOwnVendor(req);
      if (!own) return res.status(403).json({ error: "Vendor profile not found for this account" });
      return res.json(await computeOrdersSummary({ items: { some: { vendorId: own.id } } }, { vendorId: own.id }));
    }
    res.json(await computeOrdersSummary(customerOrdersWhere(req.auth.userId)));
  } catch (err) {
    sendServerError(res, err, "Orders summary");
  }
});

// Customer Isolated Orders Fetch (Self by Token)
app.get("/api/v1/orders/me", requireAuth, async (req, res) => {
  const paginated = !!getPageParams(req);
  try {
    const list = await listOrders(req, customerOrdersWhere(req.auth?.userId), { include: CUSTOMER_ORDER_INCLUDE });
    sendOrderList(res, list, withVendorNames(await withWalletReturned(prisma, list.orders)));
  } catch (err) {
    if (paginated) return sendServerError(res, err, "My orders");
    res.json([]);
  }
});

// Customer Isolated Orders Fetch (Self or Admin by Param)
app.get("/api/v1/orders/user/:userId", requireAuth, requireSelfOrAdmin("userId"), async (req, res) => {
  const paginated = !!getPageParams(req);
  try {
    // Non-admins only ever see their own orders (requireSelfOrAdmin already matched the param to them)
    let where = customerOrdersWhere(req.auth.userId);
    if (req.auth.role === "ADMIN") {
      // The param is the target customer's id, or their phone number (old admin screens)
      let target = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { id: true } });
      // Only a real phone input (10 digits, or 0/91-prefixed), never the digits scraped out of an unknown uuid
      if (!target && /^[+\d\s-]+$/.test(req.params.userId) && isValidPhoneInput(req.params.userId)) {
        target = await prisma.user.findUnique({ where: { phone: normalizePhone(req.params.userId) }, select: { id: true } });
      }
      where = target ? customerOrdersWhere(target.id) : NO_ORDERS_WHERE;
    }
    const list = await listOrders(req, where, { include: CUSTOMER_ORDER_INCLUDE });
    sendOrderList(res, list, withVendorNames(list.orders));
  } catch (err) {
    if (paginated) return sendServerError(res, err, "User orders");
    res.json([]);
  }
});

// Strict Vendor Isolated Orders Fetch
app.get("/api/v1/orders/vendor/:vendorId", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const { vendorId } = req.params;
    let vendor = null;

    if (req.auth.role === "VENDOR") {
      // Vendors always get their own orders, whatever id the client sent
      vendor = await resolveOwnVendor(req);
      if (!vendor) return res.status(403).json({ error: "Vendor profile not found for this account" });
    } else {
      const cleanPhone = vendorId.replace(/^v-/, "").replace(/\D/g, "");
      vendor = await prisma.vendor.findFirst({
        where: {
          OR: [
            { id: vendorId },
            { userId: vendorId },
            ...(cleanPhone.length === 10 ? [{ phone: cleanPhone }] : []),
          ],
        },
      }).catch(() => null);
    }

    if (!vendor || (req.auth.role === "DR" && !(await drCanManageVendor(req.auth, vendor)))) {
      return res.json(getPageParams(req) ? { orders: [], nextCursor: null, hasMore: false } : []);
    }

    // Filter in the database instead of loading every order into memory
    const list = await listOrders(req, { items: { some: { vendorId: vendor.id } } }, {
      include: {
        items: {
          where: { vendorId: vendor.id },
          include: {
            vendor: {
              select: { id: true, shopName: true, phone: true, ownerName: true, regionId: true },
            },
          },
        },
        _count: { select: { items: true } },
        customer: { select: SAFE_USER_SELECT },
        address: { include: { region: true } },
        returns: ORDER_RETURNS_SELECT,
      },
    });

    const formatted = list.orders.map(({ _count, ...o }) => {
      const myItems = o.items || [];
      const vendorSubtotal = myItems.reduce((acc, it) => acc + Number(it.priceAtPurchase || 0) * Number(it.quantity || 1), 0);
      const allItemsCount = _count?.items ?? myItems.length;
      const isFullOrder = myItems.length === allItemsCount;
      const vendorTotal = isFullOrder ? Number(o.totalAmount || vendorSubtotal) : vendorSubtotal;

      return {
        ...o,
        items: myItems.map((it) => ({
          ...it,
          name: it.productName,
          productName: it.productName,
          price: Number(it.priceAtPurchase || 0),
          totalPrice: Number(it.totalPrice || Number(it.priceAtPurchase || 0) * Number(it.quantity || 1)),
          vendorName: it.vendor?.shopName || vendor.shopName || "District Vendor",
        })),
        totalAmount: vendorTotal,
        total: vendorTotal,
        vendorItemsTotal: vendorSubtotal,
        walletDiscount: Number(o.walletDiscount || 0),
        discountAmount: Number(o.discountAmount || 0),
        isPartialOrder: !isFullOrder,
        allOrderItemsCount: allItemsCount,
        // Only this shop's goods; the refund is one amount for the whole return, so it is left out when another shop is in it
        returns: o.returns.flatMap((ret) => {
          const all = Array.isArray(ret.returnItems) ? ret.returnItems : [];
          const mine = all.filter((it) => it.vendorId === vendor.id);
          return mine.length === 0 ? [] : [{ ...ret, returnItems: mine, netRefundCash: mine.length === all.length ? ret.netRefundCash : null }];
        }),
      };
    });

    sendOrderList(res, list, formatted);
  } catch (err) {
    sendServerError(res, err, "Vendor orders");
  }
});

// One order. Customers can open only their own; anything else looks like it does not exist.
app.get("/api/v1/orders/:id", requireAuth, async (req, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, ...(req.auth.role === "ADMIN" ? {} : customerOrdersWhere(req.auth.userId)) },
      include: CUSTOMER_ORDER_INCLUDE,
    });
    if (!order) return res.status(404).json({ error: "Order not found" });
    res.json(withVendorNames(await withWalletReturned(prisma, [order]))[0]);
  } catch (err) {
    sendServerError(res, err, "Order details");
  }
});

// A customer cancels their own order before dispatch (published terms, section 4)
app.post("/api/v1/orders/:id/cancel", requireAuth, async (req, res) => {
  try {
    const own = await prisma.order.findFirst({ where: { AND: [{ id: req.params.id }, customerOrdersWhere(req.auth.userId)] }, select: { id: true } });
    if (!own) return res.status(404).json({ error: "Order not found" });

    const { order, changed, walletReturned } = await changeOrderStatus(prisma, {
      orderId: own.id,
      toStatus: "CANCELLED",
      byCustomer: true,
      include: CUSTOMER_ORDER_INCLUDE,
    });
    if (changed) {
      invalidateCache();
      await noticeStatusChange(prisma, order, { walletReturned, byCustomer: true });
    }
    res.json(withVendorNames(await withWalletReturned(prisma, [order]))[0]);
  } catch (err) {
    sendServerError(res, err, "Customer order cancel");
  }
});

// Update Order Status (Vendor, DR & Admin with Auto Stock Restore on Cancel + COMPLETED Lock)
app.patch("/api/v1/orders/:id/status", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const { status } = req.body || {}; // PENDING | PROCESSING | OUT_FOR_DELIVERY | DELIVERED | COMPLETED | CANCELLED
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid order status" });
    }

    const previousOrder = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    }).catch(() => null);

    if (!previousOrder) {
      return res.status(404).json({ error: "Order not found" });
    }

    // Only DR or ADMIN can mark an order as COMPLETED
    if (status === "COMPLETED" && req.auth.role === "VENDOR") {
      return res.status(403).json({
        error: "Only a District Representative (DR) or Admin can mark an order as COMPLETED.",
      });
    }

    // Vendors may only update orders whose items all belong to their own shop
    if (req.auth.role === "VENDOR") {
      const own = await resolveOwnVendor(req);
      const ownsEveryItem = !!own && previousOrder.items.length > 0 && previousOrder.items.every((it) => it.vendorId === own.id);
      if (!ownsEveryItem) {
        const ownsSomeItem = !!own && previousOrder.items.some((it) => it.vendorId === own.id);
        return res.status(403).json({
          error: ownsSomeItem
            ? "This order is shared with another shop. Please ask your District Representative to update it."
            : "You do not have permission for this action",
        });
      }
    }

    // DRs may only update orders in their own district
    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      const inDistrict = drRegionIds.length > 0 && (await prisma.order.count({
        where: { AND: [{ id: previousOrder.id }, ordersInRegionsWhere(drRegionIds)] },
      })) > 0;
      if (!inDistrict) {
        return res.status(403).json({ error: "This order is outside your district." });
      }
    }

    // Whether the move is allowed is decided inside, on the locked order
    const { order, changed, walletReturned } = await changeOrderStatus(prisma, {
      orderId: previousOrder.id,
      toStatus: status,
      settings: await getActiveWalletSettings(),
      include: { items: true, customer: { select: SAFE_USER_SELECT } },
    });

    if (changed) {
      // Live dashboard stats reflect the new status immediately
      invalidateCache();
      await noticeStatusChange(prisma, order, { walletReturned });
    }

    res.json(order);
  } catch (err) {
    sendServerError(res, err, "Order status update");
  }
});

// ---------------------------------------------------------------------------
// 7b. DR / ADMIN ORDER RETURNS & REFUND DESK ENDPOINTS (Staff Only)
// ---------------------------------------------------------------------------

// Search by order number (whole or last 4 digits), or Customer Phone Number for filing a return
app.get("/api/v1/returns/search", requireAuth, requireRole("DR", "ADMIN"), async (req, res) => {
  try {
    const rawQ = String(req.query.q || "").trim();
    const cleanShort = rawQ
      .replace(/^#/g, "")
      .replace(/^(ord)[-_\s]*/i, "")
      .replace(/\*/g, "")
      .replace(/[-\s]/g, "")
      .trim();
    // The whole number, typed with or without the dash or spaces
    const fullNumber = /^\d{10}$/.test(cleanShort) ? `${cleanShort.slice(0, 6)}-${cleanShort.slice(6)}` : null;

    const cleanDigits = rawQ.replace(/\D/g, "");

    if ((!cleanShort || cleanShort.length < 2) && cleanDigits.length < 3) {
      return res.status(400).json({ error: "Please enter an order number, its last 4 digits, or the customer's phone number." });
    }

    let scopeWhere = {};
    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      // No district assigned -> nothing to search (never an unscoped search)
      if (drRegionIds.length === 0) return res.json([]);
      scopeWhere = ordersInRegionsWhere(drRegionIds);
    }

    const searchOr = [];
    if (fullNumber) searchOr.push({ orderNumber: fullNumber });

    if (cleanShort.length >= 2) {
      searchOr.push(
        { id: { endsWith: cleanShort, mode: "insensitive" } },
        { orderNumber: { endsWith: cleanShort, mode: "insensitive" } },
        { id: { equals: rawQ, mode: "insensitive" } },
        { orderNumber: { equals: rawQ, mode: "insensitive" } }
      );
    }

    if (cleanShort.length >= 3) {
      searchOr.push(
        { id: { contains: cleanShort, mode: "insensitive" } },
        { orderNumber: { contains: cleanShort, mode: "insensitive" } }
      );
    }

    // Customer & Delivery Address Mobile Phone Search
    if (cleanDigits.length >= 3) {
      const phoneTerm = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;
      searchOr.push(
        { customer: { phone: { contains: phoneTerm } } },
        { address: { phone: { contains: phoneTerm } } }
      );
    }

    // Customer Name Search
    if (/[a-zA-Z]/.test(rawQ) && rawQ.length >= 3) {
      searchOr.push(
        { customer: { name: { contains: rawQ, mode: "insensitive" } } },
        { address: { fullName: { contains: rawQ, mode: "insensitive" } } }
      );
    }

    const matchingOrders = await prisma.order.findMany({
      where: {
        AND: [
          scopeWhere,
          { OR: searchOr },
        ],
      },
      include: {
        ...STAFF_ORDER_INCLUDE,
        returns: {
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    // Attach cashback earned & existing returned quantities per item
    const enriched = await Promise.all(
      withVendorNames(matchingOrders).map(async (ord) => {
        let cashbackEarned = Number(ord.cashbackEarned || 0);
        if (!cashbackEarned) {
          const cbTx = await prisma.walletTransaction.findFirst({
            where: { orderId: ord.id, type: "ORDER_CASHBACK" },
          }).catch(() => null);
          if (cbTx) cashbackEarned = Math.abs(Number(cbTx.amount || 0));
        }

        // Compute already returned quantities per itemId or productName
        const returnedQtyMap = {};
        let totalAlreadyDeductedCashback = 0;
        for (const ret of ord.returns || []) {
          totalAlreadyDeductedCashback += Number(ret.cashbackDeducted || 0);
          const rItems = Array.isArray(ret.returnItems) ? ret.returnItems : [];
          for (const ri of rItems) {
            const key = ri.itemId || ri.vendorProductId || ri.productName;
            if (key) {
              returnedQtyMap[key] = (returnedQtyMap[key] || 0) + Number(ri.quantity || 0);
            }
          }
        }

        const exactCashback = Number(cashbackEarned || 0);
        const materialsSubtotal = (ord.items || []).reduce(
          (sum, it) => sum + Number(it.quantity || 0) * Number(it.priceAtPurchase || 0),
          0
        );
        const deliveryFee = Math.max(0, Number(ord.deliveryFee || 0));
        const walletDiscount = Math.max(0, Number(ord.walletDiscount || 0));
        const discountAmount = Math.max(0, Number(ord.discountAmount || 0));
        const netMaterialsCashPaid = Math.max(0, materialsSubtotal - Math.min(materialsSubtotal, walletDiscount + discountAmount));
        const totalAmount = netMaterialsCashPaid + deliveryFee;
        const remainingCashbackToDeduct = Math.max(0, exactCashback - totalAlreadyDeductedCashback);

        return {
          ...ord,
          materialsSubtotal,
          deliveryFee,
          walletDiscount,
          discountAmount,
          totalAmount,
          netMaterialsCashPaid,
          cashbackEarned: exactCashback,
          remainingCashbackToDeduct,
          returnedQtyMap,
        };
      })
    );

    res.json(enriched);
  } catch (err) {
    sendServerError(res, err, "Return order search");
  }
});

// List all processed returns for DR's district (or all for Admin)
app.get("/api/v1/returns", requireAuth, requireRole("DR", "ADMIN"), async (req, res) => {
  try {
    let where = {};
    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      // No district assigned -> no returns (never every district's)
      if (drRegionIds.length === 0) return res.json([]);
      where = { order: ordersInRegionsWhere(drRegionIds) };
    }

    const returnsList = await prisma.orderReturn.findMany({
      where,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            totalAmount: true,
            deliveryFee: true,
            walletDiscount: true,
            discountAmount: true,
            status: true,
            createdAt: true,
            address: { select: { street: true, city: true, pincode: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    res.json(returnsList);
  } catch (err) {
    sendServerError(res, err, "List order returns");
  }
});

// Process an order return: record return, restore vendor stock, deduct wallet cashback, calculate net cash refund
// Return quantity on a request line: whole units (fractions round down), or null when it is not a number
function parseReturnQty(reqItem) {
  const raw = reqItem?.returnQty ?? reqItem?.quantity ?? 0;
  const num = typeof raw === "string" && raw.trim() === "" ? NaN : Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.floor(num);
}

// Money on returns is kept to paise (2 decimals)
const roundPaise = (value) => Math.round((Number(value) || 0) * 100) / 100;

app.post("/api/v1/returns", requireAuth, requireRole("DR", "ADMIN"), async (req, res) => {
  try {
    const { orderId, items, returnReason, districtName, customCashbackDeduct, deliveryFeeDeduct, deliveryDeductReason } = req.body;
    if (!orderId) {
      return res.status(400).json({ error: "Order ID is required" });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Please select at least 1 item quantity to return." });
    }

    const orderExists = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true } });
    if (!orderExists) {
      return res.status(404).json({ error: "Order not found" });
    }

    // Check DR district access
    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      const inDistrict = drRegionIds.length > 0 && (await prisma.order.count({
        where: { AND: [{ id: orderId }, ordersInRegionsWhere(drRegionIds)] },
      })) > 0;
      if (!inDistrict) {
        return res.status(403).json({ error: "This order belongs to another district." });
      }
    }

    // One return at a time per order: the order row is locked, then everything is read, checked and written together.
    // A second return filed at the same moment waits here and then sees the first one.
    const { returnedOrder, createdReturn, summary } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "orders" WHERE id = ${orderId} FOR UPDATE`;

      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          ...STAFF_ORDER_INCLUDE,
          returns: true,
        },
      });
      if (!order) {
        throw new ClientError("Order not found", 404);
      }

      const orderStatusUpper = String(order.status || "").toUpperCase();
      if (orderStatusUpper !== "DELIVERED" && orderStatusUpper !== "COMPLETED") {
        throw new ClientError("Only DELIVERED or COMPLETED orders can be returned.");
      }

      // What earlier returns on this order already took back
      const alreadyReturnedMap = {};
      let alreadyDeductedCashback = 0;
      let previousDiscountShare = 0;
      for (const prevRet of order.returns || []) {
        alreadyDeductedCashback += Number(prevRet.cashbackDeducted || 0);
        const rItems = Array.isArray(prevRet.returnItems) ? prevRet.returnItems : [];
        let prevItemsValue = 0;
        for (const ri of rItems) {
          const key = ri.itemId || ri.vendorProductId || ri.productName;
          if (key) alreadyReturnedMap[key] = (alreadyReturnedMap[key] || 0) + Number(ri.quantity || 0);
          prevItemsValue += Number(ri.total || 0);
        }
        previousDiscountShare += Math.max(0, prevItemsValue - Number(prevRet.returnAmount || 0));
      }

      // Add up the quantity per order item first, so listing the same item on two lines cannot pass the limit twice
      const requestedByItem = new Map();
      for (const reqItem of items) {
        const returnQty = parseReturnQty(reqItem);
        if (returnQty === null) {
          throw new ClientError(`Return quantity for "${reqItem?.productName || "this item"}" must be a number.`);
        }
        if (returnQty <= 0) continue;

        // Two sizes or packs of one listing share its vendorProductId, so when the line itself is named only that line counts
        const orderItem = reqItem.itemId
          ? order.items.find((oi) => oi.id === reqItem.itemId)
          : order.items.find((oi) => (reqItem.vendorProductId && oi.vendorProductId === reqItem.vendorProductId) || oi.productName === reqItem.productName);
        if (!orderItem) {
          throw new ClientError(`Item "${reqItem.productName || reqItem.itemId}" not found in this order.`);
        }
        if (isLoose(orderItem.sellUnit)) {
          throw new ClientError(`"${orderItem.productName}" can't be returned: sand and gitti are not taken back once unloaded.`);
        }
        const entry = requestedByItem.get(orderItem.id) || { orderItem, returnQty: 0 };
        entry.returnQty += returnQty;
        requestedByItem.set(orderItem.id, entry);
      }

      const validatedReturnItems = [];
      let totalReturnItemsValue = 0;
      const stockRestores = [];

      for (const { orderItem, returnQty } of requestedByItem.values()) {
        const key = orderItem.id || orderItem.vendorProductId || orderItem.productName;
        const previouslyReturned = alreadyReturnedMap[key] || 0;
        const maxReturnable = Math.max(0, Number(orderItem.quantity || 0) - previouslyReturned);

        if (returnQty > maxReturnable) {
          throw new ClientError(`Cannot return ${returnQty} of "${orderItem.productName}". Max returnable quantity is ${maxReturnable}.`);
        }

        const unitPrice = Number(orderItem.priceAtPurchase || 0);
        const lineTotal = roundPaise(returnQty * unitPrice); // 3 × 310.55 would be kept as 931.6500000000001
        totalReturnItemsValue += lineTotal;

        validatedReturnItems.push({
          itemId: orderItem.id,
          vendorProductId: orderItem.vendorProductId,
          productName: orderItem.productName,
          quantity: returnQty,
          orderedQuantity: Number(orderItem.quantity || 0),
          price: unitPrice,
          total: lineTotal,
          vendorId: orderItem.vendorId,
          vendorName: orderItem.vendor?.shopName || "District Vendor",
          ...(orderItem.sellUnit ? { sellUnit: orderItem.sellUnit, sizeMm: orderItem.sizeMm } : {}),
          ...(orderItem.sizeMl ? { sizeMl: orderItem.sizeMl } : {}),
        });

        // Restore stock to VendorProduct
        const outAfterwards = maxReturnable - returnQty;
        const stockBack = orderItem.sizeMl ? tinLitres(orderItem.sizeMl, maxReturnable) - tinLitres(orderItem.sizeMl, outAfterwards) : returnQty;
        if (orderItem.vendorProductId) {
          stockRestores.push({ where: { id: orderItem.vendorProductId }, qty: stockBack });
        } else if (orderItem.vendorId && orderItem.productName) {
          stockRestores.push({
            where: { vendorId: orderItem.vendorId, name: { equals: orderItem.productName, mode: "insensitive" } },
            qty: stockBack,
          });
        }
      }

      if (validatedReturnItems.length === 0) {
        throw new ClientError("Please select at least 1 valid item quantity to return.");
      }

      // After this return, is every unit of the order back? The last return takes whatever is left of each share,
      // so the rounded amounts of all returns always add up to the order exactly.
      const isFinalReturn = (order.items || []).every((oi) => {
        const key = oi.id || oi.vendorProductId || oi.productName;
        const thisTime = requestedByItem.get(oi.id)?.returnQty || 0;
        return (alreadyReturnedMap[key] || 0) + thisTime >= Number(oi.quantity || 0);
      });

      // Calculate actual cash paid by customer for the returned materials:
      // 1. Delivery charge (order.deliveryFee) is strictly NON-REFUNDABLE.
      // 2. Wallet Paid at checkout (order.walletDiscount) and Coupon Discount (order.discountAmount) were not paid in cash.
      const orderMaterialsSubtotal = (order.items || []).reduce(
        (sum, it) => sum + Number(it.quantity || 0) * Number(it.priceAtPurchase || 0),
        0
      );
      const orderWalletDiscount = Math.max(0, Number(order.walletDiscount || 0));
      const orderCouponDiscount = Math.max(0, Number(order.discountAmount || 0));
      const totalCheckoutDeductions = Math.min(orderMaterialsSubtotal, orderWalletDiscount + orderCouponDiscount);

      const returnRatio = orderMaterialsSubtotal > 0 ? Math.min(1, totalReturnItemsValue / orderMaterialsSubtotal) : 0;
      const checkoutDiscountOnReturn = roundPaise(Math.min(
        totalReturnItemsValue,
        Math.max(0, isFinalReturn ? totalCheckoutDeductions - previousDiscountShare : returnRatio * totalCheckoutDeductions)
      ));

      let previousWalletCredit = 0;
      if (orderWalletDiscount > 0) {
        const prevCredits = await tx.walletTransaction.findMany({
          where: { orderId: order.id, ...RETURN_REFUND_WHERE },
          select: { amount: true },
        });
        previousWalletCredit = prevCredits.reduce((sum, t) => sum + Number(t.amount || 0), 0);
      }
      const walletUsedOnReturn = roundPaise(Math.min(
        checkoutDiscountOnReturn,
        Math.max(0, isFinalReturn ? orderWalletDiscount - previousWalletCredit : returnRatio * orderWalletDiscount)
      ));

      const refundableMaterialCash = roundPaise(Math.max(0, totalReturnItemsValue - checkoutDiscountOnReturn));

      // Check cashback earned on this order
      let orderCashback = Number(order.cashbackEarned || 0);
      if (!orderCashback) {
        const cbTx = await tx.walletTransaction.findFirst({
          where: { orderId: order.id, type: "ORDER_CASHBACK" },
        });
        if (cbTx) orderCashback = Math.abs(Number(cbTx.amount || 0));
      }

      // A DR may enter the cashback to deduct, but never more than the cashback still left on this order
      const remainingCashback = roundPaise(Math.max(0, orderCashback - alreadyDeductedCashback));
      let cashbackOnReturn;
      if (customCashbackDeduct !== undefined && customCashbackDeduct !== null && customCashbackDeduct !== "") {
        const customCashback = Number(customCashbackDeduct);
        if (!Number.isFinite(customCashback) || customCashback < 0) {
          throw new ClientError("Cashback deduction must be a number of 0 or more.");
        }
        if (customCashback > remainingCashback + 0.001) {
          throw new ClientError(`Cashback deduction cannot be more than ₹${remainingCashback} (cashback left on this order).`);
        }
        cashbackOnReturn = roundPaise(customCashback);
      } else {
        cashbackOnReturn = isFinalReturn ? remainingCashback : roundPaise(Math.min(remainingCashback, returnRatio * orderCashback));
      }

      // Wallet & Cash Settlement Logic:
      // 1. Wallet balance used at order (`walletUsedOnReturn`, e.g. ₹24) is added back to Customer's Wallet (+₹24).
      // 2. Cashback earned on order (`cashbackOnReturn`, e.g. ₹23) is already in Customer's Wallet.
      // 3. Return delivery / logistics fee (`returnDeliveryDeduct`) is deducted if DR enters delivery charge deduction.
      // 4. Net Cash Refund = Returned Material Value - Wallet Added Back - Cashback in Wallet - Delivery Deduct.
      const walletToCredit = walletUsedOnReturn;
      const cashbackDeductedFromCash = roundPaise(Math.min(refundableMaterialCash, cashbackOnReturn));
      const totalWalletSettled = roundPaise(cashbackDeductedFromCash + walletToCredit);
      const returnDeliveryDeduct = roundPaise(Math.max(0, Number(deliveryFeeDeduct) || 0));
      const netRefundCash = roundPaise(Math.max(0, refundableMaterialCash - cashbackDeductedFromCash - returnDeliveryDeduct));

      const custPhone = order.customer?.phone || order.address?.phone || "";
      const custName = order.customer?.name || order.address?.fullName || "Customer";
      const resolvedDistrict = districtName || order.address?.city || order.address?.region?.name || "District";
      const deductLabel = String(deliveryDeductReason || "Delivery / Logistics Fee").trim();
      const fullReturnReason = String(returnReason || "Excess / Returned Material").trim() + (returnDeliveryDeduct > 0 ? ` [${deductLabel} Deducted: ₹${returnDeliveryDeduct}]` : "");

      const created = await tx.orderReturn.create({
        data: {
          orderId: order.id,
          drId: req.auth.userId || null,
          drPhone: req.auth.phone || null,
          districtName: resolvedDistrict,
          customerPhone: custPhone,
          customerName: custName,
          returnAmount: refundableMaterialCash,
          cashbackDeducted: cashbackDeductedFromCash,
          netRefundCash,
          returnReason: fullReturnReason,
          returnItems: validatedReturnItems,
          status: "COMPLETED",
        },
      });

      // Same listing order as checkout and cancel, so they can't block each other
      stockRestores.sort((a, b) => (String(a.where.id) < String(b.where.id) ? -1 : 1));
      for (const restore of stockRestores) {
        await tx.vendorProduct.updateMany({ where: restore.where, data: { stockQty: { increment: restore.qty } } });
      }

      // Credit the Wallet balance used at order (`walletToCredit`, e.g. +₹24) back to Customer's Wallet
      if (walletToCredit > 0 && order.customerId) {
        await tx.user.update({
          where: { id: order.customerId },
          data: { walletBalance: { increment: walletToCredit } },
        });
        await tx.walletTransaction.create({
          data: {
            userId: order.customerId,
            amount: walletToCredit,
            type: "ADMIN_ADJUST",
            orderId: order.id,
            description: `${RETURN_REFUND_TEXT} for Order ${orderLabel(order)} (+₹${walletToCredit} Wallet Used Added Back; ₹${cashbackDeductedFromCash} Cashback Already in Wallet = ₹${totalWalletSettled} Total Wallet)`,
          },
        });
      }

      return {
        returnedOrder: order,
        createdReturn: created,
        summary: {
          grossReturnItemsValue: totalReturnItemsValue,
          checkoutDiscountDeducted: checkoutDiscountOnReturn,
          walletUsedOnReturn,
          cashbackOnReturn: cashbackDeductedFromCash,
          deliveryFeeDeducted: returnDeliveryDeduct,
          deliveryDeductReason: deductLabel,
          walletToCredit,
          totalWalletSettled,
          returnAmount: refundableMaterialCash,
          cashbackDeducted: cashbackDeductedFromCash,
          netRefundCash,
        },
      };
    }, { maxWait: 10000, timeout: 15000 });

    invalidateCache();
    await noticeReturn(prisma, returnedOrder, {
      returnItems: createdReturn.returnItems,
      netRefundCash: summary.netRefundCash,
      walletToCredit: summary.walletToCredit,
    });

    res.status(201).json({
      success: true,
      returnRecord: createdReturn,
      summary,
    });
  } catch (err) {
    sendServerError(res, err, "Process order return");
  }
});

// Customer Addresses Fetch & Save Endpoints (Explicit Express Routes)
const handleGetAddresses = async (req, res) => {
  try {
    const isAdmin = req.auth?.role === "ADMIN";
    const targetUserId = isAdmin && req.params.userId ? req.params.userId : req.auth?.userId;

    if (!targetUserId || targetUserId === "undefined" || targetUserId === "null") {
      return res.json([]);
    }

    const addresses = await prisma.address.findMany({
      where: {
        userId: targetUserId,
        archivedAt: null,
      },
      include: { region: true },
      orderBy: { createdAt: "desc" },
    }).catch(() => []);

    // Deduplicate by normalized street + city + pincode
    const seen = new Map();
    for (const a of addresses) {
      const cleanStreet = (a.street || "").toLowerCase().trim();
      const cleanCity = (a.city || "").toLowerCase().trim();
      const cleanPin = (a.pincode || "").trim();
      const key = `${cleanStreet}_${cleanCity}_${cleanPin}`;

      if (!seen.has(key)) {
        seen.set(key, a);
      } else if (a.isDefault && !seen.get(key).isDefault) {
        seen.set(key, a);
      }
    }

    const uniqueList = Array.from(seen.values());

    // Ensure only 1 address has isDefault = true
    let defaultFound = false;
    const sanitized = uniqueList.map((a) => {
      if (a.isDefault && !defaultFound) {
        defaultFound = true;
        return a;
      }
      return { ...a, isDefault: false };
    });

    if (!defaultFound && sanitized.length > 0) {
      sanitized[0].isDefault = true;
    }

    res.json(sanitized);
  } catch {
    res.json([]);
  }
};

app.get("/api/v1/addresses/me", requireAuth, handleGetAddresses);
app.get("/api/v1/addresses/user/:userId", requireAuth, requireSelfOrAdmin((req) => req.params.userId), handleGetAddresses);
app.get("/api/v1/addresses/:userId", requireAuth, requireSelfOrAdmin((req) => req.params.userId), handleGetAddresses);

app.post("/api/v1/addresses", requireAuth, async (req, res) => {
  try {
    const { fullName, phone, street, city, state, pincode, isDefault } = req.body;
    const owningUserId = req.auth.userId;

    const targetUser = await prisma.user.findUnique({ where: { id: owningUserId } });
    if (!targetUser || !isActiveStatus(targetUser.status)) {
      return res.status(404).json({ error: "Authenticated user not found", invalidSession: true });
    }

    const regName = String(city || "Varanasi");
    const streetClean = String(street ?? "").trim();
    const existingAddr = await prisma.address.findFirst({
      where: {
        userId: targetUser.id,
        archivedAt: null,
        street: { equals: streetClean, mode: "insensitive" },
        city: { equals: regName.trim(), mode: "insensitive" },
      },
      include: { region: true },
    }).catch(() => null);

    // The same place saved again may leave out what is already known; a new one needs all of it
    const badAddress = existingAddr
      ? addressError({ fullName, phone: phone || undefined, pincode: pincode || undefined }, existingAddr)
      : addressError({ fullName, phone: phone || undefined, pincode: pincode ?? "", street: streetClean, city: regName, state });
    if (badAddress) return res.status(400).json({ error: badAddress });

    // Auto-update customer profile name in DB if name was previously default or placeholder
    if (fullName && fullName.trim()) {
      const currentName = (targetUser.name || "").trim().toLowerCase();
      const isPlaceholder =
        !currentName ||
        currentName === "customer" ||
        currentName === "user" ||
        currentName === "verified customer" ||
        /^customer\s*\d*$/i.test(currentName) ||
        /^user\s*\d*$/i.test(currentName);

      if (isPlaceholder && fullName.trim().length > 1) {
        await prisma.user.update({
          where: { id: targetUser.id },
          data: { name: fullName.trim() },
        }).catch(() => null);
      }
    }

    let reg = await prisma.region.findFirst({
      where: { name: { equals: regName.trim(), mode: "insensitive" } },
    }).catch(() => null);

    if (!reg) {
      reg = await prisma.region.findFirst().catch(() => null);
    }
    if (!reg) {
      reg = await prisma.region.create({
        data: { name: regName.trim(), state: state || "Uttar Pradesh", baseDeliveryCharge: 49, isActive: true },
      }).catch(async () => {
        return await prisma.region.findFirst().catch(() => null);
      });
    }

    if (!reg) {
      return res.status(400).json({ error: "Unable to resolve target region in database." });
    }

    const existingCount = await prisma.address.count({ where: { userId: targetUser.id, archivedAt: null } }).catch(() => 0);
    const shouldBeDefault = isDefault !== undefined ? Boolean(isDefault) : existingCount === 0;

    if (shouldBeDefault) {
      await prisma.address.updateMany({
        where: { userId: targetUser.id },
        data: { isDefault: false },
      }).catch(() => null);
    }

    if (existingAddr) {
      const updated = await editAddress(prisma, existingAddr, {
        fullName: fullName || existingAddr.fullName,
        phone: phone || existingAddr.phone,
        pincode: pincode || existingAddr.pincode,
        isDefault: shouldBeDefault,
      });
      // null: it was deleted a moment ago on another device, so it is saved as a new one below
      if (updated) return res.status(200).json(updated);
    }

    const newAddress = await prisma.address.create({
      data: {
        userId: targetUser.id,
        regionId: reg.id,
        fullName: fullName || targetUser.name || "Customer",
        phone: phone || targetUser.phone || "",
        street: streetClean,
        city: regName,
        state: state || "Uttar Pradesh",
        pincode: String(pincode).trim(),
        isDefault: shouldBeDefault,
      },
      include: { region: true },
    });

    console.log("✓ Address saved:", newAddress.id);
    res.status(201).json(newAddress);
  } catch (err) {
    console.error("POST /api/v1/addresses error:", err.message);
    sendServerError(res, err);
  }
});

// Update Address Endpoint in Supabase DB
app.put("/api/v1/addresses/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, phone, street, city, state, pincode, isDefault } = req.body;

    const addr = await prisma.address.findUnique({ where: { id } }).catch(() => null);
    if (!addr || addr.archivedAt) {
      return res.status(404).json({ error: "Address record not found" });
    }

    if (addr.userId !== req.auth.userId && req.auth.role !== "ADMIN") {
      return res.status(403).json({ error: "You do not have permission for this action" });
    }

    const changes = {
      ...(fullName ? { fullName: fullName.trim() } : {}),
      ...(phone ? { phone: phone.trim() } : {}),
      ...(street ? { street: street.trim() } : {}),
      ...(city ? { city: city.trim() } : {}),
      ...(state ? { state: state.trim() } : {}),
      ...(pincode ? { pincode: pincode.trim() } : {}),
      ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
    };
    const badAddress = addressError(changes, addr);
    if (badAddress) return res.status(400).json({ error: badAddress });
    const updated = await editAddress(prisma, addr, changes);
    if (!updated) return res.status(404).json({ error: "Address record not found" });
    console.log("✓ Address updated in Supabase DB:", addr.id);
    return res.json(updated);
  } catch (err) {
    console.error("PUT /api/v1/addresses/:id error:", err.message);
    sendServerError(res, err);
  }
});

// Delete Address Endpoint in Supabase DB
app.delete("/api/v1/addresses/:id", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;

    const addr = await prisma.address.findUnique({ where: { id } }).catch(() => null);
    if (!addr || addr.archivedAt) {
      return res.status(404).json({ error: "Address record not found" });
    }

    if (addr.userId !== req.auth.userId && req.auth.role !== "ADMIN") {
      return res.status(403).json({ error: "You do not have permission for this action" });
    }

    await removeAddress(prisma, addr);
    console.log(`✓ Address removed from the customer's list: ${addr.id}`);
    return res.json({ success: true, count: 1 });
  } catch (err) {
    console.error("DELETE /api/v1/addresses/:id error:", err.message);
    sendServerError(res, err);
  }
});

// Orders already placed with this checkout key. A split checkout stores the key on its first order and "<key>__vN" on the rest.
async function findOrdersByKey(idempotencyKey) {
  if (!idempotencyKey) return [];
  const key = String(idempotencyKey);
  const orders = await prisma.order.findMany({
    where: { OR: [{ idempotencyKey: key }, { idempotencyKey: { startsWith: `${key}__v` } }] },
    include: CUSTOMER_ORDER_INCLUDE,
  });
  // The first order carries the key itself
  return withVendorNames(orders.sort((a, b) => a.idempotencyKey.length - b.idempotencyKey.length || (a.idempotencyKey < b.idempotencyKey ? -1 : 1)));
}

app.post("/api/v1/orders/checkout", requireAuth, requireRole("CUSTOMER"), checkoutLimiter, async (req, res) => {
  let targetCustomerId = null;
  try {
    // Prices, coupon discount and delivery fee are always computed here; amounts sent by the client are ignored
    const { items, idempotencyKey, couponCode } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "No items in order." });
    }
    if (items.length > 100) {
      return res.status(400).json({ error: "Too many items in one order." });
    }
    // The key is also searched for, so it may hold nothing that means something in a search
    if (idempotencyKey && !/^[\w-]{1,100}$/.test(String(idempotencyKey))) {
      return res.status(400).json({ error: "This order could not be read. Please open your cart and order again." });
    }

    // 1. The order always belongs to the authenticated account (never a customerId from the body)
    // No .catch on the reads below: a database error must be a 5xx the customer can retry, never a logout or a changed order
    let targetUser = await prisma.user.findUnique({ where: { id: req.auth.userId } });
    if (!targetUser && req.auth.phone) {
      targetUser = await prisma.user.findUnique({ where: { phone: req.auth.phone } });
    }
    if (!targetUser || !isActiveStatus(targetUser.status) || targetUser.role !== "CUSTOMER") {
      return res.status(401).json({ error: "Session expired. Please log in again.", invalidSession: true });
    }
    targetCustomerId = targetUser.id;

    const existingOrders = await findOrdersByKey(idempotencyKey);
    if (existingOrders.length > 0) {
      if (existingOrders.some((o) => o.customerId !== targetCustomerId)) {
        return res.status(409).json({ error: "Duplicate order request. Please refresh and try again." });
      }
      return res.json({ success: true, order: existingOrders[0], orders: existingOrders, isDuplicate: true });
    }

    // The shop must know who is ordering: the name on the address, or else the one on the account
    const sentAddress = req.body.address && typeof req.body.address === "object" ? req.body.address : {};
    const orderName = realName(sentAddress.fullName) || realName(sentAddress.name) || realName(targetUser.name);
    if (!orderName) {
      return res.status(400).json({ error: "Please add your name to place this order.", code: "DETAILS_REQUIRED" });
    }

    const waiting = await prisma.order.count({ where: { customerId: targetCustomerId, status: "PENDING" } });
    if (waiting >= MAX_WAITING_ORDERS) {
      return res.status(429).json({ error: `The shops haven't accepted ${waiting} of your orders yet. Please wait for them, or call or WhatsApp us to order more.` });
    }

    // Region list is near-static; cache briefly (catalog mutations clear it)
    let cachedRegions = getCached("checkout_regions");
    if (!cachedRegions) {
      cachedRegions = await prisma.region.findMany();
      if (cachedRegions.length > 0) setCached("checkout_regions", cachedRegions, 5 * 60 * 1000);
    }

    let reg = null;
    if (req.body.regionId) {
      reg = cachedRegions.find((r) => r.id === req.body.regionId);
    }
    if (!reg && req.body.districtName) {
      const dName = req.body.districtName.trim().toLowerCase();
      reg = cachedRegions.find((r) => r.name.toLowerCase() === dName || r.name.toLowerCase().includes(dName));
    }

    // 2. Batch query all cart products at once in 1 single fast database call!
    const itemIds = items.map((i) => i.id || i.productId).filter((v) => typeof v === "string").map((v) => parseCartId(v).listingId);
    const itemNames = items.map((i) => String(i.name || i.productName || "").trim()).filter(Boolean);

    const liveProducts = await prisma.vendorProduct.findMany({
      where: {
        approvalStatus: "APPROVED",
        isActive: true,
        vendor: { status: { not: "SUSPENDED" } },
        OR: [
          ...(itemIds.length > 0 ? [{ id: { in: itemIds } }] : []),
          ...(itemNames.length > 0 ? [{ name: { in: itemNames, mode: "insensitive" } }] : []),
        ],
      },
      include: {
        vendor: {
          select: { id: true, shopName: true, phone: true, ownerName: true, regionId: true, status: true, colorantRates: true },
        },
        masterProduct: { select: { customPacks: true } },
      },
    });

    // Listings that exist but can't be ordered now (disabled, not approved, shop suspended). The name lookup below is
    // only for carts without a listing id: it must not swap these for another shop's product at another price.
    const liveIds = new Set(liveProducts.map((p) => p.id));
    const missingIds = itemIds.filter((id) => !liveIds.has(id));
    const offSale = new Set(
      missingIds.length > 0
        ? (await prisma.vendorProduct.findMany({ where: { id: { in: missingIds } }, select: { id: true } })).map((p) => p.id)
        : []
    );

    // 3. Validate every item BEFORE any write, so a bad item can't leave partial side effects
    const validatedItems = [];
    const stockRequested = new Map();

    for (const item of items) {
      const itemQty = Number(item.quantity);
      const prodName = String(item.name || item.productName || item.title || "").trim();

      // Per-kg TMT may go up to MAX_TMT_KG_QTY; everything else is held to 10,000 once the product is known
      if (!Number.isInteger(itemQty) || itemQty < 1 || itemQty > MAX_TMT_KG_QTY) {
        throw new ClientError(`Invalid quantity for product: ${prodName || "Item"}`);
      }

      const { listingId, diameter, packUnits } = parseCartId(item.id || item.productId);
      let liveVp = liveProducts.find((p) => p.id === listingId);
      if (offSale.has(listingId)) {
        throw new ClientError(`${prodName || "An item"} is not available right now. Please remove it from your cart.`);
      }
      if (!liveVp && prodName) {
        liveVp = liveProducts.find((p) => p.name.toLowerCase() === prodName.toLowerCase());
      }

      if (!liveVp) {
        throw new ClientError(`Product not available or supplier suspended: ${prodName || "Item"}`);
      }

      const tmt = resolveTmt(liveVp.masterProduct?.customPacks, liveVp.customPacks);
      if (itemQty > 10000 && tmt?.sellBy !== "KG") {
        throw new ClientError(`Invalid quantity for product: ${prodName || "Item"}`);
      }

      if (tmt) {
        const loose = isLoose(tmt);
        // A material without sizes has one rate, so the size need not be sent
        const wantedMm = item.sizeMm ?? (loose && tmt.sizes.length === 1 && tmt.sizes[0].mm === NO_SIZE ? NO_SIZE : undefined);
        const size = findSize(tmt, wantedMm);
        if (!size) {
          const word = loose ? "size" : "thickness";
          throw new ClientError(
            loose && wantedMm === NO_SIZE
              ? `${liveVp.name} is not available right now. Please remove it from your cart.`
              : wantedMm
                ? `${liveVp.name}: ${Number(wantedMm) || ""} mm is not available right now. Please choose another ${word}.`
                : `Please open ${liveVp.name} and choose a ${word} before ordering.`
          );
        }
        // Loose material is not counted in stock (docs/rules.md 7.6)
        if (!loose) stockRequested.set(liveVp.id, (stockRequested.get(liveVp.id) || 0) + itemQty);
        validatedItems.push({
          vendorProductId: liveVp.id,
          productName: sizedName(liveVp.name, tmt.sellBy, size.mm),
          baseName: liveVp.name,
          quantity: itemQty,
          vendorId: liveVp.vendorId,
          vendor: liveVp.vendor,
          tmt,
          sizeMm: size.mm,
          shownPrice: item.price,
        });
        continue;
      }

      const paint = paintLine(liveVp, item, Boolean(packUnits));
      if (paint?.error) throw new ClientError(paint.error, paint.status);
      if (paint) {
        stockRequested.set(liveVp.id, (stockRequested.get(liveVp.id) || 0) + paint.stock);
        validatedItems.push({
          vendorProductId: liveVp.id,
          productName: paint.name,
          priceAtPurchase: paint.price,
          quantity: itemQty,
          totalPrice: round2(itemQty * paint.price),
          sizeMl: paint.sizeMl,
          unit: liveVp.unit,
          vendorId: liveVp.vendorId,
          vendor: liveVp.vendor,
        });
        continue;
      }

      const verifiedPrice = Number(liveVp.price);
      if (isNaN(verifiedPrice) || verifiedPrice <= 0) {
        throw new ClientError(`Invalid product price for ${liveVp.name}`);
      }

      // Rates by diameter from before TMT sizes are not charged here: refuse rather than charge another amount
      if (
        diameter && liveVp.customPacks?.mmPricingEnabled &&
        (!samePrice(verifiedPrice, item.price) || !liveVp.name.toLowerCase().includes(diameter))
      ) {
        throw new ClientError(`${liveVp.name} (${diameter}) can't be ordered online right now. Please remove it from your cart.`);
      }

      // A pack is ordered as its units, at the vendor's price for the pack
      let units = itemQty;
      let itemTotal = itemQty * verifiedPrice;
      if (packUnits) {
        const price = packPrice(liveVp, packUnits, item.price);
        if (price === null) {
          throw new ClientError(`${liveVp.name}: the pack of ${packUnits} is no longer sold. Please remove it from your cart.`);
        }
        units = itemQty * packUnits;
        if (units > 10000) {
          throw new ClientError(`Invalid quantity for product: ${prodName || "Item"}`);
        }
        if (item.price !== undefined && !samePrice(price, item.price)) {
          throw new ClientError(
            `${liveVp.name}: the pack of ${packUnits} now costs ₹${price.toLocaleString("en-IN")}. Please remove it from your cart and add it again.`,
            409
          );
        }
        itemTotal = itemQty * price;
      } else if (soldInPacksOnly(liveVp)) {
        throw new ClientError(`${liveVp.name} is sold only in packs. Please remove it from your cart and choose a pack.`);
      }
      stockRequested.set(liveVp.id, (stockRequested.get(liveVp.id) || 0) + units);

      validatedItems.push({
        vendorProductId: liveVp.id,
        productName: liveVp.name || prodName,
        priceAtPurchase: packUnits ? itemTotal / units : verifiedPrice,
        quantity: units,
        totalPrice: round2(itemTotal),
        packUnits,
        unit: liveVp.unit,
        vendorId: liveVp.vendorId,
        vendor: liveVp.vendor,
      });
    }

    // 3b. TMT lines: rate by size, bulk discount by the listing's total weight, delivery by the vendor's TMT weight
    // Loose material (sand, gitti) is priced the same way but apart from TMT: its own vehicle and minimum (section 7)
    const { tmt: tmtItems, loose: looseItems } = splitLines(validatedItems.filter((vi) => vi.tmt));
    const sizedItems = [...tmtItems, ...looseItems];
    const priceSized = (list) => {
      const pricing = priceTmtLines(
        list.map((vi) => ({ listingId: vi.vendorProductId, vendorId: vi.vendorId, mm: vi.sizeMm, qty: vi.quantity, tmt: vi.tmt }))
      );
      list.forEach((vi, i) => {
        const line = pricing.lines[i];
        vi.priceAtPurchase = line.unitRate;
        vi.totalPrice = line.total;
        vi.weightKg = isLoose(vi.tmt) ? null : line.kg;
        vi.sellUnit = vi.tmt.sellBy;
      });
      return pricing;
    };
    const tmtPricing = priceSized(tmtItems);
    const loosePricing = priceSized(looseItems);
    // An order for more than a listing has left is refused whole (docs/rules.md 3.1)
    const shortStockError = (vpId, stockQty) => {
      const { name } = liveProducts.find((p) => p.id === vpId);
      if (!(stockQty > 0)) return new ClientError(`${name}: none left in stock. Please remove it from your cart.`);
      const vi = validatedItems.find((t) => t.vendorProductId === vpId);
      const left = vi.tmt ? formatQty(vi.tmt.sellBy, stockQty) : vi.sizeMl ? tinLabel(stockQty * 1000) : `${stockQty} (${vi.unit || "units"})`;
      return new ClientError(`Only ${left} of ${name} left in stock. Please reduce the quantity.`);
    };
    for (const [vpId, qty] of stockRequested) {
      const { stockQty } = liveProducts.find((p) => p.id === vpId);
      if (qty > stockQty) throw shortStockError(vpId, stockQty);
    }
    // Minimum TMT order, per shop: each shop sends its own vehicle (docs/rules.md 6.7)
    if (tmtItems.length > 0) {
      const mart = (await listMarts(prisma)).find((m) => m.slug === "tmt");
      const [short] = tmtShortfalls(tmtPricing.vendors, mart);
      if (short) {
        const shop = tmtItems.find((vi) => vi.vendorId === short.vendorId).vendor?.shopName;
        throw new ClientError(
          `TMT orders start at ${formatQty("KG", mart.minQty)}. You have ${formatQty("KG", short.kg)}${shop ? ` from ${shop}` : ""}: add ${formatQty("KG", short.addKg)} more, in any brand or size.`
        );
      }
    }
    // Minimum order of a loose material, per product: all its sizes count together (docs/rules.md 7.3)
    const [looseShort] = looseShortfalls(loosePricing);
    if (looseShort) {
      const vi = looseItems.find((item) => item.vendorProductId === looseShort.listingId);
      const shop = vi.vendor?.shopName;
      throw new ClientError(
        `${vi.baseName}${shop ? ` from ${shop}` : ""} starts at ${formatQty("CFT", looseShort.minQty)}. You have ${formatQty("CFT", looseShort.qty)}: add ${formatQty("CFT", looseShort.add)} more.`
      );
    }
    // Steel, sand and gitti rates move daily: never charge a rate or delivery other than the one the customer saw
    const sizedDeliveryTotal = [tmtPricing, loosePricing].reduce(
      (sum, pricing) => sum + Object.values(pricing.vendors).reduce((part, v) => part + v.charge, 0),
      0
    );
    const shownDelivery = req.body.tmtDelivery;
    if (
      sizedItems.some((vi) => vi.shownPrice !== undefined && Math.abs(Number(vi.shownPrice) - vi.priceAtPurchase) > 0.005) ||
      (sizedItems.length > 0 && shownDelivery !== undefined && Number(shownDelivery) !== sizedDeliveryTotal)
    ) {
      throw new ClientError(
        `${looseItems.length > 0 ? "Rates" : "TMT rates"} have changed since you added them. Please check the new prices in your cart and order again.`,
        409
      );
    }

    // No district in the request: use the district of the shop the items come from
    if (!reg) {
      const vendorRegionId = validatedItems[0]?.vendor?.regionId;
      reg = cachedRegions.find((r) => r.id === vendorRegionId) || cachedRegions[0] || null;
    }
    const targetRegionName = reg?.name || (req.body.districtName || req.body.address?.city || req.body.address?.district || "Varanasi").trim();
    // Whole paise, as the cart adds them up: 22.65 x 90 is 2038.50, not 2038.4999
    const materialsSubtotal = round2(validatedItems.reduce((sum, vi) => sum + vi.totalPrice, 0));

    // 4. Address: one the customer has saved, or a new one. The driver needs all of it, so nothing is filled in here.
    let addressId = null;
    const street = String(sentAddress.street || sentAddress.line || "").trim();
    if (reg) {
      const savedAddress = await prisma.address.findFirst({
        where: {
          userId: targetCustomerId,
          archivedAt: null,
          street: { equals: street, mode: "insensitive" },
          city: { equals: targetRegionName, mode: "insensitive" },
        },
      });

      if (savedAddress) {
        addressId = savedAddress.id;
        // Saved before the customer gave a name; orders already placed keep the old details
        if (!realName(savedAddress.fullName)) await editAddress(prisma, savedAddress, { fullName: orderName });
      } else {
        const place = {
          fullName: orderName,
          phone: String(sentAddress.phone || targetUser.phone || ""),
          street,
          city: targetRegionName,
          state: String(sentAddress.state || "Uttar Pradesh"),
          pincode: String(sentAddress.pincode ?? "").trim(),
        };
        const badAddress = addressError(place);
        if (badAddress) throw new ClientError(badAddress);
        addressId = (await prisma.address.create({ data: { ...place, userId: targetCustomerId, regionId: reg.id, isDefault: false } })).id;
      }
    }
    if (!addressId) throw new ClientError("Your delivery address could not be saved. Please try again.", 503);

    // Delivery fee: the district's base charge, same rule as the checkout screen (req.body.deliveryFee is ignored)
    let calculatedDeliveryFee = districtFee(reg);

    // 4b. Coupon: the discount comes only from the coupon record, never from the request.
    // An invalid coupon rejects the order, so the customer never pays a total different from the one shown.
    const cleanCouponCode = couponCode ? String(couponCode).trim().toUpperCase() : null;
    let verifiedDiscount = 0;
    let verifiedCouponCode = null;

    if (cleanCouponCode) {
      const coupon = await findCheckoutCoupon(cleanCouponCode);
      const today = indiaToday();
      if (!coupon || coupon.isActive === false) {
        throw new ClientError(`Coupon "${cleanCouponCode}" is not valid. Please remove it and try again.`);
      }
      if (coupon.expiryDate && coupon.expiryDate < today) {
        throw new ClientError(`Coupon "${coupon.code}" has expired. Please remove it and try again.`);
      }
      const couponMinOrder = Number(coupon.minOrder) || 0;
      if (materialsSubtotal < couponMinOrder) {
        throw new ClientError(
          `Coupon "${coupon.code}" needs a minimum order of ₹${couponMinOrder.toLocaleString("en-IN")}. Please remove it and try again.`
        );
      }
      verifiedCouponCode = coupon.code;
      verifiedDiscount = Math.max(0, Number(coupon.discountAmount) || 0);
    }

    // 4c. Wallet Redemption validation & calculation
    const settings = await getActiveWalletSettings();
    const cartTotalBeforeWallet = materialsSubtotal;

    // Apply free delivery threshold if qualified. TMT and loose material have their own charge, so their value doesn't count here.
    const tmtSubtotal = sizedItems.reduce((sum, vi) => sum + vi.totalPrice, 0);
    if (settings.freeDeliveryEnabled !== false && round2(cartTotalBeforeWallet - tmtSubtotal) >= settings.freeDeliveryMinAmount) {
      calculatedDeliveryFee = 0;
    }

    let verifiedWalletDiscount = 0;
    const requestedUseWallet = req.body.useWallet === true || Boolean(req.body.walletDiscount) || Boolean(req.body.walletAmount);

    if (requestedUseWallet && settings.walletRedeemEnabled) {
      const userBalance = await getRealtimeWalletBalance(targetCustomerId, { strict: true });
      if (userBalance > 0) {
        const maxPercentLimit = Math.floor((cartTotalBeforeWallet * settings.maxWalletUsagePercent) / 100);
        const maxAllowed = Math.min(settings.maxWalletUsageFlat, maxPercentLimit, Math.floor(userBalance));
        const requested = req.body.walletDiscount !== undefined ? Number(req.body.walletDiscount) : (req.body.walletAmount !== undefined ? Number(req.body.walletAmount) : userBalance);
        verifiedWalletDiscount = Math.max(0, Math.min(Math.round(requested), maxAllowed));
      }
    }

    // 5. One order per vendor: each shop accepts, dispatches and delivers its own order,
    // so a status change by one vendor can never close another vendor's items.
    // All orders, their items, the stock decrements and the wallet redemption commit atomically.
    const vendorGroups = new Map();
    for (const vi of validatedItems) {
      if (!vendorGroups.has(vi.vendorId)) vendorGroups.set(vi.vendorId, []);
      vendorGroups.get(vi.vendorId).push(vi);
    }

    const shopGroups = [...vendorGroups.values()];
    const totals = orderTotals(
      shopGroups.map((groupItems) => {
        // TMT and loose material each bring their own charge, which replaces the normal fee; both apply if a shop sends both
        const ownCharges = [tmtPricing, loosePricing].map((pricing) => pricing.vendors[groupItems[0].vendorId]).filter(Boolean);
        return {
          goods: round2(groupItems.reduce((sum, vi) => sum + vi.totalPrice, 0)),
          delivery: ownCharges.length > 0 ? ownCharges.reduce((sum, v) => sum + v.charge, 0) : calculatedDeliveryFee,
        };
      }),
      { coupon: verifiedDiscount, wallet: verifiedWalletDiscount }
    );
    // Only what the orders really use leaves the customer's wallet
    verifiedWalletDiscount = totals.wallet;

    // Never charge a total other than the one the customer saw. Apps from before this check don't send it.
    const shownTotal = req.body.shownTotal;
    if (shownTotal !== undefined && Math.abs(Number(shownTotal) - totals.total) > 0.5) {
      throw new ClientError("Prices have changed since you added these items. Please check the new total and order again.", 409);
    }

    const orderInputs = shopGroups.map((groupItems, idx) => {
      const shopOrder = totals.orders[idx];

      return {
        data: {
          customerId: targetCustomerId,
          addressId,
          totalAmount: shopOrder.total,
          deliveryFee: shopOrder.delivery,
          discountAmount: shopOrder.discount,
          walletDiscount: shopOrder.wallet,
          couponCode: shopOrder.discount > 0 ? verifiedCouponCode : null,
          paymentMode: "COD",
          status: "PENDING",
          idempotencyKey: idempotencyKey ? (idx === 0 ? String(idempotencyKey) : `${idempotencyKey}__v${idx + 1}`) : null,
          items: {
            create: groupItems.map((vi) => ({
              vendorProductId: vi.vendorProductId,
              productName: vi.productName,
              priceAtPurchase: vi.priceAtPurchase,
              quantity: vi.quantity,
              totalPrice: vi.totalPrice,
              vendorId: vi.vendorId,
              ...(vi.tmt ? { sizeMm: vi.sizeMm, sellUnit: vi.sellUnit, weightKg: vi.weightKg } : {}),
              ...(vi.sizeMl ? { sizeMl: vi.sizeMl } : {}),
            })),
          },
        },
        include: {
          items: {
            include: {
              vendor: {
                select: { id: true, shopName: true, phone: true, ownerName: true, regionId: true },
              },
              vendorProduct: {
                select: {
                  id: true,
                  imageUrl: true,
                  masterProduct: { select: { id: true, imageUrl: true } },
                },
              },
            },
          },
          customer: { select: SAFE_USER_SELECT },
          address: true,
        },
      };
    });

    const createdOrders = await prisma.$transaction(async (tx) => {
      const created = [];
      const numbers = await nextOrderNumbers(tx, orderInputs.map(() => new Date()));
      for (const [i, input] of orderInputs.entries()) created.push(await tx.order.create({ ...input, data: { ...input.data, orderNumber: numbers[i] } }));

      // Another order may have taken the stock since the check above: then everything here rolls back.
      // Listings are always updated in the same order, so two checkouts can't block each other.
      for (const [vpId, qty] of [...stockRequested].sort(([a], [b]) => (a < b ? -1 : 1))) {
        const taken = await tx.vendorProduct.updateMany({
          where: { id: vpId, stockQty: { gte: qty } },
          data: { stockQty: { decrement: qty } },
        });
        if (taken.count === 0) {
          const now = await tx.vendorProduct.findUnique({ where: { id: vpId }, select: { stockQty: true } });
          throw shortStockError(vpId, now?.stockQty);
        }
      }

      if (verifiedWalletDiscount > 0) {
        // Two orders at once must not spend the same wallet money
        const paid = await tx.user.updateMany({
          where: { id: targetCustomerId, walletBalance: { gte: verifiedWalletDiscount } },
          data: { walletBalance: { decrement: verifiedWalletDiscount } },
        });
        // The ledger decides: the balance column may have just been written back by a request that read it earlier.
        // The update above holds the customer's row, so an order placed at the same moment is already counted here.
        const ledger = await tx.walletTransaction.aggregate({ where: { userId: targetCustomerId, status: "COMPLETED" }, _sum: { amount: true } });
        if (paid.count === 0 || round2(ledger._sum.amount ?? 0) < verifiedWalletDiscount) {
          throw new ClientError("Your wallet balance has changed. Please check the new total and order again.", 409);
        }
        // One ledger row for the whole checkout; it names the order when only one order used wallet money
        const walletOrders = created.filter((o) => Number(o.walletDiscount) > 0);
        await tx.walletTransaction.create({
          data: {
            userId: targetCustomerId,
            amount: -verifiedWalletDiscount,
            type: "ORDER_REDEMPTION",
            orderId: walletOrders.length === 1 ? walletOrders[0].id : null,
            description: `Wallet discount applied on checkout`,
          },
        });
      }
      return created;
    }, { maxWait: 10000, timeout: 15000 });

    // 6. Build response objects with guaranteed real DB items
    const fullOrders = createdOrders.map((newOrder) => ({
      ...newOrder,
      items: (newOrder.items || []).map((ci) => ({
        ...ci,
        price: Number(ci.priceAtPurchase),
        totalPrice: Number(ci.totalPrice),
        vendorName: ci.vendor?.shopName || "District Vendor",
        imageUrl: ci.vendorProduct?.imageUrl || ci.vendorProduct?.masterProduct?.imageUrl || null,
        vendorProduct: ci.vendorProduct,
      })),
      customer: {
        id: targetUser.id,
        name: targetUser.name,
        phone: targetUser.phone,
        email: targetUser.email,
        role: targetUser.role,
      },
      address: {
        id: addressId,
        street,
        city: targetRegionName,
        region: reg,
      },
    }));

    console.log(`✅ ${fullOrders.length} order(s) created (${fullOrders.map((o) => o.id).join(", ")}) for customer ${targetCustomerId}`);

    // Invalidate sync cache so newly created orders sync properly
    invalidateCache();

    // Respond IMMEDIATELY to customer
    res.status(201).json({ success: true, order: fullOrders[0], orders: fullOrders });

    // 7. Send High-Priority FCM Push Notification to each vendor in background (non-blocking)
    setImmediate(async () => {
      try {
        const { sendVendorOrderPushNotification } = require("./pushService");
        for (const fullOrder of fullOrders) {
          const firstItem = fullOrder.items[0];
          if (!firstItem?.vendorId) continue;
          await sendVendorOrderPushNotification({
            vendorId: firstItem.vendorId,
            phone: firstItem.vendor?.phone || null,
            amount: Number(fullOrder.totalAmount) || 0,
            itemCount: fullOrder.items.reduce((sum, it) => sum + (it.quantity || 1), 0),
            orderId: fullOrder.id,
            orderNumber: fullOrder.orderNumber,
          }).catch((e) => console.warn("FCM push send error:", e.message));
          if (firstItem.vendor) await staffNotices.noticeNewOrder(prisma, fullOrder, firstItem.vendor);
        }
      } catch (pushErr) {
        console.warn("FCM push dispatch note:", pushErr.message);
      }
    });
  } catch (err) {
    // The same checkout sent twice: the other request may have placed the order meanwhile (this one then fails on the
    // unique key, or on the stock or wallet money the other one took). The customer gets that order, not an error.
    const placed = targetCustomerId && !res.headersSent ? await findOrdersByKey(req.body?.idempotencyKey).catch(() => []) : [];
    if (placed.length > 0 && placed.every((o) => o.customerId === targetCustomerId)) {
      return res.json({ success: true, order: placed[0], orders: placed, isDuplicate: true });
    }
    sendServerError(res, err, "Order checkout");
  }
});

// Vendor FCM Device Token Registration (for background push notifications when app is killed)
app.post("/api/v1/vendor/fcm-token", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const token = cleanDeviceToken(req.body?.token);
    const { saveToken } = require("./pushService");
    // A rep's or the admin's own phone: it rings for new orders and new shops (staffNotices.js)
    if (token && req.auth.role !== "VENDOR" && req.body?.vendorId === req.auth.userId) {
      await saveToken(staffNotices.staffDevice(req.auth.userId), token);
      return res.json({ success: true, message: "FCM token registered successfully" });
    }
    let vendor;
    if (req.auth.role === "VENDOR") {
      // A device can only be bound to the logged-in vendor's own shop
      vendor = await resolveOwnVendor(req);
      if (!vendor) return res.status(403).json({ error: "Vendor profile not found for this account" });
    } else {
      // DR / ADMIN: an existing vendor only, and for a DR one in their own district
      if (typeof req.body?.vendorId !== "string" || !req.body.vendorId) {
        return res.status(400).json({ error: "vendorId and token are required" });
      }
      vendor = await findVendorByExactId(req.body.vendorId);
      if (!vendor) return res.status(404).json({ error: "Vendor not found" });
      if (req.auth.role === "DR" && !(await drCanManageVendor(req.auth, vendor))) {
        return res.status(403).json({ error: "You do not have permission for this action" });
      }
    }
    if (!token) {
      return res.status(400).json({ error: "vendorId and token are required" });
    }
    await saveToken(vendor.id, token, vendor.phone);
    res.json({ success: true, message: "FCM token registered successfully" });
  } catch (err) {
    sendServerError(res, err, "FCM token save");
  }
});

// Vendor FCM Device Token Deregistration (Called when vendor logs out).
// Anyone holding the device token may unlink that device; unlinking by vendorId needs that vendor's session,
// a DR of that vendor's district, or an admin.
async function handleRemoveFcmToken(req, res) {
  try {
    const rawToken = req.body?.token;
    const token = cleanDeviceToken(rawToken);
    if (rawToken !== undefined && rawToken !== null && rawToken !== "" && !token) {
      return res.status(400).json({ error: "token is required" });
    }
    let vendorId = null;
    if (req.auth?.role === "VENDOR") {
      vendorId = (await resolveOwnVendor(req))?.id || null;
    } else if (req.auth?.role === "ADMIN" || req.auth?.role === "DR") {
      // Logout sends the caller's own user id, which matches no vendor: then only the token is unlinked
      const vendor = await findVendorByExactId(req.body?.vendorId);
      if (vendor) {
        if (req.auth.role === "DR" && !(await drCanManageVendor(req.auth, vendor))) {
          return res.status(403).json({ error: "You do not have permission for this action" });
        }
        vendorId = vendor.id;
      }
    }
    // Logging out: only the device that was sent stops ringing. A browser has no device token, so nothing changes.
    if (!token && req.auth?.role === "VENDOR") return res.json({ success: true, message: "No device to remove" });
    if (!token && !vendorId) {
      return res.status(400).json({ error: "token is required" });
    }
    const { removeToken } = require("./pushService");
    await removeToken(token ? null : vendorId, token);
    res.json({ success: true, message: "FCM token removed successfully" });
  } catch (err) {
    sendServerError(res, err, "FCM token remove");
  }
}
app.delete("/api/v1/vendor/fcm-token", optionalAuth, handleRemoveFcmToken);
app.post("/api/v1/vendor/fcm-token/deregister", optionalAuth, handleRemoveFcmToken);

// 12. PRODUCT REVIEWS ENDPOINTS (Supabase DB Persistence)
app.get("/api/v1/reviews", async (req, res) => {
  try {
    const { productId } = req.query;
    const whereClause = productId ? { productId } : {};

    const reviews = await prisma.review.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    res.json(reviews);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/reviews", requireAuth, reviewLimiter, async (req, res) => {
  try {
    if (req.auth.role !== "CUSTOMER") {
      return res.status(403).json({
        error: "Admin, DR, and Vendor accounts cannot post product reviews. Only verified customers can write reviews.",
      });
    }

    const { productId, rating } = req.body;
    const comment = String(req.body.comment || "").trim();
    if (!productId || typeof productId !== "string" || !comment) {
      return res.status(400).json({ error: "productId and comment are required" });
    }
    const cleanRating = Math.round(Number(rating) || 5);
    if (cleanRating < 1 || cleanRating > 5) {
      return res.status(400).json({ error: "Rating must be between 1 and 5" });
    }
    if (comment.length > 2000) {
      return res.status(400).json({ error: "Review is too long" });
    }

    const review = await saveReview(prisma, { userId: req.auth.userId, productId, rating: cleanRating, comment });
    res.status(201).json(review);
  } catch (err) {
    sendServerError(res, err, "Review");
  }
});

// 13. NOTIFICATIONS ENDPOINTS (Admin Broadcast & Real-Time Customer Alerts)
app.get("/api/v1/notifications/me", requireAuth, async (req, res) => {
  try {
    // Admins see only their own rows (= the broadcasts they sent); everyone else sees their own rows plus broadcasts
    const whereClause = req.auth.role === "ADMIN"
      ? { userId: req.auth.userId }
      : { OR: [{ userId: req.auth.userId }, { isBroadcast: true }] };

    const rawList = await prisma.notification.findMany({
      where: whereClause,
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }).catch(() => []);

    const uniqueList = Array.from(
      new Map(rawList.map((n) => [n.id, n])).values()
    );
    res.json(uniqueList);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.get("/api/v1/notifications", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { userId } = req.query;
    const whereClause = {};
    if (userId && userId.length > 20) {
      whereClause.userId = userId;
    }

    const rawList = await prisma.notification.findMany({
      where: whereClause,
      include: { user: { select: SAFE_USER_SELECT } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }).catch(() => []);

    const uniqueList = Array.from(
      new Map(rawList.map((n) => [n.id, n])).values()
    );

    res.json(uniqueList);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/notifications", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { title, message, userId } = req.body || {};
    if (typeof title !== "string" || typeof message !== "string" || !title.trim() || !message.trim()) {
      return res.status(400).json({ error: "Title and message are required" });
    }

    // With a userId: a private notice to that user. Without: a broadcast, stored on the sending admin's own row.
    const isBroadcast = userId === undefined || userId === null || userId === "";
    if (!isBroadcast && typeof userId !== "string") {
      return res.status(400).json({ error: "userId must be a string" });
    }
    const targetUser = await prisma.user.findUnique({ where: { id: isBroadcast ? req.auth.userId : userId }, select: { id: true } });
    if (!targetUser) {
      return res.status(404).json({ error: "User not found" });
    }

    const notif = await prisma.notification.create({
      data: {
        userId: targetUser.id,
        title: title.trim(),
        message: message.trim(),
        isRead: false,
        isBroadcast,
      },
    });

    console.log(`📢 Real-Time Notification saved in Supabase PostgreSQL DB: "${notif.title}" (${notif.id})`);
    res.status(201).json({ success: true, notification: notif });
  } catch (err) {
    console.error("POST /api/v1/notifications error:", err);
    sendServerError(res, err);
  }
});

app.patch("/api/v1/notifications/:id/read", requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.notification.updateMany({
      where: req.auth.role === "ADMIN" ? { id } : { id, userId: req.auth.userId },
      data: { isRead: true },
    }).catch(() => null);
    res.json({ success: true, id });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.patch("/api/v1/notifications/read-all", requireAuth, async (req, res) => {
  try {
    const targetUserId = req.auth?.userId;
    if (targetUserId) {
      await prisma.notification.updateMany({
        where: { userId: targetUserId },
        data: { isRead: true },
      }).catch(() => null);
    }
    res.json({ success: true, message: "All notifications marked as read" });
  } catch (err) {
    sendServerError(res, err);
  }
});

// A device is bound only to the customer in the verified session; body userId / phone are ignored
app.post("/api/v1/notifications/device-token", requireAuth, async (req, res) => {
  try {
    const token = cleanDeviceToken(req.body?.token);
    if (!token) return res.status(400).json({ error: "token is required" });
    const { saveCustomerToken } = require("./pushService");
    await saveCustomerToken(req.auth.userId, token, req.auth.phone || null);
    console.log(`✅ Customer device FCM token saved: ${req.auth.userId}`);
    res.json({ success: true });
  } catch (err) {
    sendServerError(res, err, "Save customer device token");
  }
});

// Signed in: unlinks the caller's own rows (and the given token). Anonymous: only the exact device token.
app.post("/api/v1/notifications/device-token/deregister", optionalAuth, async (req, res) => {
  try {
    const rawToken = req.body?.token;
    const token = cleanDeviceToken(rawToken);
    if (rawToken !== undefined && rawToken !== null && rawToken !== "" && !token) {
      return res.status(400).json({ error: "token is required" });
    }
    const userId = req.auth?.userId || null;
    if (!userId && !token) return res.status(400).json({ error: "token is required" });
    const { removeCustomerToken } = require("./pushService");
    // With a token only that device is unlinked, so a customer's other phone keeps its order updates
    await removeCustomerToken(token ? null : userId, token);
    console.log(`🔒 Customer device FCM token unlinked on logout for: ${userId || "device token"}`);
    res.json({ success: true });
  } catch (err) {
    sendServerError(res, err, "Deregister customer device token");
  }
});

app.delete("/api/v1/notifications", requireAuth, async (req, res) => {
  try {
    // Every role clears only its own rows (for an admin: the broadcasts it sent)
    await prisma.notification.deleteMany({ where: { userId: req.auth.userId } });
    res.json({ success: true });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.delete("/api/v1/notifications/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { id } = req.params;
    await prisma.notification.deleteMany({ where: { id } }).catch(() => null);
    res.json({ success: true });
  } catch (err) {
    sendServerError(res, err);
  }
});

app.use(ASSISTANT_PATH, assistant.routes({ prisma, publicCatalog, walletSettings: getActiveWalletSettings }));

// Unknown API routes return JSON instead of Express's HTML page
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Final error handler: malformed JSON bodies, oversized payloads and anything thrown synchronously
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body" });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request body too large" });
  }
  sendServerError(res, err, `${req.method} ${req.path}`);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

// Start Express Server, only once APP_ENV matches the database marker
let server = null;
let shuttingDown = false;
enforceBoot(prisma).then(async () => {
  if (shuttingDown) return;
  await ensureOtpSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureStaffSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureNotificationSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureOrderItemSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureOrderNumbers(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureAddressSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureMartSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureColorantColumn(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureSubCategoriesAndBackfill(prisma).catch((err) => {
    console.warn("[boot] subcategories backfill skipped:", err?.message || err);
  });
  if (shuttingDown) return;
  server = app.listen(PORT, () => {
    console.log(`🚀 BuildCity Express Gateway running live on http://localhost:${PORT}`);
  });
  // Longer than the proxy keeps an idle connection (Traefik: 90 s), so it never reuses one we are just closing
  server.keepAliveTimeout = 95 * 1000;
  server.headersTimeout = 100 * 1000;
  startLateOrderReminders(prisma, { shouldStop: () => shuttingDown });
}).catch(async (e) => {
  // Never listen with a half-provisioned schema: exit non-zero so the deploy stays on the old container.
  console.error("[boot] refusing to start: " + String((e && e.message) || e).replace(/\s+/g, " ").trim());
  await prisma.$disconnect().catch(() => null);
  process.exit(1);
});

// Graceful shutdown: finish in-flight requests (e.g. checkouts) before the platform stops the container
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received: closing HTTP server...`);
  const done = async () => {
    await prisma.$disconnect().catch(() => null);
    process.exit(0);
  };
  if (server) server.close(done);
  else done();
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
