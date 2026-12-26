require("dotenv").config();
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const compression = require("compression");
const { PrismaClient } = require("@prisma/client");
const { issueToken, requireAuth, optionalAuth, requireRole, requireSelfOrAdmin } = require("./middleware/auth");
const appEnv = require("./appEnv");
const { enforceBoot, getEnvInfo } = appEnv;
const outbox = require("./outbox");
const { createDrRegionResolver, drSelfWhere, DrScopeUnavailableError } = require("./drScope");
const { ensureSubCategoriesAndBackfill } = require("./subcategories");
const {
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  OTP_GENERIC_ERROR,
  ALLOWED_OTP_TYPES,
  normalizePhone,
  isValidPhoneInput,
  hashOtp,
  otpMatches,
  legacyOtpHints,
  planOtpRequest,
  ensureOtpSchema,
} = require("./otp");
const {
  SESSION_EXPIRED_BODY,
  PARTNER_LOGIN_ERROR,
  ADMIN_PHONE,
  STAFF_ERRORS,
  StaffError,
  normalizeStaffPhone,
  checkNewPassword,
  isActiveStatus,
  decidePartnerLogin,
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
  validateMasterSizeRates,
  validateListingSizeRates,
} = require("./steelPricing");
const { parseCartId, packPrice, samePrice, soldInPacksOnly } = require("./packs");
const { districtFee, orderTotals } = require("./orderTotals");
const STAGING_OTP = "654321";
const TEST_PHONE_RE = /^10000\d{5}$/;

const app = express();
app.set("trust proxy", 1);
const prisma = new PrismaClient();
try {
  const { setPrismaClient } = require("./pushService");
  setPrismaClient(prisma);
} catch {}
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
app.use(express.json());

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
  if (err instanceof ClientError) {
    return res.status(err.status).json({ error: err.message });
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
const CACHE_NEUTRAL_PREFIXES = [
  "/api/v1/auth/",
  "/api/v1/cart",
  "/api/v1/addresses",
  "/api/v1/notifications",
  "/api/v1/reviews",
  "/api/v1/users",
  "/api/v1/vendor/fcm-token",
];
app.use((req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method) && !CACHE_NEUTRAL_PREFIXES.some((p) => req.path.startsWith(p))) {
    res.on("finish", () => {
      invalidateCache();
    });
  }
  next();
});

// Dedicated Customer OTP Rate Limiters (DO NOT apply to Partner password login)
const otpRequestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  keyGenerator: (req) => {
    const p = normalizePhone(req.body?.phone);
    return p.length === 10 ? `otp-req:${p}` : `otp-req-ip:${req.ip}`;
  },
  message: { error: "Too many OTP requests. Please try again after an hour." },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
});

// Per-IP cap on OTP sends so one client can't pump SMS to many different numbers
const otpRequestIpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 30,
  keyGenerator: (req) => String(req.ip),
  message: { error: "Too many OTP requests. Please try again after an hour." },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
});

// Brute-force protection for Partner (Admin / DR / Vendor) password login
const partnerLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 mins
  max: 10,
  keyGenerator: (req) => `${req.ip}|${String(req.body?.phone || "").replace(/\D/g, "")}`,
  message: { error: "Too many login attempts. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  validate: false,
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 mins
  max: 10,
  keyGenerator: (req) => {
    const p = normalizePhone(req.body?.phone);
    return p.length === 10 ? `otp-ver:${p}` : `otp-ver-ip:${req.ip}`;
  },
  message: { error: "Too many attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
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
    drRegionResolver.clear();
  } else {
    for (const k of memoryCache.keys()) {
      if (k.startsWith(prefix)) memoryCache.delete(k);
    }
  }
}

// Health check (Coolify/Railway healthcheck): cheap DB round-trip, 503 when the DB is unreachable.
// The DB result is cached ~5s (and concurrent checks share one query) so anonymous probe floods
// can't drain the Prisma pool.
const HEALTH_CACHE_MS = 5000;
let healthCache = { at: 0, ok: false, error: null };
let healthInflight = null;
async function checkDbHealth() {
  if (Date.now() - healthCache.at < HEALTH_CACHE_MS) return healthCache;
  if (!healthInflight) {
    healthInflight = (async () => {
      try {
        await prisma.$queryRaw`SELECT 1`;
        healthCache = { at: Date.now(), ok: true, error: null };
      } catch (err) {
        healthCache = { at: Date.now(), ok: false, error: err.message };
      } finally {
        healthInflight = null;
      }
      return healthCache;
    })();
  }
  return healthInflight;
}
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

let couponsList = [
  { id: "cp-1", code: "BUILDCITY100", title: "Flat ₹100 OFF", minOrder: 1000, discountAmount: 100, expiryDate: "2026-12-31", isActive: true, desc: "Valid on orders above ₹1,000" },
  { id: "cp-2", code: "SUPER500", title: "Flat ₹500 OFF", minOrder: 5000, discountAmount: 500, expiryDate: "2026-12-31", isActive: true, desc: "Bulk order discount above ₹5,000" },
  { id: "cp-3", code: "WELCOME200", title: "Flat ₹200 OFF", minOrder: 1500, discountAmount: 200, expiryDate: "2026-12-31", isActive: true, desc: "Special welcome coupon for new site orders" },
];

// Coupon for checkout, from the same source the storefront lists (public-catalog):
// the coupons table, or the built-in list above only while that table is empty.
async function findCheckoutCoupon(code) {
  const dbCoupon = await prisma.coupon.findUnique({ where: { code } });
  if (dbCoupon) return dbCoupon;
  const couponCount = await prisma.coupon.count();
  if (couponCount > 0) return null;
  return couponsList.find((c) => c.code === code) || null;
}

