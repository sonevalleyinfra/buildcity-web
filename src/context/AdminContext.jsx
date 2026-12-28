import { districtFee } from "../utils/orderTotals";
import { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import { useAuth } from "./AuthContext";
import { authFetch } from "../config/authFetch";
import { saveToServer } from "../config/saveToServer";
import { STORAGE_KEYS, createAdminSaves, storeList } from "./adminSaves";
import { API_BASE_URL } from "../config/api";
import { ordersPageQuery, readOrdersPage } from "../utils/orderPagination";
import { DEFAULT_SUBCATEGORIES, inferSubCategoryName } from "../data/subcategoriesData";
import { masterFieldsForListing } from "../utils/masterEdit";
import { resolveTmt, lowestSize, unitWord, readSizeRates } from "../utils/steelPricing";
import { cheapestTin, offeredTins, readPaintRates, tinLabel } from "../utils/paintPricing";

// Paint listing: the tins it comes in and, once the shop has set them, its price for each (docs/rules.md section 8)
const withPaint = (item, masterCustomPacks, listingCustomPacks) => {
  const offered = offeredTins({ customPacks: masterCustomPacks || listingCustomPacks, unit: item.unit });
  const tins = offered.length > 0 ? offered : item.tins;
  const paint = readPaintRates(listingCustomPacks) || item.paint;
  const cheapest = cheapestTin(paint);
  if (!cheapest) return tins ? { ...item, tins } : item;
  return {
    ...item,
    tins,
    paint,
    unit: tinLabel(cheapest.ml),
    price: cheapest.price,
    mrp: cheapest.mrp,
    customPacks: null,
    bulkEnabled: false,
    mmPricingEnabled: false,
    mmRates: null,
  };
};

// TMT listing: attach the resolved sizes and rates, and let unit and headline price follow them (docs/rules.md section 6)
const withTmt = (item, listingId, masterCustomPacks, listingCustomPacks) => {
  const tmt = resolveTmt(masterCustomPacks, listingCustomPacks);
  if (!tmt) return withPaint(item, masterCustomPacks, listingCustomPacks);
  const lowest = lowestSize(tmt);
  return {
    ...item,
    id: listingId,
    tmt,
    unit: unitWord(tmt.sellBy),
    customPacks: null,
    bulkEnabled: false,
    mmPricingEnabled: false,
    mmRates: null,
    ...(lowest ? { price: lowest.rate, mrp: lowest.mrp } : {}),
  };
};

const areVendorsEqual = (listA, listB) => {
  if (listA === listB) return true;
  if (!listA && !listB) return true;
  if (!listA || !listB) return false;
  if (!Array.isArray(listA) || !Array.isArray(listB)) return false;
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i++) {
    const a = listA[i];
    const b = listB[i];
    if (!a || !b) return false;
    if (
      a.id !== b.id ||
      a.status !== b.status ||
      a.shopName !== b.shopName ||
      a.phone !== b.phone ||
      a.regionId !== b.regionId ||
      a.commissionRate !== b.commissionRate ||
      a.productCount !== b.productCount
    ) {
      return false;
    }
  }
  return true;
};

const areDrsEqual = (listA, listB) => {
  if (listA === listB) return true;
  if (!listA && !listB) return true;
  if (!listA || !listB) return false;
  if (!Array.isArray(listA) || !Array.isArray(listB)) return false;
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i++) {
    const a = listA[i];
    const b = listB[i];
    if (!a || !b) return false;
    if (
      a.id !== b.id ||
      a.status !== b.status ||
      a.name !== b.name ||
      a.phone !== b.phone ||
      a.regionId !== b.regionId
    ) {
      return false;
    }
  }
  return true;
};

const AdminContext = createContext(null);

const seedCategories = [
  { id: "c1", name: "Cement", productCount: 120, isActive: true },
  { id: "c2", name: "Paints", productCount: 150, isActive: true },
  { id: "c3", name: "Steel", productCount: 100, isActive: true },
  { id: "c4", name: "Plumbing", productCount: 80, isActive: true },
  { id: "c5", name: "Electrical", productCount: 120, isActive: true },
];

const seedUsers = [];

const CATS_STORAGE_KEY = STORAGE_KEYS.categories;
const REGS_STORAGE_KEY = STORAGE_KEYS.regions;
const DRS_STORAGE_KEY = STORAGE_KEYS.drs;
const VENDORS_STORAGE_KEY = STORAGE_KEYS.vendors;

const loadInitialCategories = () => {
  try {
    const saved = localStorage.getItem(CATS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return Array.from(new Map(parsed.map((c) => [c.name.toLowerCase().trim(), c])).values());
      }
    }
  } catch {}
  return seedCategories;
};

const loadInitialRegions = () => {
  try {
    const saved = localStorage.getItem(REGS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return Array.from(new Map(parsed.map((r) => [r.name.toLowerCase().trim(), r])).values());
      }
    }
  } catch {}
  return [];
};