let bannersList = [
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
app.get("/api/v1/public-catalog", async (req, res) => {
  const cacheKey = "public_catalog";
  const cached = getCached(cacheKey);
  if (cached) {
    res.setHeader("X-Cache", "HIT");
    return res.json(cached);
  }

  try {
    const [categories, regions, listings, coupons, masterProducts, dbBanners, marts] = await Promise.all([
      prisma.category.findMany({
        include: { subCategories: { orderBy: { name: "asc" } } },
        orderBy: { name: "asc" },
      }).catch(() => []),
      prisma.region.findMany({ orderBy: { name: "asc" } }).catch(() => []),
      // Storefront only: approved, active listings of shops that are neither suspended nor soft-deleted
      prisma.vendorProduct.findMany({
        where: { approvalStatus: "APPROVED", isActive: true, vendor: { status: { not: "SUSPENDED" }, disabledAt: null } },
        include: {
          vendor: {
            select: {
              id: true,
              shopName: true,
              status: true,
              regionId: true,
              region: true,
            },
          },
          masterProduct: true,
        },
        orderBy: { submittedOn: "desc" },
      }).catch(() => []),
      prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      prisma.productMaster.findMany({ include: { category: true, subCategory: true }, orderBy: { createdAt: "desc" } }).catch(() => []),
      prisma.banner.findMany({ orderBy: { displayOrder: "asc" } }).catch(() => []),
      listMarts(prisma).catch(() => []),
    ]);

    const finalBanners = dbBanners && dbBanners.length > 0 ? dbBanners : bannersList;
    // The hardcoded list is only a fallback for an empty coupons table, never for "every DB coupon is inactive"
    const dbCoupons = coupons || [];
    const activeCoupons = dbCoupons.filter((c) => c.isActive === true);
    const subCategories = (categories || []).flatMap((cat) =>
      (cat.subCategories || []).map((sc) => ({ ...sc, categoryName: cat.name }))
    );

    const result = {
      categories,
      subCategories,
      regions,
      listings,
      coupons: dbCoupons.length > 0 ? activeCoupons : couponsList.filter((c) => c.isActive),
      masterProducts,
      banners: finalBanners,
      marts,
    };

    // No marts means that read failed: try again soon, so customers don't go on missing the minimum order
    setCached(cacheKey, result, marts.length > 0 ? 900000 : 30000); // 15 mins (900s) cache — 95% Supabase Egress Reduction
    res.setHeader("X-Cache", "MISS");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.json(result);
  } catch (err) {
    sendServerError(res, err);
  }
});

// A listing belongs to a district through its shop or its own region
const listingsInRegionsWhere = (regionIds) => ({
  OR: [{ vendor: { regionId: { in: regionIds } } }, { regionId: { in: regionIds } }],
});

const CLOUD_SYNC_CACHE_TTL_MS = 15000;
const SYNC_ORDERS_PAGE_SIZE = 50;
const SYNC_USERS_PAGE_SIZE = 100;
const SYNC_USER_SELECT = { id: true, name: true, phone: true, email: true, role: true, status: true, productCount: true, createdAt: true };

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
    const fetchPromises = [
      isVendor || (role === "DR" && !drsWhere) ? Promise.resolve([]) : prisma.dR.findMany({
        where: drsWhere ? { AND: [drsWhere, { disabledAt: null }] } : { disabledAt: null },
        include: { region: true, user: { select: { id: true, name: true, phone: true, email: true, role: true } } },
        orderBy: { joinedOn: "desc" },
      }).then(list => list.map(d => { const { password, ...safe } = d; return safe; })).catch(() => []),
      prisma.vendor.findMany({
        where: { ...(isVendor ? { id: ownVendor.id } : drRegionIds ? { regionId: { in: drRegionIds } } : {}), disabledAt: null },
        include: { region: true, user: { select: { id: true, name: true, phone: true, email: true, role: true } } },
        orderBy: { joinedOn: "desc" },
      }).then(list => list.map(v => { const { password, ...safe } = v; return safe; })).catch(() => []),
      prisma.productMaster.findMany({ include: { category: true, subCategory: true }, orderBy: { createdAt: "desc" } }).catch(() => []),
      prisma.category.findMany({ include: { subCategories: { orderBy: { name: "asc" } } }, orderBy: { name: "asc" } }).catch(() => []),
      prisma.region.findMany({ orderBy: { name: "asc" } }).catch(() => []),
      // Orders: newest page plus every still-open order; older ones load via GET /orders?cursor=
      // Vendors and DRs skip this: their dashboards load orders and totals themselves
      // (/orders/vendor/:id, /orders?regionId=, /orders/summary), so computing them here too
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
          : drRegionIds ? listingsInRegionsWhere(drRegionIds) : undefined,
        include: {
          vendor: {
            select: {
              id: true,
              shopName: true,
              status: true,
              regionId: true,
              region: true,
            },
          },
          masterProduct: true,
        },
        orderBy: { submittedOn: "desc" },
      }).catch(() => []),
      // Coupons and banners are unused on the vendor and DR dashboards
      skipsSyncOrders ? Promise.resolve([]) : prisma.coupon.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      skipsSyncOrders ? Promise.resolve([]) : prisma.banner.findMany({ orderBy: { displayOrder: "asc" } }).catch(() => []),
      listMarts(prisma).catch(() => []),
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
          findPage(prisma.user, { select: SYNC_USER_SELECT }, { take: SYNC_USERS_PAGE_SIZE, cursor: null }),
          prisma.user.count(),
          prisma.user.count({ where: { role: "CUSTOMER" } }),
        ]).catch((err) => {
          console.error("Cloud sync users error:", err);
          return [{ items: [], nextCursor: null, hasMore: false }, 0, 0];
        })
      );
    }

    const results = await Promise.all(fetchPromises);
    const [drs, vendors, masterProducts, categories, regions, ordersPage, listings, coupons, dbBanners, marts, ordersSummary, usersResult] = results;
    const [usersPage, usersTotal, customersTotal] = usersResult || [null, 0, 0];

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
      usersPage: usersPage ? { nextCursor: usersPage.nextCursor, hasMore: usersPage.hasMore, total: usersTotal, customers: customersTotal } : null,
      banners: skipsSyncOrders ? [] : dbBanners && dbBanners.length > 0 ? dbBanners : bannersList,
      marts,
    };

    setCached(cacheKey, data, CLOUD_SYNC_CACHE_TTL_MS);
    res.setHeader("X-Cache", "MISS");
    res.json(data);
  } catch (err) {
    sendServerError(res, err);
  }
});

// Password Login Endpoint — Phone & Password Login for Admin, DR, and Vendor Partners
app.post("/api/v1/auth/vendor/login", partnerLoginLimiter, async (req, res) => {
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
            where: { userId: user.id, disabledAt: null, status: "APPROVED" },
            include: { region: true, user: true },
            orderBy: { joinedOn: "desc" },
          }),
        ])
      : [null, null];

    // One generic 401 for every failure: unknown phone, wrong password, disabled/deleted/suspended/pending accounts
    const decision = await decidePartnerLogin({ phone10, password: cleanPassword, user, dr, vendor }, (p, h) => bcrypt.compare(p, h));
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
    const dbCoupons = await prisma.coupon.findMany({ where: { isActive: true }, orderBy: { createdAt: "desc" } }).catch(() => []);
    res.json(dbCoupons || []);
  } catch {
    res.json([]);
  }
});

app.post("/api/v1/coupons", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { code, title, discountAmount, minOrder, expiryDate, desc, isActive } = req.body;
  if (!code || !code.trim()) {
    return res.status(400).json({ error: "Coupon code is required" });
  }
  const cleanCode = code.trim().toUpperCase();

  try {
    const created = await prisma.coupon.create({
      data: {
        code: cleanCode,
        title: title ? title.trim() : `Flat ₹${discountAmount || 100} OFF`,
        discountAmount: Number(discountAmount) || 100,
        minOrder: Number(minOrder) || 1000,
        expiryDate: expiryDate || "2026-12-31",
        desc: desc || `Valid on orders above ₹${minOrder || 1000}`,
        isActive: isActive !== false,
      },
    });

    couponsList = couponsList.filter((c) => c.code !== cleanCode);
    couponsList.unshift(created);

    res.status(201).json(created);
  } catch (err) {
    console.error("Create coupon DB note:", err.message);
    const newCoupon = {
      id: "cp-" + Date.now(),
      code: cleanCode,
      title: title ? title.trim() : `Flat ₹${discountAmount || 100} OFF`,
      discountAmount: Number(discountAmount) || 100,
      minOrder: Number(minOrder) || 1000,
      expiryDate: expiryDate || "2026-12-31",
      desc: desc || `Valid on orders above ₹${minOrder || 1000}`,
      isActive: isActive !== false,
    };
    couponsList = couponsList.filter((c) => c.code !== cleanCode);
    couponsList.unshift(newCoupon);
    res.status(201).json(newCoupon);
  }
});

app.patch("/api/v1/coupons/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { id } = req.params;
  const { code, title, discountAmount, minOrder, expiryDate, desc, isActive } = req.body;

  let targetCoupon = await prisma.coupon.findFirst({
    where: { OR: [{ id }, { code: { equals: id.trim(), mode: "insensitive" } }] },
  }).catch(() => null);

  const cleanCode = code ? code.trim().toUpperCase() : undefined;

  if (targetCoupon) {
    try {
      const updated = await prisma.coupon.update({
        where: { id: targetCoupon.id },
        data: {
          ...(cleanCode ? { code: cleanCode } : {}),
          ...(title ? { title: title.trim() } : {}),
          ...(discountAmount !== undefined ? { discountAmount: Number(discountAmount) } : {}),
          ...(minOrder !== undefined ? { minOrder: Number(minOrder) } : {}),
          ...(expiryDate !== undefined ? { expiryDate } : {}),
          ...(desc !== undefined ? { desc: desc.trim() } : {}),
          ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
        },
      });

      couponsList = couponsList.map((c) => (c.id === updated.id || c.code === updated.code ? updated : c));
      return res.json(updated);
    } catch (err) {
      console.error("Patch coupon DB error:", err.message);
    }
  }

  const index = couponsList.findIndex((c) => c.id === id || c.code === id.toUpperCase());
  if (index !== -1) {
    const current = couponsList[index];
    const updated = {
      ...current,
      ...(cleanCode ? { code: cleanCode } : {}),
      ...(title ? { title: title.trim() } : {}),
      ...(discountAmount !== undefined ? { discountAmount: Number(discountAmount) } : {}),
      ...(minOrder !== undefined ? { minOrder: Number(minOrder) } : {}),
      ...(expiryDate !== undefined ? { expiryDate } : {}),
      ...(desc !== undefined ? { desc: desc.trim() } : {}),
      ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
    };
    couponsList[index] = updated;
    return res.json(updated);
  }

  res.status(404).json({ error: "Coupon not found" });
});

app.delete("/api/v1/coupons/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { id } = req.params;
  const rawId = (id || "").trim();

  try {
    const del = await prisma.coupon.deleteMany({
      where: {
        OR: [
          { id: rawId },
          { code: { equals: rawId.toUpperCase(), mode: "insensitive" } },
        ],
      },
    }).catch(() => null);

    console.log(`✓ Deleted ${del?.count || 0} coupon(s) for "${rawId}" from Supabase DB`);
  } catch (err) {
    console.error("Delete coupon DB error:", err.message);
  }

  couponsList = couponsList.filter((c) => c.id !== rawId && c.code !== rawId.toUpperCase());
  res.json({ success: true, message: "Coupon deleted" });
});

// Banners Endpoints with Supabase PostgreSQL Direct Sync
app.get("/api/v1/banners", async (req, res) => {
  try {
    const { activeOnly } = req.query;
    const cacheKey = `banners_${activeOnly}`;
    const cached = getCached(cacheKey);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      return res.json(cached);
    }

    const whereClause = activeOnly === "true" ? { isActive: true } : {};
    let list = await prisma.banner.findMany({
      where: whereClause,
      orderBy: { displayOrder: "asc" },
    }).catch(() => []);

    if (!list || list.length === 0) {
      list = activeOnly === "true" ? bannersList.filter((b) => b.isActive !== false) : bannersList;
    }
    setCached(cacheKey, list, 900000); // 15 mins
    res.setHeader("X-Cache", "MISS");
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.json(list);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/banners", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { tag, title, imageUrl, targetUrl, isActive, displayOrder } = req.body;
  if (!imageUrl || !imageUrl.trim()) {
    return res.status(400).json({ error: "Banner Image URL is required" });
  }

  const cleanOrder = Number(displayOrder) || (await prisma.banner.count().catch(() => bannersList.length)) + 1;

  try {
    const created = await prisma.banner.create({
      data: {
        tag: tag ? tag.trim() : "BUILD YOUR DREAM SPACE",
        title: title ? title.trim() : "Quality Products. Best Prices.",
        imageUrl: imageUrl.trim(),
        targetUrl: targetUrl ? targetUrl.trim() : "/categories",
        isActive: isActive !== false,
        displayOrder: cleanOrder,
      },
    });

    bannersList = bannersList.filter((b) => b.id !== created.id);
    bannersList.push(created);
    invalidateCache();

    console.log(`✅ Banner created directly in Supabase DB: "${created.title}" (${created.id})`);
    return res.status(201).json(created);
  } catch (err) {
    console.error("Create banner DB note:", err.message);
    const newBanner = {
      id: "b-" + Date.now(),
      tag: tag ? tag.trim() : "BUILD YOUR DREAM SPACE",
      title: title ? title.trim() : "Quality Products. Best Prices.",
      imageUrl: imageUrl.trim(),
      targetUrl: targetUrl ? targetUrl.trim() : "/categories",
      isActive: isActive !== false,
      displayOrder: cleanOrder,
      createdAt: new Date().toISOString(),
    };
    bannersList.push(newBanner);
    invalidateCache();
    return res.status(201).json(newBanner);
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
    // Upsert directly into Supabase DB: updates if exists, creates if missing (handles seed IDs like b-1, b-2, b-3)
    const existing = await prisma.banner.findUnique({ where: { id } }).catch(() => null);

    let result;
    if (existing) {
      result = await prisma.banner.update({
        where: { id },
        data: updateData,
      });
    } else {
      const fallbackItem = bannersList.find((b) => b.id === id) || {};
      result = await prisma.banner.create({
        data: {
          id,
          tag: tag !== undefined ? tag.trim() : (fallbackItem.tag || "BUILD YOUR DREAM SPACE"),
          title: title !== undefined ? title.trim() : (fallbackItem.title || "Quality Products. Best Prices."),
          imageUrl: imageUrl !== undefined ? imageUrl.trim() : (fallbackItem.imageUrl || "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788936739/buildcitybanner.jpg"),
          targetUrl: targetUrl !== undefined ? targetUrl.trim() : (fallbackItem.targetUrl || "/categories"),
          isActive: isActive !== undefined ? Boolean(isActive) : (fallbackItem.isActive !== false),
          displayOrder: displayOrder !== undefined ? Number(displayOrder) : (fallbackItem.displayOrder || 1),
        },
      });
    }

    // Sync in-memory fallback list
    bannersList = bannersList.map((b) => (b.id === id ? { ...b, ...result } : b));
    if (!bannersList.some((b) => b.id === id)) {
      bannersList.push(result);
    }
    invalidateCache();

    console.log(`✅ Banner ${id} updated live in Supabase DB: isActive=${result.isActive}, title="${result.title}"`);
    return res.json(result);
  } catch (err) {
    console.error("Patch banner DB error:", err.message);
    const index = bannersList.findIndex((b) => b.id === id);
    if (index !== -1) {
      const updated = {
        ...bannersList[index],
        ...updateData,
        updatedAt: new Date().toISOString(),
      };
      bannersList[index] = updated;
      invalidateCache();
      return res.json(updated);
    }
    return res.status(404).json({ error: "Banner not found" });
  }
});

app.delete("/api/v1/banners/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.banner.deleteMany({ where: { id } }).catch(() => null);
    console.log(`✅ Banner ${id} deleted from Supabase DB`);
  } catch (err) {
    console.error("Delete banner DB error:", err.message);
  }

  const prevCount = bannersList.length;
  bannersList = bannersList.filter((b) => b.id !== id);
  invalidateCache();
  res.json({ success: true, deleted: prevCount !== bannersList.length });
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
        freeDeliveryMinAmount: !isNaN(Number(settings.freeDeliveryMinAmount)) ? Number(settings.freeDeliveryMinAmount) : 25000.0,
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

    const updatedData = {
      referralEnabled: referralEnabled !== undefined ? Boolean(referralEnabled) : cachedWalletSettings.referralEnabled,
      cashbackEnabled: cashbackEnabled !== undefined ? Boolean(cashbackEnabled) : cachedWalletSettings.cashbackEnabled,
      cashbackType: "PERCENTAGE",
      cashbackValue: !isNaN(Number(cashbackValue)) ? Number(cashbackValue) : cachedWalletSettings.cashbackValue,
      minOrderForCashback: !isNaN(Number(minOrderForCashback)) ? Math.max(0, Number(minOrderForCashback)) : cachedWalletSettings.minOrderForCashback,
      maxCashbackCap: !isNaN(Number(maxCashbackCap)) ? Math.max(0, Number(maxCashbackCap)) : cachedWalletSettings.maxCashbackCap,
      referralRewardType: "PERCENTAGE",
      referrerReward: !isNaN(Number(referrerReward)) ? Math.max(0, Number(referrerReward)) : cachedWalletSettings.referrerReward,
      maxReferralRewardCap: !isNaN(Number(maxReferralRewardCap)) ? Math.max(0, Number(maxReferralRewardCap)) : cachedWalletSettings.maxReferralRewardCap,
      refereeRewardType: refereeRewardType === "PERCENTAGE" ? "PERCENTAGE" : "FLAT",
      refereeReward: !isNaN(Number(refereeReward)) ? Math.max(0, Number(refereeReward)) : cachedWalletSettings.refereeReward,
      walletRedeemEnabled: walletRedeemEnabled !== undefined ? Boolean(walletRedeemEnabled) : cachedWalletSettings.walletRedeemEnabled,
      maxWalletUsagePercent: !isNaN(Number(maxWalletUsagePercent)) ? Math.min(100, Math.max(0, Number(maxWalletUsagePercent))) : cachedWalletSettings.maxWalletUsagePercent,
      maxWalletUsageFlat: !isNaN(Number(maxWalletUsageFlat)) ? Math.max(0, Number(maxWalletUsageFlat)) : cachedWalletSettings.maxWalletUsageFlat,
      freeDeliveryEnabled: freeDeliveryEnabled !== undefined ? Boolean(freeDeliveryEnabled) : cachedWalletSettings.freeDeliveryEnabled,
      freeDeliveryMinAmount: !isNaN(Number(freeDeliveryMinAmount)) ? Math.max(0, Number(freeDeliveryMinAmount)) : cachedWalletSettings.freeDeliveryMinAmount,
    };

    try {
      await prisma.appSetting.upsert({
        where: { id: "wallet_config" },
        update: updatedData,
        create: { id: "wallet_config", ...updatedData },
      });
    } catch (dbErr) {
      console.warn("DB save note for appSetting:", dbErr.message);
    }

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
async function getRealtimeWalletBalance(userId) {
  if (!userId) return 0;
  try {
    const ledgerSum = await prisma.walletTransaction.aggregate({
      where: { userId, status: "COMPLETED" },
      _sum: { amount: true },
    });
    const realtimeBalance = Math.max(0, Number(ledgerSum?._sum?.amount ?? 0));
    // Auto-sync column in DB if out of sync
    await prisma.user.update({
      where: { id: userId },
      data: { walletBalance: realtimeBalance },
    }).catch(() => {});
    return realtimeBalance;
  } catch (err) {
    console.warn("Realtime wallet calculation note:", err.message);
    return 0;
  }
}