const loadInitialDrs = () => {
  try {
    const saved = localStorage.getItem(DRS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

const loadInitialVendors = () => {
  try {
    const saved = localStorage.getItem(VENDORS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
};

const COUPONS_STORAGE_KEY = STORAGE_KEYS.coupons;

const seedCoupons = [];

const loadInitialCoupons = () => {
  try {
    const saved = localStorage.getItem(COUPONS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return seedCoupons;
};

const BANNERS_STORAGE_KEY = STORAGE_KEYS.banners;

const seedBanners = [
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

const loadInitialBanners = () => {
  try {
    const saved = localStorage.getItem(BANNERS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
      }
    }
  } catch {}
  return seedBanners;
};

const USERS_STORAGE_KEY = STORAGE_KEYS.users;
const PRODUCTS_STORAGE_KEY = STORAGE_KEYS.products;
const MASTER_PRODUCTS_STORAGE_KEY = STORAGE_KEYS.masterProducts;
const ORDERS_STORAGE_KEY = "buildcity_admin_orders";
// focus ya window change par baar baar sync na ho isliye throttle lagaya hai
const EVENT_SYNC_MIN_INTERVAL_MS = 5000;
// Moving between shop pages within this time reuses the storefront catalog already loaded
const STOREFRONT_FRESH_MS = 60000;

const loadInitialUsers = () => {
  try {
    const saved = localStorage.getItem(USERS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return seedUsers;
};

const loadInitialProducts = () => {
  try {
    const saved = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((p) => ({
          ...p,
          stockQty: p.stockQty !== undefined && p.stockQty !== null ? Number(p.stockQty) : 100,
        }));
      }
    }
  } catch {}
  return [];
};

const loadInitialMasterProducts = () => {
  try {
    const saved = localStorage.getItem(MASTER_PRODUCTS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [];
};

const loadInitialOrders = () => {
  try {
    const saved = localStorage.getItem(ORDERS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [];
};

export function AdminProvider({ children }) {
  const { user } = useAuth() || {};
  const userRole = (user?.role || "").toLowerCase();

  const [drs, setDrs] = useState(loadInitialDrs);
  const [vendors, setVendors] = useState(loadInitialVendors);
  const [users, setUsers] = useState(loadInitialUsers);
  // server se aaye huye total count aur pagination ka cursor store kar rahe hai
  const [ordersSummary, setOrdersSummary] = useState(null);
  const [usersPage, setUsersPage] = useState(null);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const olderUsersLoadedRef = useRef(false);
  const [orders, setOrders] = useState(loadInitialOrders);
  const [categories, setCategories] = useState(loadInitialCategories);
  const [subCategories, setSubCategories] = useState([]);
  const [regions, setRegions] = useState(loadInitialRegions);
  const [coupons, setCoupons] = useState(loadInitialCoupons);
  const [banners, setBanners] = useState(loadInitialBanners);
  const [marts, setMarts] = useState([]);
  const [masterProducts, setMasterProducts] = useState(loadInitialMasterProducts);
  const [products, setProducts] = useState(loadInitialProducts);
  const [productsLoading, setProductsLoading] = useState(true);
  // How many times in a row the public catalog could not be loaded
  const [catalogFailures, setCatalogFailures] = useState(0);
  const [walletSettings, setWalletSettings] = useState({
    id: "wallet_config",
    referralEnabled: true,
    cashbackEnabled: true,
    cashbackType: "PERCENTAGE",
    cashbackValue: 2.0,
    minOrderForCashback: 5000.0,
    maxCashbackCap: 500.0,
    referrerReward: 100.0,
    refereeReward: 50.0,
    walletRedeemEnabled: true,
    maxWalletUsagePercent: 10.0,
    maxWalletUsageFlat: 500.0,
    freeDeliveryEnabled: true,
    freeDeliveryMinAmount: 2000.0,
  });
  const [walletUsers, setWalletUsers] = useState([]);
  const [loadingWalletSettings, setLoadingWalletSettings] = useState(false);
  const isFetchingRef = useRef(false);
  // agar public catalog fetch chal raha ho aur beech me login ho jaye toh sync drop nahi hoga
  const syncQueuedRef = useRef(false);
  const fetchCloudDataRef = useRef(null);
  const lastEventSyncRef = useRef(0);
  const recentEditsRef = useRef(new Map());
  // Something was saved while a sync was on its way, so that sync is already old
  const syncAgainRef = useRef(false);
  // A vendor's or DR's sync carries only their own listings, for their dashboard. The shop pages need every
  // shop's, so those roles get the public catalog in a separate copy (see useStorefront).
  const hasScopedSync = userRole === "vendor" || userRole === "dr";
  const [storefront, setStorefront] = useState(null);
  const storefrontViewersRef = useRef(0);
  const storefrontLoadedAtRef = useRef(0);
  const isFetchingStorefrontRef = useRef(false);

  const markRecentEdit = (id, updates) => {
    if (!id || !updates) return;
    const key = String(id);
    const existing = recentEditsRef.current.get(key);
    recentEditsRef.current.set(key, {
      updates: { ...(existing?.updates || {}), ...updates },
      timestamp: Date.now(),
    });
  };

  const getRecentEdit = (id) => {
    if (!id) return null;
    const entry = recentEditsRef.current.get(String(id));
    if (entry && Date.now() - entry.timestamp < 6000) {
      return entry.updates;
    }
    return null;
  };

  // normal customer aur visitors ke liye public catalog laane ka function
  // forStorefront: fill only the separate storefront copy and leave the dashboard's data alone
  const fetchPublicCatalog = async ({ forStorefront = false } = {}) => {
    const loaded = {};
    let failed = false;
    try {
      let catsRes = [];
      let regsRes = [];
      let listingsRes = [];
      let couponsRes = [];
      let masterRes = [];
      let bannersRes = [];

      // pehle fast consolidated endpoint try karte hai single call me data lane ke liye
      const unifiedRes = await authFetch(`${API_BASE_URL}/api/v1/public-catalog`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      let subCatsRes = [];
      if (unifiedRes) {
        catsRes = unifiedRes.categories || [];
        subCatsRes = unifiedRes.subCategories || [];
        regsRes = unifiedRes.regions || [];
        listingsRes = unifiedRes.listings || [];
        couponsRes = unifiedRes.coupons || [];
        masterRes = unifiedRes.masterProducts || [];
        bannersRes = unifiedRes.banners || [];
        if (unifiedRes.marts?.length) setMarts(unifiedRes.marts);
      } else {
        // Keep whatever is on screen: a failed load is never "no products"
        failed = true;
        return;
      }

      if (!forStorefront && Array.isArray(catsRes) && catsRes.length > 0) {
        setCategories(catsRes);
        const mergedSubs = [];
        const seenSub = new Set();
        const pushSub = (sc, catObj) => {
          if (!sc || !sc.name) return;
          const cId = sc.categoryId || catObj?.id;
          const cName = sc.categoryName || catObj?.name || "";
          const key = `${cId}:${sc.name.toLowerCase().trim()}`;
          if (seenSub.has(key)) return;
          seenSub.add(key);
          mergedSubs.push({
            id: sc.id || `sub-${cId}-${sc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            name: sc.name,
            categoryId: cId,
            categoryName: cName,
            isActive: sc.isActive !== false,
          });
        };
        subCatsRes.forEach((sc) => pushSub(sc, catsRes.find((c) => c.id === sc.categoryId)));
        catsRes.forEach((cat) => {
          (cat.subCategories || []).forEach((sc) => pushSub(sc, cat));
          const defs = DEFAULT_SUBCATEGORIES[(cat.name || "").toLowerCase().trim()] || [];
          if (!cat.subCategories || cat.subCategories.length === 0) {
            defs.forEach((name) => pushSub({ name, categoryId: cat.id, categoryName: cat.name }, cat));
          }
        });
        setSubCategories(mergedSubs);
      }
      if (!forStorefront && Array.isArray(regsRes) && regsRes.length > 0) {
        setRegions(regsRes);
      }
      if (!forStorefront && Array.isArray(masterRes) && masterRes.length > 0) {
        const formattedMaster = masterRes.map((mp) => {
          const catName = mp.category?.name || mp.categoryName || "General";
          const resolvedSubName =
            mp.subCategoryName || mp.subCategory?.name || inferSubCategoryName(catName, mp) || "";
          return {
            ...mp,
            categoryName: catName,
            subCategoryId: mp.subCategoryId || mp.subCategory?.id || null,
            subCategoryName: resolvedSubName,
            description: mp.description || null,
          };
        });
        setMasterProducts(formattedMaster);
        try {
          localStorage.setItem(MASTER_PRODUCTS_STORAGE_KEY, JSON.stringify(formattedMaster));
        } catch {}
      }
      if (Array.isArray(listingsRes)) {
        const masterList = Array.isArray(masterRes) && masterRes.length > 0 ? masterRes : masterProducts;
        const formattedListings = listingsRes.map((l) => {
          const isVendorSuspended = l.vendor?.status === "SUSPENDED";
          const resolvedRegionName = l.regionName || l.districtName || l.vendor?.region?.name || "Mirzapur";
          const resolvedRegionId = l.regionId || l.vendor?.regionId || l.vendor?.region?.id || "mirzapur";
          const rawStatus = (l.approvalStatus || "").toUpperCase().trim();
          const isListingApproved = rawStatus === "APPROVED";
          const resolvedApproval = rawStatus === "REJECTED" ? "REJECTED" : isListingApproved ? "APPROVED" : "PENDING_REVIEW";
          const resolvedIsActive = isListingApproved && !isVendorSuspended && l.isActive !== false;
          const matchedMaster = masterList.find((m) => m.id === l.masterProductId) || {};

          const rawCp = l.customPacks || l.custom_packs;
          const parsedCp = typeof rawCp === "string" ? (() => { try { return JSON.parse(rawCp); } catch { return null; } })() : rawCp;

          let resolvedCustomPacks = null;
          let isBulkEnabled = false;
          let isMmPricingEnabled = false;

          if (parsedCp && typeof parsedCp === "object" && !Array.isArray(parsedCp)) {
            isBulkEnabled = Boolean(parsedCp.bulkEnabled);
            isMmPricingEnabled = Boolean(parsedCp.mmPricingEnabled);
            resolvedCustomPacks = Array.isArray(parsedCp.packs) ? parsedCp.packs : null;
          } else if (Array.isArray(parsedCp) && parsedCp.length > 0) {
            isBulkEnabled = true;
            resolvedCustomPacks = parsedCp;
          }

          const resolvedMmRates = (parsedCp && typeof parsedCp === "object" && parsedCp.mmRates) ? parsedCp.mmRates : (l.mmRates || null);

          const resolvedMrp = Math.max(0, Number(l.mrp || l.masterProduct?.mrp || matchedMaster.mrp || 0));

          const item = {
            id: l.id,
            masterProductId: l.masterProductId,
            name: l.name || l.masterProduct?.name || matchedMaster.name || "Product",
            categoryId: l.categoryId || l.masterProduct?.categoryId || matchedMaster.categoryId,
            categoryName: l.categoryName || l.masterProduct?.category?.name || matchedMaster.categoryName || "Material",
            subCategoryId: l.subCategoryId || l.masterProduct?.subCategoryId || matchedMaster.subCategoryId || null,
            subCategoryName:
              l.subCategoryName ||
              l.masterProduct?.subCategoryName ||
              matchedMaster.subCategoryName ||
              inferSubCategoryName(
                l.categoryName || l.masterProduct?.category?.name || matchedMaster.categoryName,
                {
                  name: l.name || l.masterProduct?.name || matchedMaster.name,
                  type: l.type || l.masterProduct?.type || matchedMaster.type,
                  grade: l.grade || l.masterProduct?.grade || matchedMaster.grade,
                  description: l.description || l.masterProduct?.description || matchedMaster.description,
                }
              ) ||
              "",
            brand: l.brand || l.masterProduct?.brand || matchedMaster.brand || "Generic",
            type: l.type || l.masterProduct?.type || matchedMaster.type || "Standard",
            grade: l.grade || l.masterProduct?.grade || matchedMaster.grade || "Standard Grade",
            unit: l.unit || l.masterProduct?.unit || matchedMaster.unit || "Unit",
            description: l.description || l.masterProduct?.description || matchedMaster.description || null,
            customPacks: resolvedCustomPacks,
            bulkEnabled: isBulkEnabled,
            mmPricingEnabled: isMmPricingEnabled,
            mmRates: resolvedMmRates,
            vendorId: l.vendorId,
            vendorName: l.vendor?.shopName || l.vendorName || "District Vendor",
            regionId: resolvedRegionId,
            regionName: resolvedRegionName,
            districtName: resolvedRegionName,
            mrp: resolvedMrp,
            price: Number(l.price) || 100,
            stockQty: l.stockQty !== undefined && l.stockQty !== null ? Number(l.stockQty) : (l.masterProduct?.stockQty !== undefined && l.masterProduct?.stockQty !== null ? Number(l.masterProduct.stockQty) : 100),
            imageUrl: (l.imageUrl && !l.imageUrl.includes("photo-1589939705384-5185137a7f0f")) || (l.masterProduct?.imageUrl && !l.masterProduct.imageUrl.includes("photo-1589939705384-5185137a7f0f")) || (matchedMaster.imageUrl && !matchedMaster.imageUrl.includes("photo-1589939705384-5185137a7f0f")) || "",
            images: Array.isArray(l.images) && l.images.length > 0
              ? l.images.filter((img) => !String(img).includes("photo-1589939705384-5185137a7f0f"))
              : (l.imageUrl || l.masterProduct?.imageUrl || matchedMaster.imageUrl || "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter((s) => Boolean(s) && !s.includes("photo-1589939705384-5185137a7f0f")),
            approvalStatus: resolvedApproval,
            isActive: resolvedIsActive,
            isVendorSuspended: Boolean(isVendorSuspended),
            addedBy: l.addedBy || "Vendor",
          };
          return withTmt(item, l.id, l.masterProduct?.customPacks || matchedMaster.customPacks, rawCp);
        });
        if (forStorefront) {
          loaded.products = formattedListings;
        } else {
          setProducts(formattedListings);
          try {
            localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(formattedListings));
          } catch {}
        }
      }
      if (Array.isArray(couponsRes)) {
        if (forStorefront) {
          loaded.coupons = couponsRes;
        } else {
          setCoupons(couponsRes);
          try {
            localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(couponsRes));
          } catch {}
        }
      }
      if (Array.isArray(bannersRes) && bannersRes.length > 0) {
        const formattedBanners = bannersRes.map((b) => {
          let item = { ...b };
          const recent = getRecentEdit(b.id);
          if (recent) item = { ...item, ...recent };
          return item;
        }).sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
        setBanners((prev) => (JSON.stringify(prev) === JSON.stringify(formattedBanners) ? prev : formattedBanners));
        try {
          localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(formattedBanners));
        } catch {}
      }
    } catch (e) {
      failed = true;
      console.warn("Public catalog sync note:", e.message);
    } finally {
      setCatalogFailures((n) => (failed ? n + 1 : 0));
      if (forStorefront) storefrontLoadedAtRef.current = failed ? 0 : Date.now();
      if (forStorefront) setStorefront((prev) => ({ products: [], coupons: [], ...prev, ...loaded }));
      else setProductsLoading(false);
    }
  };

  const refreshStorefront = async () => {
    if (isFetchingStorefrontRef.current) return;
    isFetchingStorefrontRef.current = true;
    try {
      await fetchPublicCatalog({ forStorefront: true });
    } finally {
      isFetchingStorefrontRef.current = false;
    }
  };

  const retryCatalog = () => (hasScopedSync ? refreshStorefront() : fetchCloudData());
  const retryCatalogRef = useRef(retryCatalog);
  retryCatalogRef.current = retryCatalog;
  useEffect(() => {
    if (catalogFailures === 0) return;
    const timer = setTimeout(() => retryCatalogRef.current(), Math.min(10000 * catalogFailures, 60000));
    return () => clearTimeout(timer);
  }, [catalogFailures]);

  // Called by each shop component a vendor or DR has open; returns the cleanup
  const openStorefront = () => {
    storefrontViewersRef.current += 1;
    if (Date.now() - storefrontLoadedAtRef.current > STOREFRONT_FRESH_MS) refreshStorefront();
    return () => { storefrontViewersRef.current -= 1; };
  };

  // supabase cloud db se live data sync karne ka main logic (admin, dr aur vendor ke liye)
  const fetchCloudData = async () => {
    if (isFetchingRef.current) {
      syncQueuedRef.current = true;
      return;
    }
    isFetchingRef.current = true;

    let currentUser = user;
    if (!currentUser && typeof window !== "undefined") {
      try {
        const savedAuth = localStorage.getItem("buildcity_auth");
        if (savedAuth) currentUser = JSON.parse(savedAuth);
      } catch {}
    }
    const currentToken = typeof window !== "undefined" ? localStorage.getItem("buildcity_token") : null;
    const currentRole = (currentUser?.role || "").toLowerCase();
    const isStaff = (currentRole === "admin" || currentRole === "dr" || currentRole === "vendor") && Boolean(currentToken);

    if (!isStaff) {
      try {
        await fetchPublicCatalog();
      } finally {
        isFetchingRef.current = false;
        runQueuedSync();
      }
      return;
    }

    if (storefrontViewersRef.current > 0) refreshStorefront();

    try {
      // fast cached cloud sync endpoint se data la rahe hai
      const syncRes = await authFetch(`${API_BASE_URL}/api/v1/cloud-sync`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      if (!syncRes) return;

      const { drs: drsRes, vendors: vendorsRes, masterProducts: masterRes, categories: categoriesRes, regions: regionsRes, orders: ordersRes, listings: listingsRes, coupons: couponsRes, users: usersRes, banners: bannersRes } = syncRes;
      if (syncRes.ordersSummary) setOrdersSummary(syncRes.ordersSummary);

      const now = Date.now();
      for (const [key, entry] of recentEditsRef.current.entries()) {
        if (now - entry.timestamp > 6000) {
          recentEditsRef.current.delete(key);
        }
      }

      if (ordersRes && Array.isArray(ordersRes)) {
        const formattedOrders = ordersRes.map((ord) => {
          const addr = ord.address || {};
          let vendorRegionName = null;
          let vendorRegionId = null;
          if (Array.isArray(ord.items) && ord.items.length > 0) {
            for (const it of ord.items) {
              if (it?.vendor?.region?.name || it?.vendorRegion) {
                vendorRegionName = it?.vendor?.region?.name || it?.vendorRegion;
                vendorRegionId = it?.vendor?.region?.id || it?.vendor?.regionId;
                break;
              }
            }
          }
          const resolvedRegionName = addr.region?.name || ord.region?.name || vendorRegionName || ord.districtName || ord.regionName || addr.city || addr.district || "Varanasi";
          const resolvedRegionId = addr.region?.id || ord.region?.id || vendorRegionId || ord.districtId || ord.regionId || "2ab0f187-d170-4432-8eef-e0ac31ed21c3";

          return {
            id: ord.id,
            orderNumber: ord.orderNumber || (ord.id ? ord.id.substring(0, 8).toUpperCase() : "ORD"),
            date: ord.createdAt ? ord.createdAt.split("T")[0] : new Date().toISOString().split("T")[0],
            createdAt: ord.createdAt || new Date().toISOString(),
            customerName: ord.user?.name || addr.fullName || addr.name || "Customer",
            customerPhone: ord.user?.phone || addr.phone || "9999999999",
            shippingAddress: addr.street || addr.addressLine || "Varanasi",
            address: addr,
            status: ord.status || "Pending",
            regionName: resolvedRegionName,
            districtName: resolvedRegionName,
            regionId: resolvedRegionId,
            total: Number(ord.totalAmount) || Number(ord.total) || 0,
            totalAmount: Number(ord.totalAmount) || Number(ord.total) || 0,
            items: Array.isArray(ord.items) ? ord.items : [],
          };
        });
        localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(formattedOrders));
        try {
          localStorage.setItem("buildcity_orders", JSON.stringify(formattedOrders));
        } catch {}
        setOrders((prev) => {
          if (prev && prev.length === formattedOrders.length) {
            const hasChanged = prev.some((p, i) => p.id !== formattedOrders[i]?.id || p.orderNumber !== formattedOrders[i]?.orderNumber || p.status !== formattedOrders[i]?.status);
            if (!hasChanged) return prev;
          }
          return formattedOrders;
        });
      }

      if (usersRes && Array.isArray(usersRes) && usersRes.length > 0) {
        localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(usersRes));
        if (olderUsersLoadedRef.current) {
          // admin ke pehle se loaded pages ko rakh kar sirf naye page ko refresh kar rahe hai
          setUsers((prev) => {
            const freshIds = new Set(usersRes.map((u) => u.id));
            return [...usersRes, ...(prev || []).filter((u) => !freshIds.has(u.id))];
          });
        } else {
          setUsers((prev) => (JSON.stringify(prev) === JSON.stringify(usersRes) ? prev : usersRes));
          if (syncRes.usersPage) setUsersPage(syncRes.usersPage);
        }
      }

      if (couponsRes && Array.isArray(couponsRes)) {
        const formattedCoupons = couponsRes.map((c) => {
          let item = { ...c };
          const recent = getRecentEdit(c.id) || (c.code ? getRecentEdit(c.code) : null);
          if (recent) item = { ...item, ...recent };
          return item;
        });
        localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(formattedCoupons));
        setCoupons((prev) => (JSON.stringify(prev) === JSON.stringify(formattedCoupons) ? prev : formattedCoupons));
      }

      if (bannersRes && Array.isArray(bannersRes) && bannersRes.length > 0) {
        const formattedBanners = bannersRes.map((b) => {
          let item = { ...b };
          const recent = getRecentEdit(b.id);
          if (recent) item = { ...item, ...recent };
          return item;
        }).sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
        localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(formattedBanners));
        setBanners((prev) => (JSON.stringify(prev) === JSON.stringify(formattedBanners) ? prev : formattedBanners));
      }

      if (drsRes && Array.isArray(drsRes)) {
        const formattedDrs = drsRes.map((d) => {
          let item = {
            id: d.id,
            name: d.name,
            phone: d.phone,
            regionId: d.regionId,
            regionName: d.region?.name || "Varanasi",
            status: d.status || "ACTIVE",
            vendorCount: 2,
            productCount: 8,
            joinedOn: d.joinedOn ? d.joinedOn.split("T")[0] : "2026-05-10",
          };
          const recent = getRecentEdit(d.id);
          if (recent) item = { ...item, ...recent };
          return item;
        });
        setDrs((prev) => {
          if (areDrsEqual(prev, formattedDrs)) return prev;
          try {
            localStorage.setItem(DRS_STORAGE_KEY, JSON.stringify(formattedDrs));
          } catch {}
          return formattedDrs;
        });
      }

      if (vendorsRes && Array.isArray(vendorsRes)) {
        const formattedVendors = vendorsRes.map((v) => {
          const resolvedRegName = v.region?.name || v.regionName || v.districtName || "Varanasi";
          let item = {
            id: v.id,
            shopName: v.shopName,
            ownerName: v.ownerName,
            phone: v.phone,
            regionId: v.regionId || v.region?.id,
            regionName: resolvedRegName,
            districtName: resolvedRegName,
            status: v.status || "APPROVED",
            commissionRate: Number(v.commissionRate ?? 10),
            productCount: Array.isArray(v.vendorProducts) ? v.vendorProducts.length : (v.user?.productCount || 0),
            joinedOn: v.joinedOn ? v.joinedOn.split("T")[0] : "2026-03-12",
            addedByDr: v.addedByDr || "Admin",
          };
          const recent = getRecentEdit(v.id);
          if (recent) item = { ...item, ...recent };
          return item;
        });

        setVendors((prev) => {
          if (areVendorsEqual(prev, formattedVendors)) return prev;
          try {
            localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(formattedVendors));
          } catch {}
          return formattedVendors;
        });
      }

      if (masterRes && Array.isArray(masterRes)) {
        const formattedMaster = masterRes.map((m) => {
          const catName = m.category?.name || "General";
          const resolvedSubName =
            m.subCategoryName || m.subCategory?.name || inferSubCategoryName(catName, m) || "";
          let item = {
            id: m.id,
            name: m.name,
            categoryId: m.categoryId,
            categoryName: catName,
            subCategoryId: m.subCategoryId || m.subCategory?.id || null,
            subCategoryName: resolvedSubName,
            brand: m.brand || "Generic",
            type: m.type || "Standard",
            grade: m.grade || "Standard Grade",
            unit: m.unit || "Unit",
            customPacks: m.customPacks || null,
            suggestedPrice: Number(m.suggestedPrice) || 0, // 0: the admin suggests none
            imageUrl: (m.imageUrl && !m.imageUrl.includes("photo-1589939705384-5185137a7f0f")) ? m.imageUrl : "",
            description: m.description || null,
            addedBy: m.addedBy || "Admin",
          };
          const recent = getRecentEdit(m.id);
          if (recent) item = { ...item, ...recent };
          return item;
        });
        localStorage.setItem(MASTER_PRODUCTS_STORAGE_KEY, JSON.stringify(formattedMaster));
        setMasterProducts((prev) => (JSON.stringify(prev) === JSON.stringify(formattedMaster) ? prev : formattedMaster));
      }

      if (categoriesRes && Array.isArray(categoriesRes)) {
        const formattedCats = categoriesRes.map((c) => {
          let item = {
            id: c.id,
            name: c.name,
            productCount: c.productCount || 0,
            isActive: c.isActive !== false,
            subCategories: c.subCategories || [],
          };
          const recent = getRecentEdit(c.id);
          if (recent) item = { ...item, ...recent };
          return item;
        });

        const map = new Map();
        formattedCats.forEach((c) => {
          map.set(c.name.toLowerCase().trim(), c);
        });
        const deduplicated = Array.from(map.values());
        setCategories(deduplicated);
        localStorage.setItem(CATS_STORAGE_KEY, JSON.stringify(deduplicated));
        window.dispatchEvent(new Event("buildcity_categories_updated"));

        const mergedSubs = [];
        const seenSub = new Set();
        const pushSub = (sc, catObj) => {
          if (!sc || !sc.name) return;
          const cId = sc.categoryId || catObj?.id;
          const cName = sc.categoryName || catObj?.name || "";
          const key = `${cId}:${sc.name.toLowerCase().trim()}`;
          if (seenSub.has(key)) return;
          seenSub.add(key);
          mergedSubs.push({
            id: sc.id || `sub-${cId}-${sc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
            name: sc.name,
            categoryId: cId,
            categoryName: cName,
            isActive: sc.isActive !== false,
          });
        };
        (syncRes.subCategories || []).forEach((sc) =>
          pushSub(sc, deduplicated.find((c) => c.id === sc.categoryId))
        );
        deduplicated.forEach((cat) => {
          (cat.subCategories || []).forEach((sc) => pushSub(sc, cat));
          const defs = DEFAULT_SUBCATEGORIES[(cat.name || "").toLowerCase().trim()] || [];
          if (!cat.subCategories || cat.subCategories.length === 0) {
            defs.forEach((name) => pushSub({ name, categoryId: cat.id, categoryName: cat.name }, cat));
          }
        });
        setSubCategories(mergedSubs);
      }

      if (syncRes?.marts?.length) setMarts(syncRes.marts);

      let fetchedRegsList = regionsRes;
      if (!Array.isArray(fetchedRegsList) || fetchedRegsList.length === 0) {
        fetchedRegsList = await authFetch(`${API_BASE_URL}/api/v1/regions`).then((r) => r.json()).catch(() => []);
      }

      if (Array.isArray(fetchedRegsList) && fetchedRegsList.length > 0) {
        const formattedRegs = fetchedRegsList.map((r) => {
          let item = {
            id: r.id,
            name: r.name,
            state: r.state || "Uttar Pradesh",
            baseDeliveryCharge: districtFee(r),
            isActive: r.isActive !== false,
          };
          const recent = getRecentEdit(r.id);
          if (recent) item = { ...item, ...recent };
          return item;
        });

        const map = new Map();
        formattedRegs.forEach((r) => {
          map.set(r.name.toLowerCase().trim(), r);
        });
        const deduplicated = Array.from(map.values());
        setRegions(deduplicated);
        localStorage.setItem(REGS_STORAGE_KEY, JSON.stringify(deduplicated));
        window.dispatchEvent(new Event("buildcity_regions_updated"));
      }

      let fetchedOrders = ordersRes;
      // vendors ka orders unka dashboard khud load karta hai, isliye yaha extra roundtrip aur 403 avoid kar rahe hai
      if (currentRole !== "vendor" && (!Array.isArray(fetchedOrders) || fetchedOrders.length === 0)) {
        fetchedOrders = await authFetch(`${API_BASE_URL}/api/v1/orders${ordersPageQuery(null)}`)
          .then((r) => r.json())
          .then((data) => readOrdersPage(data).orders)
          .catch(() => []);
      }
      if (Array.isArray(fetchedOrders) && fetchedOrders.length > 0) {
        // yaha dubara persist nahi karte taaki tabs ke beech me endless loop na ban jaye
        setOrders((prev) => (JSON.stringify(prev) === JSON.stringify(fetchedOrders) ? prev : fetchedOrders));
      }

      if (listingsRes && Array.isArray(listingsRes)) {
        const formattedListings = listingsRes.map((l) => {
          const matchedVendor = l.vendorId
            ? vendorsRes?.find((v) => String(v.id).toLowerCase() === String(l.vendorId).toLowerCase())
            : null;
          const isVendorSuspended = (matchedVendor && matchedVendor.status === "SUSPENDED") || (l.vendor && l.vendor.status === "SUSPENDED");
          const resolvedRegionName = l.vendor?.region?.name || matchedVendor?.region?.name || l.regionName || l.districtName || "Varanasi";
          const resolvedRegionId = l.vendor?.regionId || l.vendor?.region?.id || matchedVendor?.regionId || matchedVendor?.region?.id || l.regionId || "2ab0f187-d170-4432-8eef-e0ac31ed21c3";
          const isListingApproved = l.approvalStatus === "APPROVED" || !l.approvalStatus || l.approvalStatus === "";

          const rawCp = l.customPacks || l.custom_packs;
          const parsedCp = typeof rawCp === "string" ? (() => { try { return JSON.parse(rawCp); } catch { return null; } })() : rawCp;

          let resolvedCustomPacks = null;
          let isBulkEnabled = false;
          let isMmPricingEnabled = false;

          if (parsedCp && typeof parsedCp === "object" && !Array.isArray(parsedCp)) {
            isBulkEnabled = Boolean(parsedCp.bulkEnabled);
            isMmPricingEnabled = Boolean(parsedCp.mmPricingEnabled);
            resolvedCustomPacks = Array.isArray(parsedCp.packs) ? parsedCp.packs : null;
          } else if (Array.isArray(parsedCp) && parsedCp.length > 0) {
            isBulkEnabled = true;
            resolvedCustomPacks = parsedCp;
          }

          const resolvedMmRates = (parsedCp && typeof parsedCp === "object" && parsedCp.mmRates) ? parsedCp.mmRates : (l.mmRates || null);

          const resolvedMrp = Math.max(0, Number(l.mrp || l.masterProduct?.mrp || 0));

          let item = {
            id: l.id,
            masterProductId: l.masterProductId,
            name: l.name || l.masterProduct?.name || "Product",
            categoryId: l.categoryId || l.masterProduct?.categoryId,
            categoryName: l.categoryName || l.masterProduct?.category?.name || "Material",
            subCategoryId: l.subCategoryId || l.masterProduct?.subCategoryId || null,
            subCategoryName:
              l.subCategoryName ||
              l.masterProduct?.subCategoryName ||
              inferSubCategoryName(l.categoryName || l.masterProduct?.category?.name, {
                name: l.name || l.masterProduct?.name,
                type: l.type || l.masterProduct?.type,
                grade: l.grade || l.masterProduct?.grade,
                description: l.description || l.masterProduct?.description,
              }) ||
              "",
            brand: l.brand || l.masterProduct?.brand || "Generic",
            type: l.type || l.masterProduct?.type || "Standard",
            grade: l.grade || l.masterProduct?.grade || "Standard Grade",
            unit: l.unit || l.masterProduct?.unit || "Unit",
            description: l.description || l.masterProduct?.description || null,
            customPacks: resolvedCustomPacks,
            bulkEnabled: isBulkEnabled,
            mmPricingEnabled: isMmPricingEnabled,
            mmRates: resolvedMmRates,
            vendorId: l.vendorId,
            vendorName: l.vendor?.shopName || matchedVendor?.shopName || l.vendorName || "District Vendor",
            regionId: resolvedRegionId,
            regionName: resolvedRegionName,
            districtName: resolvedRegionName,
            price: Number(l.price) || 100,
            mrp: resolvedMrp,
            stockQty: l.stockQty !== undefined && l.stockQty !== null ? Number(l.stockQty) : (l.masterProduct?.stockQty !== undefined && l.masterProduct?.stockQty !== null ? Number(l.masterProduct.stockQty) : 100),
            imageUrl: [l.imageUrl, l.masterProduct?.imageUrl].find((u) => u && !u.includes("photo-1589939705384-5185137a7f0f")) || "",
            images: Array.isArray(l.images) && l.images.length > 0
              ? l.images.filter((img) => !String(img).includes("photo-1589939705384-5185137a7f0f"))
              : (l.imageUrl || l.masterProduct?.imageUrl || "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter((s) => Boolean(s) && !s.includes("photo-1589939705384-5185137a7f0f")),
            approvalStatus: l.approvalStatus || "APPROVED",
            isActive: isListingApproved && l.isActive !== false && !isVendorSuspended,
            isVendorSuspended: Boolean(isVendorSuspended),
            addedBy: l.addedBy || "Vendor",
          };
          const recentMaster = l.masterProductId ? getRecentEdit(l.masterProductId) : null;
          item = { ...item, ...masterFieldsForListing(recentMaster), ...getRecentEdit(l.id) };
          const masterCp = readSizeRates(recentMaster?.customPacks)
            ? recentMaster.customPacks
            : l.masterProduct?.customPacks || masterRes?.find?.((m) => m.id === l.masterProductId)?.customPacks;
          return withTmt(item, l.id, masterCp, rawCp);
        });
        try {
          localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(formattedListings));
        } catch {}
        setProducts((prev) => {
          const prevMap = new Map(prev.map((p) => [p.id, p]));
          let hasChanged = prev.length !== formattedListings.length;

          const merged = formattedListings.map((f) => {
            const p = prevMap.get(f.id);
            if (!p) {
              hasChanged = true;
              return f;
            }
            if (JSON.stringify(p) !== JSON.stringify(f)) {
              hasChanged = true;
              return f;
            }
            return p;
          });

          return hasChanged ? merged : prev;
        });
      }
    } catch (err) {
      console.warn("Cloud sync note:", err.message);
    } finally {
      isFetchingRef.current = false;
      setProductsLoading(false);
      syncQueuedRef.current = false;
      if (syncAgainRef.current) {
        syncAgainRef.current = false;
        fetchCloudDataRef.current?.();
      }
    }
  };
  fetchCloudDataRef.current = fetchCloudData;

  const refreshAfterSave = () => {
    if (isFetchingRef.current) syncAgainRef.current = true;
    else fetchCloudData();
  };

  const runQueuedSync = () => {
    if (!syncQueuedRef.current) return;
    syncQueuedRef.current = false;
    // agar user login ho chuka hai tabhi dubara chalana chahiye, varna data already fresh hai
    let hasToken = false;
    try { hasToken = Boolean(localStorage.getItem("buildcity_token")); } catch {}
    if (hasToken) fetchCloudDataRef.current?.();
  };

  // tab focus aur visibility change hone par real-time sync handle kar rahe hai
  useEffect(() => {
    lastEventSyncRef.current = Date.now();
    fetchCloudData();

    // idle rehne par 10 minute me ek baar background sync chalega
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        fetchCloudData();
      }
    }, 600000);

    // jab user is tab par wapas aaye toh turant sync trigger ho
    const handleFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        handleStorage();
      }
    };

    // order aane ya status change hone par event based sync, throttle ke sath taaki database par load na pade
    let trailingSyncTimer = null;
    const handleStorage = () => {
      const wait = lastEventSyncRef.current + EVENT_SYNC_MIN_INTERVAL_MS - Date.now();
      if (wait > 0) {
        // lagatar aane wale events ko ek hi sync me combine kar dete hai
        if (!trailingSyncTimer) {
          trailingSyncTimer = setTimeout(() => {
            trailingSyncTimer = null;
            handleStorage();
          }, wait);
        }
        return;
      }
      lastEventSyncRef.current = Date.now();
      fetchCloudData();
    };

    // dusre tab me login ya logout hone par hi resync karein, cross-tab infinite loop rokne ke liye
    const handleCrossTabStorage = (e) => {
      if (e.key === "buildcity_auth" || e.key === "buildcity_token") handleStorage();
    };
    window.addEventListener("storage", handleCrossTabStorage);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("visibilitychange", handleFocus);
    window.addEventListener("buildcity_orders_updated", handleStorage);
    window.addEventListener("buildcity_order_placed", handleStorage);
    window.addEventListener("buildcity_products_updated", handleStorage);
    window.addEventListener("buildcity_vendors_updated", handleStorage);
    window.addEventListener("buildcity_banners_updated", handleStorage);

    return () => {
      clearInterval(interval);
      clearTimeout(trailingSyncTimer);
      window.removeEventListener("storage", handleCrossTabStorage);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("buildcity_orders_updated", handleStorage);
      window.removeEventListener("buildcity_order_placed", handleStorage);
      window.removeEventListener("buildcity_products_updated", handleStorage);
      window.removeEventListener("buildcity_vendors_updated", handleStorage);
      window.removeEventListener("buildcity_banners_updated", handleStorage);
    };
  }, [user, userRole]);

  const adminSaves = createAdminSaves({
    lists: { regions, banners },
    set: { drs: setDrs, vendors: setVendors, users: setUsers, products: setProducts, categories: setCategories, subCategories: setSubCategories, regions: setRegions, coupons: setCoupons, banners: setBanners },
    refresh: refreshAfterSave,
    markRecentEdit,
  });

  const fetchWalletSettings = useCallback(async () => {
    try {
      setLoadingWalletSettings(true);
      const res = await authFetch(`${API_BASE_URL}/api/v1/settings/wallet`);
      if (res.ok) {
        const data = await res.json();
        setWalletSettings(data);
        return data;
      }
    } catch (err) {
      console.warn("fetchWalletSettings note:", err.message);
    } finally {
      setLoadingWalletSettings(false);
    }
  }, []);

  const updateWalletSettings = async (newSettings) => {
    const { settings } = await saveToServer("PUT", "/api/v1/admin/wallet-settings", newSettings);
    setWalletSettings(settings);
    return settings;
  };

  const updateMart = async (slug, changes) => {
    const saved = await saveToServer("PATCH", `/api/v1/marts/${slug}`, changes);
    setMarts((prev) => prev.map((m) => (m.slug === slug ? saved : m)));
  };

  const fetchWalletUsers = async (search = "") => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/admin/wallet-users?search=${encodeURIComponent(search)}`);
      if (res.ok) {
        const data = await res.json();
        setWalletUsers(Array.isArray(data) ? data : []);
        return data;
      }
    } catch (err) {
      console.warn("fetchWalletUsers note:", err.message);
    }
    return [];
  };

  const adjustUserWallet = async ({ userId, amount, action, reason }) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/admin/wallet-adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, amount, action, reason }),
      });
      if (res.ok) {
        const data = await res.json();
        setWalletUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, walletBalance: data.newBalance } : u))
        );
        return data;
      } else {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to adjust wallet");
      }
    } catch (err) {
      console.error("adjustUserWallet error:", err);
      throw err;
    }
  };

    const fetchReferralNetwork = async (userId) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/admin/referral-network/${userId}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn("fetchReferralNetwork note:", err.message);
    }
    return null;
  };

  const fetchWalletHistory = async (userId) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/admin/wallet-history/${userId}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn("fetchWalletHistory note:", err.message);
    }
    return null;
  };

  // Changes the listings on screen and their stored copy
  const changeProducts = (update) => setProducts((prev) => {
    const next = update(prev);
    storeList(PRODUCTS_STORAGE_KEY, next);
    return next;
  });
  const changeMasterProducts = (update) => setMasterProducts((prev) => {
    const next = update(prev);
    storeList(MASTER_PRODUCTS_STORAGE_KEY, next);
    return next;
  });

  const addMasterProduct = async (mpData) => {
    const catName = categories.find((c) => c.id === mpData.categoryId)?.name || mpData.categoryName || "General";
    const created = await saveToServer("POST", "/api/v1/master-products", mpData);
    const row = {
      id: created.id,
      name: created.name,
      categoryId: created.categoryId,
      categoryName: created.category?.name || catName,
      subCategoryId: created.subCategoryId || mpData.subCategoryId || null,
      subCategoryName: created.subCategoryName || created.subCategory?.name || mpData.subCategoryName || "",
      brand: created.brand || "Generic",
      type: created.type || "Standard",
      grade: created.grade || "Standard Grade",
      unit: created.unit || "Unit",
      customPacks: created.customPacks || null,
      suggestedPrice: Number(created.suggestedPrice) || 0,
      imageUrl: created.imageUrl && !created.imageUrl.includes("photo-1589939705384-5185137a7f0f") ? created.imageUrl : "",
      description: created.description || null,
      addedBy: created.addedBy || "Admin",
    };
    changeMasterProducts((prev) => [row, ...prev.filter((m) => m.id !== row.id)]);
    refreshAfterSave();
    return row;
  };

  const updateMasterProduct = async (id, updates) => {
    const targetPrice = Number(updates.suggestedPrice !== undefined ? updates.suggestedPrice : updates.price);
    await saveToServer("PATCH", `/api/v1/master-products/${id}`, { ...updates, suggestedPrice: !isNaN(targetPrice) ? targetPrice : undefined });

    const priced = targetPrice > 0 ? { suggestedPrice: targetPrice } : {};
    markRecentEdit(id, { ...updates, ...priced });
    changeMasterProducts((prev) => prev.map((mp) => (mp.id === id ? { ...mp, ...updates, suggestedPrice: isNaN(targetPrice) ? mp.suggestedPrice : targetPrice } : mp)));
    changeProducts((prev) => prev.map((p) => {
      if (p.masterProductId !== id) return p;
      // Packs on screen are the vendor's own; the refresh below brings what the master changed in them.
      // The vendor's price never changes here: suggestedPrice is only a reference.
      return withTmt({ ...p, ...masterFieldsForListing(updates), ...priced }, p.id, updates.customPacks, p.tmt ? { sizeRates: p.tmt } : null);
    }));
    refreshAfterSave();
  };

  const removeMasterProduct = async (id) => {
    await saveToServer("DELETE", `/api/v1/master-products/${id}`);
    changeMasterProducts((prev) => prev.filter((mp) => mp.id !== id));
    refreshAfterSave();
  };

  const assignMasterProductToVendor = async ({ masterProductId, vendorId, vendorName, regionId, regionName, districtName, price, mrp, stockQty, customPacks, addedBy }) => {
    const matchedVendor = vendors.find((v) => v.id === vendorId || (vendorName && (v.shopName || "").toLowerCase() === vendorName.toLowerCase()));
    const regName = regionName || districtName || matchedVendor?.regionName || matchedVendor?.districtName || matchedVendor?.region?.name || "Mirzapur";
    const validUuidRegionId = (regionId && regionId.length > 10) ? regionId : (matchedVendor?.regionId && matchedVendor.regionId.length > 10) ? matchedVendor.regionId : undefined;
    const mp = masterProducts.find((m) => m.id === masterProductId);

    const created = await saveToServer("POST", "/api/v1/vendor/listings", {
      masterProductId,
      vendorId,
      vendorName,
      regionId: validUuidRegionId,
      regionName: regName,
      districtName: regName,
      price,
      mrp,
      stockQty,
      customPacks: customPacks || null,
      description: mp?.description || null,
      addedBy,
    });
    const packs = created.customPacks || null;
    const row = withTmt({
      ...created,
      vendorName: created.vendor?.shopName || vendorName || "District Vendor",
      regionName: created.regionName || regName,
      districtName: created.regionName || regName,
      price: Number(created.price),
      mrp: Number(created.mrp) || 0,
      stockQty: Number(created.stockQty),
      customPacks: Array.isArray(packs?.packs) ? packs.packs : null,
      bulkEnabled: Boolean(packs?.bulkEnabled),
      mmPricingEnabled: Boolean(packs?.mmPricingEnabled),
      mmRates: packs?.mmRates || null,
      images: (created.imageUrl || "").split(",").map((s) => s.trim()).filter(Boolean),
    }, created.id, created.masterProduct?.customPacks, packs);
    changeProducts((prev) => [row, ...prev.filter((p) => p.id !== row.id)]);
    refreshAfterSave();
  };

  // What the server saved, in the shape the screens use
  const savedListingFields = (saved) => ({
    price: Number(saved.price),
    mrp: Number(saved.mrp) || 0,
    stockQty: Number(saved.stockQty),
    approvalStatus: saved.approvalStatus,
    isActive: saved.isActive !== false,
  });
  const applySavedListing = (id, fields) => {
    markRecentEdit(id, fields);
    changeProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...fields } : p)));
    refreshAfterSave();
  };

  // updates: only what the vendor changed. Returns the saved listing.
  const updateVendorProductListing = async (id, updates) => {
    const saved = await saveToServer("PATCH", `/api/v1/vendor/listings/${id}`, updates);
    const fields = savedListingFields(saved);
    if (updates.description !== undefined) fields.description = saved.description;
    if (updates.customPacks !== undefined || updates.bulkEnabled !== undefined) {
      const packs = saved.customPacks || {};
      Object.assign(fields, { customPacks: Array.isArray(packs.packs) ? packs.packs : null, bulkEnabled: Boolean(packs.bulkEnabled), mmPricingEnabled: Boolean(packs.mmPricingEnabled), mmRates: packs.mmRates || null });
    }
    applySavedListing(id, fields);
    return saved;
  };

  // TMT and paint: the headline price follows the size rates, so the listing is resolved again from what was saved
  const saveTmtListing = async (id, { sizeRates, paintRates, stockQty, isActive }) => {
    const saved = await saveToServer("PATCH", `/api/v1/vendor/listings/${id}`, { customPacks: paintRates ? { paintRates } : { sizeRates }, stockQty, isActive });
    const { stockQty: stock, approvalStatus, isActive: active } = savedListingFields(saved);
    changeProducts((prev) => prev.map((p) => (p.id === id ? withTmt({ ...p, stockQty: stock, approvalStatus, isActive: active }, id, saved.masterProduct?.customPacks, saved.customPacks) : p)));
    refreshAfterSave();
    return saved;
  };

  // Take a listing off sale or put it back
  const setListingActive = async (id, isActive) => {
    const saved = await saveToServer("PATCH", `/api/v1/vendor/listings/${id}`, { isActive });
    applySavedListing(id, { isActive: saved.isActive !== false });
  };

  const updateListingApprovalStatus = async (id, approvalStatus) => {
    const saved = await saveToServer("PATCH", `/api/v1/vendor/listings/${id}/status`, { approvalStatus });
    applySavedListing(id, { approvalStatus: saved.approvalStatus, isActive: saved.isActive });
  };

  // customers tab me users ka agla page load karne ke liye
  const loadMoreUsers = async () => {
    if (!usersPage?.nextCursor || loadingMoreUsers) return;
    setLoadingMoreUsers(true);
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/users?limit=100&cursor=${encodeURIComponent(usersPage.nextCursor)}`);
      if (!res.ok) return;
      const data = await res.json();
      const older = Array.isArray(data?.users) ? data.users : [];
      olderUsersLoadedRef.current = true;
      setUsers((prev) => {
        const known = new Set((prev || []).map((u) => u.id));
        return [...(prev || []), ...older.filter((u) => !known.has(u.id))];
      });
      setUsersPage((prev) => ({ ...(prev || {}), nextCursor: data.nextCursor || null, hasMore: Boolean(data.hasMore) }));
    } catch (err) {
      console.warn("Load more users note:", err.message);
    } finally {
      setLoadingMoreUsers(false);
    }
  };

  // orders paginated hai isliye total platform stats server summary se lete hai (strictly delivered orders only)
  const platformSummary = ordersSummary?.revenueBasis === "delivered_orders_total" ? ordersSummary : null;
  const deliveredOrdersList = orders.filter((o) => (o.status || "").toUpperCase() === "DELIVERED");
  const stats = {
    totalRevenue: platformSummary
      ? Number(platformSummary.totalRevenue || 0)
      : deliveredOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount || o.total || o.amount) || 0), 0),
    approvedVendors: vendors.filter((v) => v.status === "APPROVED").length,
    pendingVendors: vendors.filter((v) => v.status === "PENDING").length,
    activeVendors: vendors.filter((v) => v.status === "APPROVED").length,
    activeDrs: drs.filter((d) => d.status === "ACTIVE").length,
    totalMasterProducts: masterProducts.length,
    totalListings: products.length,
    totalOrders: platformSummary ? platformSummary.totalOrders : orders.length,
  };

  const updateOrderStatus = async (orderId, newStatus) => {
    const previousStatus = orders.find((o) => o.id === orderId)?.status;
    const applyStatus = (status) => setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));

    // 1. Instant optimistic update (zero flicker, immediate UI update)
    applyStatus(newStatus);

    let res;
    try {
      res = await authFetch(`${API_BASE_URL}/api/v1/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
    } catch (err) {
      console.warn("Admin update status note:", err.message);
      if (previousStatus !== undefined) applyStatus(previousStatus);
      throw new Error(err.message || "Could not reach the server. Please try again.");
    }

    if (res.ok) {
      window.dispatchEvent(new CustomEvent("buildcity_orders_updated"));
      return;
    }

    // 2. Server refused: show the real status again and pass its reason to the screen
    const errData = await res.json().catch(() => ({}));
    if (previousStatus !== undefined) applyStatus(previousStatus);
    throw new Error(errData.error || "Failed to update order status.");
  };

  return (
    <AdminContext.Provider
      value={{
        drs,
        vendors,
        users,
        usersPage,
        loadingMoreUsers,
        loadMoreUsers,
        ordersSummary,
        orders,
        categories,
        subCategories,
        regions,
        coupons,
        masterProducts,
        products,
        productsLoading,
        catalogFailed: catalogFailures > 0,
        retryCatalog,
        storefront,
        hasScopedSync,
        openStorefront,
        stats,
        banners,
        ...adminSaves,
        addMasterProduct,
        updateMasterProduct,
        removeMasterProduct,
        assignMasterProductToVendor,
        updateVendorProductListing,
        saveTmtListing,
        setListingActive,
        updateListingApprovalStatus,
        updateOrderStatus,
        fetchCloudData,
        markRecentEdit,
        walletSettings,
        loadingWalletSettings,
        fetchWalletSettings,
        updateWalletSettings,
        marts,
        updateMart,
        walletUsers,
        fetchWalletUsers,
        adjustUserWallet,
        fetchReferralNetwork,
        fetchWalletHistory,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin() {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used within AdminProvider");
  return ctx;
}

const NO_ITEMS = [];

/**
 * useAdmin for the shop pages (home, categories, search, product, cart): always every shop's products and the
 * live coupons, also when a vendor or DR is signed in. Dashboards keep using useAdmin.
 */
export function useStorefront() {
  const admin = useAdmin();
  const { hasScopedSync, storefront, openStorefront } = admin;
  useEffect(() => {
    if (hasScopedSync) return openStorefront();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasScopedSync]);
  if (!hasScopedSync) return admin;
  return {
    ...admin,
    products: storefront?.products || NO_ITEMS,
    coupons: storefront?.coupons || NO_ITEMS,
    productsLoading: !storefront,
  };
}