// 3. Admin: Search Users with Wallet Balances
app.get("/api/v1/admin/wallet-users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const { search = "" } = req.query;
    const cleanSearch = String(search).trim();

    let whereClause = { role: "CUSTOMER" };
    if (cleanSearch) {
      whereClause = {
        role: "CUSTOMER",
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
    const cleanAmount = Math.abs(Number(amount));

    if (!userId || isNaN(cleanAmount) || cleanAmount <= 0) {
      return res.status(400).json({ error: "Valid userId and positive amount required" });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const currentBal = Number(user.walletBalance) || 0;
    const delta = action === "DEBIT" ? -cleanAmount : cleanAmount;
    const newBal = Math.max(0, currentBal + delta);

    // Update user balance and insert audit transaction in DB
    const [updatedUser, newTx] = await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { walletBalance: newBal },
      }),
      prisma.walletTransaction.create({
        data: {
          userId,
          amount: delta,
          type: "ADMIN_ADJUST",
          description: reason.trim() || `Admin ${action === "DEBIT" ? "deducted" : "credited"} ₹${cleanAmount}`,
        },
      }),
    ]);

    res.json({
      success: true,
      newBalance: Number(updatedUser.walletBalance),
      transaction: { ...newTx, amount: Number(newTx.amount) },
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
        referralRewardType: settings.referralRewardType,
        referrerReward: settings.referrerReward,
        maxReferralRewardCap: settings.maxReferralRewardCap,
        refereeRewardType: settings.refereeRewardType,
        refereeReward: settings.refereeReward,
        walletRedeemEnabled: settings.walletRedeemEnabled,
        maxWalletUsagePercent: settings.maxWalletUsagePercent,
        maxWalletUsageFlat: settings.maxWalletUsageFlat,
        freeDeliveryEnabled: settings.freeDeliveryEnabled !== false,
        freeDeliveryMinAmount: Number(settings.freeDeliveryMinAmount || 2000),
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
      select: { id: true, name: true, phone: true },
    }).catch(() => null);

    if (!referrer) {
      return res.status(404).json({ valid: false, error: "Invalid referral code" });
    }

    const settings = await getActiveWalletSettings();

    res.json({
      valid: true,
      code: clean,
      referrerName: referrer.name || "BuildCity Member",
      rewardAmount: settings.refereeReward,
    });
  } catch (err) {
    sendServerError(res, err);
  }
});

// Helper: Handle Rewards on Order DELIVERED status
async function handleOrderDeliveredRewards(order) {
  try {
    if (!order || !order.customerId) return;
    const settings = await getActiveWalletSettings();

    // Fetch full order with items if not present to ensure accurate calculation
    let fullOrder = order;
    if (!order.items || order.deliveryFee === undefined) {
      fullOrder = await prisma.order.findUnique({
        where: { id: order.id },
        include: { items: true },
      }).catch(() => order);
    }

    const deliveryFee = Number(fullOrder.deliveryFee || 0);
    // Net materials amount: delivery charge is subtracted, wallet discount (BuildCity Due) is already subtracted from totalAmount
    const eligibleMaterialsAmount = Math.max(0, Math.round((Number(fullOrder.totalAmount || 0) - deliveryFee) * 100) / 100);

    // Calculate raw items subtotal to verify minimum qualifying cart threshold
    const rawItemsSubtotal = Array.isArray(fullOrder.items) && fullOrder.items.length > 0
      ? fullOrder.items.reduce((sum, it) => sum + (Number(it.totalPrice) || (Number(it.quantity || 1) * Number(it.price || it.unitPrice || 0))), 0)
      : (Number(fullOrder.totalAmount || 0) + Number(fullOrder.walletDiscount || 0) + Number(fullOrder.discountAmount || 0) - deliveryFee);

    const minQualifying = Number(settings.minOrderForCashback || 0);
    const qualifiesForCashback = rawItemsSubtotal >= minQualifying || eligibleMaterialsAmount >= minQualifying;

    // 1. Order Spend Cashback (Calculated strictly on net materials final price)
    if (settings.cashbackEnabled && qualifiesForCashback && eligibleMaterialsAmount > 0) {
      const existingCashback = await prisma.walletTransaction.findFirst({
        where: { orderId: fullOrder.id, type: "ORDER_CASHBACK" },
      }).catch(() => null);

      if (!existingCashback) {
        let earnedCashback = 0;
        if (settings.cashbackType === "PERCENTAGE" || !settings.cashbackType) {
          const raw = (eligibleMaterialsAmount * Number(settings.cashbackValue || 0)) / 100;
          const cap = Number(settings.maxCashbackCap || 0);
          earnedCashback = cap > 0 ? Math.min(cap, raw) : raw;
        } else {
          earnedCashback = Number(settings.cashbackValue || 0);
        }
        earnedCashback = Math.round(earnedCashback);

        if (earnedCashback > 0) {
          await prisma.$transaction([
            prisma.user.update({
              where: { id: fullOrder.customerId },
              data: { walletBalance: { increment: earnedCashback } },
            }),
            prisma.walletTransaction.create({
              data: {
                userId: fullOrder.customerId,
                amount: earnedCashback,
                type: "ORDER_CASHBACK",
                orderId: fullOrder.id,
                description: `Order #${fullOrder.orderNumber || fullOrder.id.slice(0, 8)} par ${settings.cashbackValue}% Cashback (Net Materials: ₹${eligibleMaterialsAmount.toLocaleString("en-IN")})`,
              },
            }),
            prisma.order.update({
              where: { id: fullOrder.id },
              data: { cashbackEarned: earnedCashback },
            }),
          ]);

          console.log(`✅ Credited ₹${earnedCashback} (${settings.cashbackValue}%) cashback on net materials ₹${eligibleMaterialsAmount} (Order Total: ₹${fullOrder.totalAmount}, Delivery: ₹${deliveryFee}) to user ${fullOrder.customerId}`);
        }
      }
    }

    // 2. Referral Rewards (Lifetime commission on EVERY qualifying delivered order!)
    if (settings.referralEnabled && qualifiesForCashback && eligibleMaterialsAmount > 0) {
      const existingRefBonus = await prisma.walletTransaction.findFirst({
        where: { orderId: fullOrder.id, type: "REFERRAL_BONUS" },
      }).catch(() => null);

      if (!existingRefBonus) {
        const customer = await prisma.user.findUnique({
          where: { id: fullOrder.customerId },
          select: { id: true, name: true, phone: true, referredBy: true },
        }).catch(() => null);

        if (customer && customer.referredBy) {
          let referrerReward = 0;
          if (settings.referralRewardType === "PERCENTAGE" || !settings.referralRewardType) {
            const raw = (eligibleMaterialsAmount * Number(settings.referrerReward || 2)) / 100;
            const cap = Number(settings.maxReferralRewardCap || 0);
            referrerReward = cap > 0 ? Math.min(cap, raw) : raw;
          } else {
            referrerReward = Number(settings.referrerReward || 100);
          }
          referrerReward = Math.round(referrerReward * 100) / 100;

          if (referrerReward > 0) {
            const desc = `Referral commission (${settings.referrerReward}% of net materials ₹${eligibleMaterialsAmount.toLocaleString("en-IN")}) for order by ${customer.name || customer.phone}`;

            await prisma.$transaction([
              prisma.user.update({
                where: { id: customer.referredBy },
                data: { walletBalance: { increment: referrerReward } },
              }),
              prisma.walletTransaction.create({
                data: {
                  userId: customer.referredBy,
                  amount: referrerReward,
                  type: "REFERRAL_BONUS",
                  orderId: fullOrder.id,
                  description: desc,
                },
              }),
            ]);

            console.log(`✅ Credited ₹${referrerReward} (${settings.referrerReward}%) lifetime referral commission on net materials ₹${eligibleMaterialsAmount} to ${customer.referredBy} for order ${fullOrder.id}`);
          }
        }
      }
    }
  } catch (err) {
    console.warn("handleOrderDeliveredRewards error note:", err.message);
  }
}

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

    const isSpecial = phone10 === "9999999999" || phone10 === "7777777777";
    const existingUser = isSpecial
      ? null
      : await prisma.user.findUnique({ where: { phone: phone10 }, select: { role: true } });

    const plan = planOtpRequest({
      phone10,
      type,
      existingRole: existingUser ? existingUser.role : null,
      isSpecial,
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

    // Replace older OTPs for this phone and save the new one (hashed) before responding so verify never races
    try {
      await prisma.$transaction([
        prisma.oTPVerification.deleteMany({ where: { phone: phone10 } }),
        prisma.oTPVerification.create({
          data: { phone: phone10, otp: hashOtp(phone10, generatedOtp), expiresAt: new Date(Date.now() + OTP_TTL_MS), attempts: 0 },
        }),
      ]);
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

  try {
    const now = new Date();
    const row = await prisma.oTPVerification.findFirst({
      where: { phone: phone10, expiresAt: { gte: now } },
      orderBy: { createdAt: "desc" },
      select: { id: true, otp: true, attempts: true },
    });
    if (!row || row.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(401).json({ error: OTP_GENERIC_ERROR });
    }

    // Reserve an attempt atomically before comparing, so parallel guesses can't exceed the cap
    const slot = await prisma.oTPVerification.updateMany({
      where: { id: row.id, attempts: { lt: OTP_MAX_ATTEMPTS }, expiresAt: { gte: now } },
      data: { attempts: { increment: 1 } },
    });
    if (slot.count !== 1) return res.status(401).json({ error: OTP_GENERIC_ERROR });

    if (!otpMatches(row, phone10, code, Date.now())) {
      await prisma.oTPVerification
        .deleteMany({ where: { id: row.id, attempts: { gte: OTP_MAX_ATTEMPTS } } })
        .catch((e) => console.error("[otp] could not delete exhausted OTP row:", e.message));
      return res.status(401).json({ error: OTP_GENERIC_ERROR });
    }

    // One-time use: only the request that deletes the row wins; a concurrent verify gets 401
    const consumed = await prisma.oTPVerification.deleteMany({ where: { id: row.id } });
    if (consumed.count !== 1) return res.status(401).json({ error: OTP_GENERIC_ERROR });
    await prisma.oTPVerification
      .deleteMany({ where: { phone: phone10 } })
      .catch((e) => console.error("[otp] could not clear other OTP rows:", e.message));

    // Fast Indexed User Lookup
    let user = await prisma.user.findUnique({
      where: { phone: phone10 },
    }).catch(() => null);

    // A disabled account gets the same answer as a wrong code
    if (user && !isActiveStatus(user.status)) {
      return res.status(401).json({ error: OTP_GENERIC_ERROR });
    }

    // Block Staff accounts if found
    if (user && ["ADMIN", "DR", "VENDOR"].includes(user.role)) {
      return res.status(403).json({
        error: "Vendor, DR, and Admin accounts cannot log in using Mobile OTP. Please click 'Partner Login (Password)' at the bottom.",
        isStaffBlocked: true,
      });
    }

    if (user) {
      // If customer provided a new/updated name during registration, save it
      const updates = {};
      if (name && name.trim().length >= 2 && user.name !== name.trim()) {
        updates.name = name.trim();
      }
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
      const customerName = name && name.trim().length >= 2 ? name.trim() : `Customer ${phone10.slice(-4)}`;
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
          console.log(`🤝 Linked new customer (${phone10}) to referrer ${referrerId}`);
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
      user,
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
        const safeDr = dr ? (({ password, ...rest }) => rest)(dr) : null;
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
        const safeVendor = vendor ? (({ password, ...rest }) => rest)(vendor) : null;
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
    const user = await prisma.user.findUnique({ where: { id: req.auth.userId } }).catch(() => null);
    if (!user) return res.status(404).json({ error: "User not found", invalidSession: true, cartItems: [] });
    const cartItems = Array.isArray(user.cartItems) ? user.cartItems : [];
    res.json({ success: true, cartItems });
  } catch (err) {
    console.warn("Fetch cart error (handled):", err.message);
    res.json({ success: true, cartItems: [] });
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
    const { name, email, preferredRegionId, preferredRegionName } = req.body;

    // Always act on the authenticated account (never on a phone number from the request body)
    let user = await prisma.user.findUnique({ where: { id: req.auth.userId } }).catch(() => null);
    if (!user && req.auth.phone) {
      user = await prisma.user.findUnique({ where: { phone: req.auth.phone } }).catch(() => null);
    }
    if (!user) {
      return res.status(404).json({ error: "User not found", invalidSession: true });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: name !== undefined ? name : user.name,
          email: email !== undefined ? email : user.email,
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

// Supports ?limit=&cursor= (paginated envelope); without them returns the capped legacy array
app.get("/api/v1/users", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const page = getPageParams(req);
    const args = {
      include: {
        addresses: true,
        orders: {
          take: 3,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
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

// Admin Delete Customer Endpoint — Admin customer account aur uske related data ko delete kar sake
app.delete("/api/v1/users/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ id: rawId }, { phone: rawId }],
      },
    });
    if (!user) return res.status(404).json({ error: "Customer not found" });
    if (user.role === "ADMIN") return res.status(403).json({ error: "Cannot delete Admin account" });

    await prisma.$transaction(async (tx) => {
      // 1. Delete associated orders, returns and items if customer had placed orders
      const custOrders = await tx.order.findMany({ where: { customerId: user.id }, select: { id: true } });
      if (custOrders.length > 0) {
        const orderIds = custOrders.map((o) => o.id);
        await tx.orderReturn.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
        await tx.order.deleteMany({ where: { id: { in: orderIds } } });
      }

      // 2. Delete user's addresses, notifications, wallet transactions, audit logs, OTP rows
      await tx.address.deleteMany({ where: { userId: user.id } });
      await tx.notification.deleteMany({ where: { userId: user.id } });
      await tx.walletTransaction.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.deleteMany({ where: { userId: user.id } });
      await tx.oTPVerification.deleteMany({ where: { phone: user.phone } }).catch(() => {});

      // 3. Delete user row
      await tx.user.delete({ where: { id: user.id } });
    });

    res.json({ success: true, message: "Customer account deleted successfully", id: user.id, phone: user.phone });
  } catch (err) {
    sendServerError(res, err);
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

// Mirrors name/phone/password onto the row's login and revokes its sessions when the status changes.
// The shared admin login (9999999999 / ADMIN) is never touched from a staff row, nor is a user whose role
// is not the row's (legacy inconsistent data: that user is not this row's login).
async function updateLinkedStaffUser(tx, userId, userData, statusChanged, expectedRole) {
  if (!userId) return;
  const linked = await tx.user.findUnique({ where: { id: userId }, select: { phone: true, role: true } });
  if (!linked || linked.phone === ADMIN_PHONE || linked.role === "ADMIN" || linked.role !== expectedRole) return;
  const data = { ...userData };
  if (statusChanged) data.tokenVersion = { increment: 1 };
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
    const reqRegName = regionName || districtName || "Mirzapur";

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

    const plan = await planStaffAccount(prisma, { model: "vendor", phone10, confirmConvert: req.body.confirmConvert, label: "vendor" });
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
  return prisma.$transaction(async (tx) => {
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
app.post("/api/v1/auth/vendor/register", async (req, res) => {
  try {
    const { shopName, ownerName, phone, password, regionId, regionName, districtName, address, otp } = req.body || {};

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
    const now = new Date();
    const otpRow = await prisma.oTPVerification.findFirst({
      where: { phone: phone10, expiresAt: { gte: now } },
      orderBy: { createdAt: "desc" },
    });
    if (!otpRow || otpRow.attempts >= OTP_MAX_ATTEMPTS || !otpMatches(otpRow, phone10, code, Date.now())) {
      if (otpRow) {
        await prisma.oTPVerification.update({
          where: { id: otpRow.id },
          data: { attempts: { increment: 1 } },
        }).catch(() => {});
      }
      return res.status(401).json({ error: "Invalid or expired OTP. Please verify your mobile number." });
    }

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
          commissionRate: 10,
          addedByDr: address ? `Self-Register: ${String(address).trim()}` : "Self-Register",
          status: "PENDING", // Super Admin approval required
        },
        include: { region: true, user: true },
      });
      // Delete OTP only after vendor registration is successfully saved in database
      await tx.oTPVerification.deleteMany({ where: { phone: phone10 } });
      await writeAudit(tx, req, "STAFF_SELF_REGISTER", { targetType: "VENDOR", targetId: vendor.id, targetUserId: userId });
      return vendor;
    });

    console.log(`✅ New Partner Registration Request: ${newVendor.shopName} (${newVendor.phone}, Region: ${validRegion.name})`);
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
app.post("/api/v1/auth/vendor/forgot-password", async (req, res) => {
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
    const now = new Date();
    const otpRow = await prisma.oTPVerification.findFirst({
      where: { phone: phone10, expiresAt: { gte: now } },
      orderBy: { createdAt: "desc" },
    });
    if (!otpRow || otpRow.attempts >= OTP_MAX_ATTEMPTS || !otpMatches(otpRow, phone10, code, Date.now())) {
      if (otpRow) {
        await prisma.oTPVerification.update({
          where: { id: otpRow.id },
          data: { attempts: { increment: 1 } },
        }).catch(() => {});
      }
      return res.status(401).json({ error: "Invalid or expired OTP. Please try again." });
    }

    // Find the user / staff record
    let user = await prisma.user.findUnique({ where: { phone: phone10 } });
    if (!user) {
      const v = await prisma.vendor.findFirst({ where: { phone: phone10 } });
      if (v) user = await prisma.user.findUnique({ where: { id: v.userId } });
    }
    if (!user) return res.status(404).json({ error: "No account found with this mobile number." });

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
      await tx.oTPVerification.deleteMany({ where: { phone: phone10 } });
      await writeAudit(tx, req, "STAFF_PASSWORD_RESET_SELF", { targetType: "USER", targetId: user.id, targetUserId: user.id });
    });

    console.log(`🔐 Password successfully reset via OTP for mobile: ${phone10}`);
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
        suggestedPrice: Number(suggestedPrice) || 100,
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
        updateData.suggestedPrice = targetPrice;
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
            const { sizeRates: _masterSizes, ...sharedCp } = plainObject(customPacks);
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
    await prisma.vendorProduct.deleteMany({ where: { masterProductId: rawId } }).catch(() => null);
    await prisma.productMaster.delete({ where: { id: rawId } }).catch(() => null);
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
    const listings = await prisma.vendorProduct.findMany({
      where: drRegionIds ? listingsInRegionsWhere(drRegionIds) : undefined,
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

    if (!targetRegName) targetRegName = "Mirzapur";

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
    const listingPrice = Number(price) || Number(masterProd.suggestedPrice) || 100;
    // Loose material: stock is not counted (docs/rules.md 7.6), so the listing never runs out
    const listingStock = isLoose(masterSizes) ? MAX_LOOSE_QTY : stockQty !== undefined && stockQty !== "" ? Number(stockQty) : 100;
    if (!(listingPrice > 0) || !Number.isInteger(listingStock) || listingStock < 0) {
      return res.status(400).json({ error: "Invalid price or stock quantity" });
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
        mrp: req.body.mrp ? Number(req.body.mrp) : (masterProd.mrp ? Number(masterProd.mrp) : Math.round(listingPrice * 1.2)),
        stockQty: listingStock,
        imageUrl: masterProd.imageUrl,
        description: masterProd.description || null,
        customPacks: tmtListing || (() => {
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
    res.status(201).json(newListing);
  } catch (err) {
    console.error("Vendor product listing error:", err);
    sendServerError(res, err);
  }
});

// Vendor Update Product Listing (Price & Stock Live Update)
app.patch("/api/v1/vendor/listings/:id", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const rawId = req.params.id;
    const { price, stockQty, approvalStatus, isActive } = req.body;

    let listing = await prisma.vendorProduct.findUnique({ where: { id: rawId }, include: { masterProduct: { select: { customPacks: true } } } }).catch(() => null);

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

      const updatedListing = await prisma.vendorProduct.update({
        where: { id: listing.id },
        data: updateData,
        include: { vendor: { include: { region: true } }, masterProduct: true },
      });

      invalidateCache();
      console.log(`✓ Live price update: Vendor listing ${listing.id} price set to ₹${updatedListing.price} in Supabase DB`);
      return res.json(updatedListing);
    }

    res.status(404).json({ error: "Vendor product listing not found" });
  } catch (err) {
    sendServerError(res, err, "Patch listing");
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
      return res.json({ ...existing, categoryName: cat.name });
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
    const updated = await prisma.subCategory.update({
      where: { id: sc.id },
      data: {
        ...(name && name.trim() ? { name: name.trim() } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
      include: { category: { select: { id: true, name: true } } },
    });
    if (name && name.trim()) {
      await Promise.all([
        prisma.productMaster.updateMany({
          where: { subCategoryId: sc.id },
          data: { subCategoryName: updated.name },
        }),
        prisma.vendorProduct.updateMany({
          where: { subCategoryId: sc.id },
          data: { subCategoryName: updated.name },
        }),
      ]).catch(() => null);
    }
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
    await Promise.all([
      prisma.productMaster.updateMany({
        where: { subCategoryId: sc.id },
        data: { subCategoryId: null, subCategoryName: null },
      }),
      prisma.vendorProduct.updateMany({
        where: { subCategoryId: sc.id },
        data: { subCategoryId: null, subCategoryName: null },
      }),
    ]).catch(() => null);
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
      return res.json(existing);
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

    const updated = await prisma.category.update({
      where: { id: cat.id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(productCount !== undefined ? { productCount: Number(productCount) } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
    });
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
      return res.json({ success: true, message: "Category removed" });
    }

    // Unlink or delete referencing master products first to avoid FK errors
    await prisma.productMaster.deleteMany({
      where: { categoryId: cat.id },
    }).catch(() => null);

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
      return res.json(existing);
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

    const updated = await prisma.region.update({
      where: { id: reg.id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(state ? { state } : {}),
        ...(baseDeliveryCharge !== undefined ? { baseDeliveryCharge: Number(baseDeliveryCharge) } : {}),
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
      return res.json({ success: true, message: "Region removed" });
    }

    // Unlink DRs & Vendors referencing this region
    await prisma.dR.updateMany({
      where: { regionId: reg.id },
      data: { regionId: null },
    }).catch(() => null);

    await prisma.vendor.updateMany({
      where: { regionId: reg.id },
      data: { regionId: null },
    }).catch(() => null);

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
    sendOrderList(res, list, withVendorNames(list.orders));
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
      };
    });

    sendOrderList(res, list, formatted);
  } catch (err) {
    sendServerError(res, err, "Vendor orders");
  }
});

const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "COMPLETED", "CANCELLED"];

// Money and stock move at DELIVERED (cashback) and CANCELLED (stock goes back to the shop), so those are one-way:
// DELIVERED may only become COMPLETED, and CANCELLED is final (COMPLETED is locked separately).
// Before delivery the steps may move forward, skip or go back, so a wrong dropdown pick can be corrected.
function orderStatusChangeError(fromStatus, toStatus) {
  const from = String(fromStatus || "").toUpperCase();
  if (from === toStatus) return null;
  if (from === "CANCELLED") {
    return "This order is cancelled and its stock is back with the shop, so it cannot be reopened. Please place a new order.";
  }
  if (from === "DELIVERED" && toStatus !== "COMPLETED") {
    return toStatus === "CANCELLED"
      ? "A delivered order cannot be cancelled. For material sent back, please use the DR Return Desk."
      : "A delivered order cannot be moved back. After DELIVERED, only COMPLETED is allowed.";
  }
  return null;
}

// Update Order Status (Vendor, DR & Admin with Auto Stock Restore on Cancel + COMPLETED Lock)
app.patch("/api/v1/orders/:id/status", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const { status } = req.body; // PENDING | PROCESSING | OUT_FOR_DELIVERY | DELIVERED | COMPLETED | CANCELLED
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

    // Strict Immutability Rule: Once an order is marked COMPLETED, its status cannot be changed anymore
    if (String(previousOrder.status || "").toUpperCase() === "COMPLETED") {
      return res.status(400).json({
        error: "This order is already marked COMPLETED and locked. Its status cannot be changed anymore.",
        isLocked: true,
      });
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

    const statusChangeError = orderStatusChangeError(previousOrder.status, status);
    if (statusChangeError) {
      return res.status(400).json({ error: statusChangeError, code: "INVALID_STATUS_CHANGE" });
    }

    const ops = [
      prisma.order.update({
        where: { id: previousOrder.id },
        data: { status },
        include: { items: true, customer: { select: SAFE_USER_SELECT } },
      }),
    ];

    // Restore reserved quantity back to the exact listing when order is cancelled
    if (status === "CANCELLED" && previousOrder.status !== "CANCELLED") {
      for (const item of previousOrder.items) {
        // Loose material was never taken out of stock (docs/rules.md 7.6)
        if (isLoose(item.sellUnit)) continue;
        const qty = Number(item.quantity || 1);
        if (item.vendorProductId) {
          ops.push(prisma.vendorProduct.updateMany({
            where: { id: item.vendorProductId },
            data: { stockQty: { increment: qty } },
          }));
        } else {
          // Legacy orders created before vendorProductId was recorded
          const vp = await prisma.vendorProduct.findFirst({
            where: { vendorId: item.vendorId, name: { equals: item.productName, mode: "insensitive" } },
            select: { id: true },
          }).catch(() => null);
          if (vp) {
            ops.push(prisma.vendorProduct.updateMany({
              where: { id: vp.id },
              data: { stockQty: { increment: qty } },
            }));
          }
        }
      }
    }

    // Status change and stock restore succeed or fail together
    const [updatedOrder] = await prisma.$transaction(ops);

    // Automatically trigger Cashback & Referral Rewards on successful delivery or completion!
    if ((status === "DELIVERED" || status === "COMPLETED") && previousOrder.status !== "DELIVERED" && previousOrder.status !== "COMPLETED") {
      handleOrderDeliveredRewards(updatedOrder || previousOrder).catch((e) =>
        console.warn("Delivered rewards notice:", e.message)
      );
    }

    // ⚡ Real-Time Customer Notification: Alert customer on EVERY order status change by vendor/admin/DR
    if (status !== previousOrder.status && (updatedOrder?.customerId || previousOrder.customerId)) {
      const targetCustId = updatedOrder?.customerId || previousOrder.customerId;
      const cleanOrderNum = String(updatedOrder?.orderNumber || previousOrder.orderNumber || previousOrder.id).replace(/^#/g, "").slice(-4).toUpperCase();

      const statusMap = {
        CONFIRMED: { title: "Order Confirmed!", desc: `Your order #ORD-*${cleanOrderNum} has been confirmed by vendor.` },
        PROCESSING: { title: "Order Processing", desc: `Your order #ORD-*${cleanOrderNum} is being prepared for dispatch.` },
        SHIPPED: { title: "Order Dispatched 🚚", desc: `Your order #ORD-*${cleanOrderNum} has been dispatched from warehouse.` },
        OUT_FOR_DELIVERY: { title: "Out for Delivery! 🚚", desc: `Your order #ORD-*${cleanOrderNum} is out for delivery to your site.` },
        DELIVERED: { title: "Order Delivered! ✅", desc: `Your order #ORD-*${cleanOrderNum} has been successfully delivered.` },
        COMPLETED: { title: "Order Completed 🎉", desc: `Your order #ORD-*${cleanOrderNum} is successfully completed.` },
        CANCELLED: { title: "Order Cancelled ⚠️", desc: `Your order #ORD-*${cleanOrderNum} has been cancelled.` },
      };

      const info = statusMap[status] || {
        title: `Order Status: ${status}`,
        desc: `Status of your order #ORD-*${cleanOrderNum} changed to ${status}.`,
      };

      // 1. Create in-app notification in DB so customer sees it inside the bell icon
      prisma.notification.create({
        data: {
          userId: targetCustId,
          title: `📦 ${info.title}`,
          message: info.desc,
          isRead: false,
        },
      }).catch((ne) => console.warn("Customer DB notification save notice:", ne.message));

      // 2. High-priority push notification delivered to customer's mobile device (even when app is killed)
      try {
        const { sendCustomerOrderStatusPushNotification } = require("./pushService");
        sendCustomerOrderStatusPushNotification({
          userId: targetCustId,
          phone: updatedOrder?.customer?.phone || previousOrder.customer?.phone || previousOrder.address?.phone,
          orderId: previousOrder.id,
          orderNumber: cleanOrderNum,
          status,
          title: `📦 ${info.title}`,
          body: info.desc,
        }).catch((pe) => console.warn("Customer push send notice:", pe.message));
      } catch (pushErr) {
        console.warn("Customer push dispatch notice:", pushErr.message);
      }
    }

    // Invalidate sync cache so live dashboard stats reflect the new status immediately
    invalidateCache();

    res.json(updatedOrder);
  } catch (err) {
    sendServerError(res, err, "Order status update");
  }
});

// ---------------------------------------------------------------------------
// 7b. DR / ADMIN ORDER RETURNS & REFUND DESK ENDPOINTS (Staff Only)
// ---------------------------------------------------------------------------

// Search order by Order ID, last 4 characters, or Customer Phone Number for filing a return
app.get("/api/v1/returns/search", requireAuth, requireRole("DR", "ADMIN"), async (req, res) => {
  try {
    const rawQ = String(req.query.q || "").trim();
    const cleanShort = rawQ
      .replace(/^#/g, "")
      .replace(/^(ord)[-_]?/i, "")
      .replace(/\*/g, "")
      .replace(/-/g, "")
      .trim();

    const cleanDigits = rawQ.replace(/\D/g, "");

    if ((!cleanShort || cleanShort.length < 2) && cleanDigits.length < 3) {
      return res.status(400).json({ error: "Please enter an Order ID, last 4 characters, or Customer Phone Number." });
    }

    let scopeWhere = {};
    if (req.auth.role === "DR") {
      const drRegionIds = await resolveCallerDrRegionIds(req.auth);
      // No district assigned -> nothing to search (never an unscoped search)
      if (drRegionIds.length === 0) return res.json([]);
      scopeWhere = ordersInRegionsWhere(drRegionIds);
    }

    const searchOr = [];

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
    const { createdReturn, summary } = await prisma.$transaction(async (tx) => {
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

        const orderItem = order.items.find(
          (oi) => oi.id === reqItem.itemId || (reqItem.vendorProductId && oi.vendorProductId === reqItem.vendorProductId) || oi.productName === reqItem.productName
        );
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
        const lineTotal = returnQty * unitPrice;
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
        });

        // Restore stock to VendorProduct
        if (orderItem.vendorProductId) {
          stockRestores.push({ where: { id: orderItem.vendorProductId }, qty: returnQty });
        } else if (orderItem.vendorId && orderItem.productName) {
          stockRestores.push({
            where: { vendorId: orderItem.vendorId, name: { equals: orderItem.productName, mode: "insensitive" } },
            qty: returnQty,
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
          where: { orderId: order.id, type: "ADMIN_ADJUST", description: { startsWith: "Return Wallet Refund" } },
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
            description: `Return Wallet Refund for Order #${order.orderNumber || order.id.slice(0, 8)} (+₹${walletToCredit} Wallet Used Added Back; ₹${cashbackDeductedFromCash} Cashback Already in Wallet = ₹${totalWalletSettled} Total Wallet)`,
          },
        });
      }

      return {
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

    const targetUser = await prisma.user.findUnique({ where: { id: owningUserId } }).catch(() => null);
    if (!targetUser) {
      return res.status(404).json({ error: "Authenticated user not found" });
    }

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

    const regName = city || "Mirzapur";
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

    const existingCount = await prisma.address.count({ where: { userId: targetUser.id } }).catch(() => 0);
    const shouldBeDefault = isDefault !== undefined ? Boolean(isDefault) : existingCount === 0;

    if (shouldBeDefault) {
      await prisma.address.updateMany({
        where: { userId: targetUser.id },
        data: { isDefault: false },
      }).catch(() => null);
    }

    const streetClean = (street || "Main Delivery Address").trim();
    const existingAddr = await prisma.address.findFirst({
      where: {
        userId: targetUser.id,
        street: { equals: streetClean, mode: "insensitive" },
        city: { equals: regName.trim(), mode: "insensitive" },
      },
      include: { region: true },
    }).catch(() => null);

    if (existingAddr) {
      const updated = await prisma.address.update({
        where: { id: existingAddr.id },
        data: {
          fullName: fullName || existingAddr.fullName,
          phone: phone || existingAddr.phone,
          pincode: pincode || existingAddr.pincode,
          isDefault: shouldBeDefault,
        },
        include: { region: true },
      });
      return res.status(200).json(updated);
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
        pincode: pincode || "221001",
        isDefault: shouldBeDefault,
      },
      include: { region: true },
    });

    console.log("✓ Address successfully saved into Supabase public.addresses table:", newAddress.id, newAddress.street);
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
    if (!addr) {
      return res.status(404).json({ error: "Address record not found" });
    }

    if (addr.userId !== req.auth.userId && req.auth.role !== "ADMIN") {
      return res.status(403).json({ error: "You do not have permission for this action" });
    }

    if (isDefault) {
      await prisma.address.updateMany({
        where: { userId: addr.userId },
        data: { isDefault: false },
      }).catch(() => null);
    }

    const updated = await prisma.address.update({
      where: { id: addr.id },
      data: {
        ...(fullName ? { fullName: fullName.trim() } : {}),
        ...(phone ? { phone: phone.trim() } : {}),
        ...(street ? { street: street.trim() } : {}),
        ...(city ? { city: city.trim() } : {}),
        ...(state ? { state: state.trim() } : {}),
        ...(pincode ? { pincode: pincode.trim() } : {}),
        ...(isDefault !== undefined ? { isDefault: Boolean(isDefault) } : {}),
      },
      include: { region: true },
    });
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
    if (!addr) {
      return res.status(404).json({ error: "Address record not found" });
    }

    if (addr.userId !== req.auth.userId && req.auth.role !== "ADMIN") {
      return res.status(403).json({ error: "You do not have permission for this action" });
    }

    await prisma.address.delete({ where: { id: addr.id } });
    console.log(`✓ Address deleted from Supabase DB: ${addr.id}`);
    return res.json({ success: true, count: 1 });
  } catch (err) {
    console.error("DELETE /api/v1/addresses/:id error:", err.message);
    sendServerError(res, err);
  }
});

app.post("/api/v1/orders/checkout", requireAuth, async (req, res) => {
  try {
    // Prices, coupon discount and delivery fee are always computed here; amounts sent by the client are ignored
    const { items, idempotencyKey, couponCode } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "No items in order." });
    }
    if (items.length > 100) {
      return res.status(400).json({ error: "Too many items in one order." });
    }

    // 1. The order always belongs to the authenticated account (never a customerId from the body)
    let targetUser = await prisma.user.findUnique({ where: { id: req.auth.userId } }).catch(() => null);
    if (!targetUser && req.auth.phone) {
      targetUser = await prisma.user.findUnique({ where: { phone: req.auth.phone } }).catch(() => null);
    }
    if (!targetUser) {
      return res.status(401).json({ error: "Session expired. Please log in again.", invalidSession: true });
    }
    const targetCustomerId = targetUser.id;

    if (idempotencyKey) {
      // A split checkout stores the key on its first order and "<key>__vN" on the rest
      const key = String(idempotencyKey);
      const existingOrders = await prisma.order.findMany({
        where: { OR: [{ idempotencyKey: key }, { idempotencyKey: { startsWith: `${key}__v` } }] },
        include: CUSTOMER_ORDER_INCLUDE,
        orderBy: { createdAt: "asc" },
      });
      if (existingOrders.length > 0) {
        if (existingOrders.some((o) => o.customerId !== targetCustomerId)) {
          return res.status(409).json({ error: "Duplicate order request. Please refresh and try again." });
        }
        return res.json({ success: true, order: existingOrders[0], orders: existingOrders, isDuplicate: true });
      }
    }

    // Region list is near-static; cache briefly (catalog mutations clear it)
    let cachedRegions = getCached("checkout_regions");
    if (!cachedRegions) {
      cachedRegions = await prisma.region.findMany().catch(() => []);
      setCached("checkout_regions", cachedRegions, 5 * 60 * 1000);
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
          select: { id: true, shopName: true, phone: true, ownerName: true, regionId: true, status: true },
        },
        masterProduct: { select: { customPacks: true } },
      },
    }).catch(() => []);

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
        totalPrice: itemTotal,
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
      const left = vi.tmt ? formatQty(vi.tmt.sellBy, stockQty) : `${stockQty} (${vi.unit || "units"})`;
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
    const materialsSubtotal = validatedItems.reduce((sum, vi) => sum + vi.totalPrice, 0);

    // 4. Address Save / Link Logic
    let addressId = null;
    if (req.body.address || req.body.districtName || req.body.regionId) {
      const addrObj = req.body.address || {};
      const streetStr = String(typeof addrObj === "string" ? addrObj : (addrObj.street || addrObj.line || addrObj.address || "Main Site Delivery Address"));
      const fullNameStr = typeof addrObj === "object" ? (addrObj.fullName || addrObj.name || "Customer") : "Customer";
      const phoneStr = typeof addrObj === "object" ? (addrObj.phone || targetUser.phone || "") : (targetUser.phone || "");
      const cityStr = targetRegionName;

      if (reg && reg.id) {
        let existingAddress = await prisma.address.findFirst({
          where: {
            userId: targetCustomerId,
            street: { equals: streetStr.trim(), mode: "insensitive" },
            city: { equals: cityStr.trim(), mode: "insensitive" },
          },
        }).catch(() => null);

        if (existingAddress) {
          addressId = existingAddress.id;
        } else {
          const createdAddress = await prisma.address.create({
            data: {
              userId: targetCustomerId,
              regionId: reg.id,
              fullName: String(fullNameStr),
              phone: String(phoneStr),
              street: streetStr,
              city: cityStr,
              state: typeof addrObj === "object" ? (addrObj.state || "Uttar Pradesh") : "Uttar Pradesh",
              pincode: typeof addrObj === "object" ? String(addrObj.pincode || "221001") : "221001",
              isDefault: false,
            },
          }).catch((err) => {
            console.warn("Address creation note:", err.message);
            return null;
          });

          if (createdAddress) addressId = createdAddress.id;
        }
      }
    }

    // Delivery fee: the district's base charge, same rule as the checkout screen (req.body.deliveryFee is ignored)
    let calculatedDeliveryFee = districtFee(reg);

    // 4b. Coupon: the discount comes only from the coupon record, never from the request.
    // An invalid coupon rejects the order, so the customer never pays a total different from the one shown.
    const cleanCouponCode = couponCode ? String(couponCode).trim().toUpperCase() : null;
    let verifiedDiscount = 0;
    let verifiedCouponCode = null;

    if (cleanCouponCode) {
      const coupon = await findCheckoutCoupon(cleanCouponCode);
      const today = new Date().toISOString().split("T")[0];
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
    if (settings.freeDeliveryEnabled !== false && cartTotalBeforeWallet - tmtSubtotal >= (Number(settings.freeDeliveryMinAmount) || 2000)) {
      calculatedDeliveryFee = 0;
    }

    let verifiedWalletDiscount = 0;
    const requestedUseWallet = req.body.useWallet === true || Boolean(req.body.walletDiscount) || Boolean(req.body.walletAmount);

    if (requestedUseWallet && settings.walletRedeemEnabled) {
      const userBalance = await getRealtimeWalletBalance(targetCustomerId);
      if (userBalance > 0) {
        const maxPercentLimit = Math.floor((cartTotalBeforeWallet * Number(settings.maxWalletUsagePercent || 10)) / 100);
        const maxAllowed = Math.min(Number(settings.maxWalletUsageFlat || 500), maxPercentLimit, Math.floor(userBalance));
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
          goods: groupItems.reduce((sum, vi) => sum + vi.totalPrice, 0),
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

    let createdOrders;
    try {
      createdOrders = await prisma.$transaction(async (tx) => {
        const created = [];
        for (const input of orderInputs) created.push(await tx.order.create(input));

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
          if (paid.count === 0) throw new ClientError("Your wallet balance has changed. Please check the new total and order again.", 409);
          await tx.walletTransaction.create({
            data: {
              userId: targetCustomerId,
              amount: -verifiedWalletDiscount,
              type: "ORDER_REDEMPTION",
              description: `Wallet discount applied on checkout`,
            },
          });
        }
        return created;
      }, { maxWait: 10000, timeout: 15000 });
    } catch (txErr) {
      // Concurrent retry with the same idempotency key: the other request won
      if (txErr.code === "P2002" && idempotencyKey) {
        return res.status(409).json({ error: "Duplicate order request. Please refresh your orders." });
      }
      throw txErr;
    }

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
        street: req.body.address?.street || "Main Site Delivery Address",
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
            orderNumber: fullOrder.orderNumber || fullOrder.id,
            amount: Number(fullOrder.totalAmount) || 0,
            itemCount: fullOrder.items.reduce((sum, it) => sum + (it.quantity || 1), 0),
            orderId: fullOrder.id,
          }).catch((e) => console.warn("FCM push send error:", e.message));
        }
      } catch (pushErr) {
        console.warn("FCM push dispatch note:", pushErr.message);
      }
    });
  } catch (err) {
    sendServerError(res, err, "Order checkout");
  }
});

// Vendor FCM Device Token Registration (for background push notifications when app is killed)
app.post("/api/v1/vendor/fcm-token", requireAuth, requireRole("VENDOR", "DR", "ADMIN"), async (req, res) => {
  try {
    const token = cleanDeviceToken(req.body?.token);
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
    const { saveToken } = require("./pushService");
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
    if (!token && !vendorId) {
      return res.status(400).json({ error: "token is required" });
    }
    const { removeToken } = require("./pushService");
    await removeToken(vendorId, token);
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
    });

    res.json(reviews);
  } catch (err) {
    sendServerError(res, err);
  }
});

app.post("/api/v1/reviews", requireAuth, async (req, res) => {
  try {
    const userRole = String(req.auth?.role || "").toUpperCase();
    if (userRole === "ADMIN" || userRole === "DR" || userRole === "VENDOR") {
      return res.status(403).json({
        error: "Admin, DR, and Vendor accounts cannot post product reviews. Only verified customers can write reviews.",
      });
    }

    const { productId, name, rating, comment } = req.body;
    if (!productId || !comment) {
      return res.status(400).json({ error: "productId and comment are required" });
    }

    const cleanRating = Math.round(Number(rating) || 5);
    if (cleanRating < 1 || cleanRating > 5) {
      return res.status(400).json({ error: "Rating must be between 1 and 5" });
    }
    if (String(comment).length > 2000) {
      return res.status(400).json({ error: "Review is too long" });
    }

    let authorName = String(name || "").trim().slice(0, 80);
    if (!authorName || authorName.toLowerCase() === "customer") {
      if (req.auth?.userId) {
        const u = await prisma.user.findUnique({ where: { id: req.auth.userId } }).catch(() => null);
        if (u?.name) authorName = u.name;
      }
    }
    if (!authorName) authorName = "Verified Customer";

    const review = await prisma.review.create({
      data: {
        productId: String(productId),
        name: authorName,
        rating: cleanRating,
        comment: String(comment).trim(),
      },
    });

    res.status(201).json(review);
  } catch (err) {
    sendServerError(res, err);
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
    await removeCustomerToken(userId, token);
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
  await ensureMartSchema(prisma, { shouldStop: () => shuttingDown });
  if (shuttingDown) return;
  await ensureSubCategoriesAndBackfill(prisma).catch((err) => {
    console.warn("[boot] subcategories backfill skipped:", err?.message || err);
  });
  if (shuttingDown) return;
  server = app.listen(PORT, () => {
    console.log(`🚀 BuildCity Express Gateway running live on http://localhost:${PORT}`);
  });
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
