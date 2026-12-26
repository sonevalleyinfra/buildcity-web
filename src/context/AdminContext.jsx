import { districtFee } from "../utils/orderTotals";
import { createContext, useContext, useEffect, useState, useRef, useCallback } from "react";
import { useAuth } from "./AuthContext";
import { authFetch } from "../config/authFetch";
import { API_BASE_URL } from "../config/api";
import { ordersPageQuery, readOrdersPage } from "../utils/orderPagination";
import { DEFAULT_SUBCATEGORIES, inferSubCategoryName } from "../data/subcategoriesData";
import { masterFieldsForListing } from "../utils/masterEdit";
import { resolveTmt, lowestSize, unitWord, readSizeRates } from "../utils/steelPricing";

// TMT listing: attach the resolved sizes and rates, and let unit and headline price follow them (docs/rules.md section 6)
const withTmt = (item, listingId, masterCustomPacks, listingCustomPacks) => {
  const tmt = resolveTmt(masterCustomPacks, listingCustomPacks);
  if (!tmt) return item;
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

const CATS_STORAGE_KEY = "buildcity_admin_categories";
const REGS_STORAGE_KEY = "buildcity_admin_regions";
const DRS_STORAGE_KEY = "buildcity_admin_drs";
const VENDORS_STORAGE_KEY = "buildcity_admin_vendors";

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

const COUPONS_STORAGE_KEY = "buildcity_admin_coupons";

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

const BANNERS_STORAGE_KEY = "buildcity_admin_banners";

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

const USERS_STORAGE_KEY = "buildcity_admin_users";
const PRODUCTS_STORAGE_KEY = "buildcity_admin_products";
const MASTER_PRODUCTS_STORAGE_KEY = "buildcity_admin_master_products";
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
        // agar single endpoint fail hua toh alag alag individual endpoints se data mangwa lenge
        const [c, r, l, cp, m, bn] = await Promise.all([
          authFetch(`${API_BASE_URL}/api/v1/categories`).then((res) => res.json()).catch(() => []),
          authFetch(`${API_BASE_URL}/api/v1/regions`).then((res) => res.json()).catch(() => []),
          authFetch(`${API_BASE_URL}/api/v1/vendor/listings`).then((res) => res.json()).catch(() => []),
          authFetch(`${API_BASE_URL}/api/v1/coupons`).then((res) => res.json()).catch(() => []),
          authFetch(`${API_BASE_URL}/api/v1/master-products`).then((res) => res.json()).catch(() => []),
          authFetch(`${API_BASE_URL}/api/v1/banners`).then((res) => res.json()).catch(() => []),
        ]);
        catsRes = c;
        regsRes = r;
        listingsRes = l;
        couponsRes = cp;
        masterRes = m;
        bannersRes = bn;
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
        let storedCustomPacksMap = {};
        let storedMrpsMap = {};
        let storedBulkMap = {};
        let storedMmMap = {};
        let storedMmRatesMap = {};
        try {
          storedCustomPacksMap = JSON.parse(localStorage.getItem("buildcity_custom_packs") || "{}");
          storedMrpsMap = JSON.parse(localStorage.getItem("buildcity_listing_mrps") || "{}");
          storedBulkMap = JSON.parse(localStorage.getItem("buildcity_bulk_enabled") || "{}");
          storedMmMap = JSON.parse(localStorage.getItem("buildcity_mm_pricing") || "{}");
          storedMmRatesMap = JSON.parse(localStorage.getItem("buildcity_mm_rates") || "{}");
        } catch {}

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
          let parsedCp = typeof rawCp === "string" ? (() => { try { return JSON.parse(rawCp); } catch { return null; } })() : rawCp;
          const fallbackCp = storedCustomPacksMap[l.id];
          if (!parsedCp && fallbackCp) parsedCp = fallbackCp;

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

          if (storedBulkMap[l.id] !== undefined) {
            isBulkEnabled = Boolean(storedBulkMap[l.id]);
          }
          if (storedMmMap[l.id] !== undefined) {
            isMmPricingEnabled = Boolean(storedMmMap[l.id]);
          }

          let resolvedMmRates = (parsedCp && typeof parsedCp === "object" && parsedCp.mmRates) ? parsedCp.mmRates : (l.mmRates || null);
          if (storedMmRatesMap[l.id]) {
            resolvedMmRates = storedMmRatesMap[l.id];
          }

          const rawMrp = Number(l.mrp || l.masterProduct?.mrp || matchedMaster.mrp || 0);
          const fallbackMrp = Number(storedMrpsMap[l.id] || 0);
          const resolvedMrp = rawMrp > 0 ? rawMrp : (fallbackMrp > 0 ? fallbackMrp : 0);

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
      console.warn("Public catalog sync note:", e.message);
    } finally {
      if (forStorefront) setStorefront((prev) => ({ products: [], coupons: [], ...prev, ...loaded }));
      else setProductsLoading(false);
    }
  };

  const refreshStorefront = async () => {
    if (isFetchingStorefrontRef.current) return;
    isFetchingStorefrontRef.current = true;
    try {
      await fetchPublicCatalog({ forStorefront: true });
      storefrontLoadedAtRef.current = Date.now();
    } finally {
      isFetchingStorefrontRef.current = false;
    }
  };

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
            const hasChanged = prev.some((p, i) => p.id !== formattedOrders[i]?.id || p.status !== formattedOrders[i]?.status);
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
            commissionRate: Number(v.commissionRate) || 10,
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
            suggestedPrice: Number(m.suggestedPrice) || 100,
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
        let storedCustomPacksMap = {};
        let storedMrpsMap = {};
        let storedBulkMap = {};
        let storedMmMap = {};
        let storedMmRatesMap = {};
        try {
          storedCustomPacksMap = JSON.parse(localStorage.getItem("buildcity_custom_packs") || "{}");
          storedMrpsMap = JSON.parse(localStorage.getItem("buildcity_listing_mrps") || "{}");
          storedBulkMap = JSON.parse(localStorage.getItem("buildcity_bulk_enabled") || "{}");
          storedMmMap = JSON.parse(localStorage.getItem("buildcity_mm_pricing") || "{}");
          storedMmRatesMap = JSON.parse(localStorage.getItem("buildcity_mm_rates") || "{}");
        } catch {}

        const formattedListings = listingsRes.map((l) => {
          const matchedVendor = l.vendorId
            ? vendorsRes?.find((v) => String(v.id).toLowerCase() === String(l.vendorId).toLowerCase())
            : null;
          const isVendorSuspended = (matchedVendor && matchedVendor.status === "SUSPENDED") || (l.vendor && l.vendor.status === "SUSPENDED");
          const resolvedRegionName = l.vendor?.region?.name || matchedVendor?.region?.name || l.regionName || l.districtName || "Varanasi";
          const resolvedRegionId = l.vendor?.regionId || l.vendor?.region?.id || matchedVendor?.regionId || matchedVendor?.region?.id || l.regionId || "2ab0f187-d170-4432-8eef-e0ac31ed21c3";
          const isListingApproved = l.approvalStatus === "APPROVED" || !l.approvalStatus || l.approvalStatus === "";

          const rawCp = l.customPacks || l.custom_packs;
          let parsedCp = typeof rawCp === "string" ? (() => { try { return JSON.parse(rawCp); } catch { return null; } })() : rawCp;
          const fallbackCp = storedCustomPacksMap[l.id];
          if (!parsedCp && fallbackCp) parsedCp = fallbackCp;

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

          if (storedBulkMap[l.id] !== undefined) {
            isBulkEnabled = Boolean(storedBulkMap[l.id]);
          }
          if (storedMmMap[l.id] !== undefined) {
            isMmPricingEnabled = Boolean(storedMmMap[l.id]);
          }

          let resolvedMmRates = (parsedCp && typeof parsedCp === "object" && parsedCp.mmRates) ? parsedCp.mmRates : (l.mmRates || null);
          if (storedMmRatesMap[l.id]) {
            resolvedMmRates = storedMmRatesMap[l.id];
          }

          const rawMrp = Number(l.mrp || l.masterProduct?.mrp || 0);
          const fallbackMrp = Number(storedMrpsMap[l.id] || 0);
          const resolvedMrp = rawMrp > 0 ? rawMrp : (fallbackMrp > 0 ? fallbackMrp : 0);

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
            if (
              p.approvalStatus !== f.approvalStatus ||
              p.price !== f.price ||
              p.mrp !== f.mrp ||
              p.stockQty !== f.stockQty ||
              p.isActive !== f.isActive ||
              p.name !== f.name ||
              p.vendorName !== f.vendorName ||
              JSON.stringify(p.customPacks) !== JSON.stringify(f.customPacks) ||
              JSON.stringify(p.tmt) !== JSON.stringify(f.tmt)
            ) {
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
    }
  };
  fetchCloudDataRef.current = fetchCloudData;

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

  // Staff create: a non-2xx answer is thrown as { message, code } for the form (no local fallback row).
  // A customer's number is only converted after the admin/DR confirms the server's question.
  // confirmConvert: async (message) => boolean; absent means the conversion is cancelled.
  const postStaffCreate = async (path, body, confirmConvert) => {
    const send = (extra) => authFetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, ...extra }),
    });
    let res = await send({});
    if (res.ok) return res;
    let data = await res.json().catch(() => ({}));
    if (data.code === "CONVERT_CONFIRM_REQUIRED") {
      const ok = confirmConvert ? await confirmConvert(data.error) : false;
      if (!ok) {
        throw Object.assign(new Error(data.error), { code: data.code, staffError: true, cancelled: true });
      }
      res = await send({ confirmConvert: true });
      if (res.ok) return res;
      data = await res.json().catch(() => ({}));
    }
    throw await staffRequestError(res, data);
  };

  // Non-2xx staff answer -> Error carrying the server's { error, code } (shown by the calling form)
  const staffRequestError = async (res, data) => {
    const body = data || (await res.json().catch(() => ({})));
    return Object.assign(new Error(body.error || `Request failed (${res.status})`), { code: body.code, staffError: true });
  };

  const addDr = async (drData, { confirmConvert } = {}) => {
    const regionObj = regions.find((r) => r.id === drData.regionId) || {};
    const targetRegionName = regionObj.name || drData.regionName || "Varanasi";

    try {
      const res = await postStaffCreate("/api/v1/drs", {
        name: drData.name,
        phone: drData.phone.trim(),
        password: (drData.password || "").trim(),
        regionId: drData.regionId,
      }, confirmConvert);
      if (res.ok) {
        const created = await res.json();
        const formattedNewDr = {
          id: created.id,
          name: created.name,
          phone: created.phone,
          regionId: created.regionId,
          regionName: created.region?.name || targetRegionName,
          status: created.status || "ACTIVE",
          vendorCount: 0,
          productCount: 0,
          joinedOn: created.joinedOn ? created.joinedOn.split("T")[0] : new Date().toISOString().split("T")[0],
        };
        setDrs((prev) => {
          const updated = [formattedNewDr, ...prev.filter((d) => d.id !== formattedNewDr.id && d.phone !== formattedNewDr.phone)];
          try { localStorage.setItem(DRS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
          return updated;
        });
        fetchCloudData();
        return formattedNewDr;
      }
    } catch (err) {
      if (err.staffError) throw err;
      console.warn("DB DR add note:", err.message);
    }

    const fallbackDr = {
      id: "dr-" + Date.now(),
      name: drData.name,
      phone: drData.phone.trim(),
      regionId: drData.regionId,
      regionName: targetRegionName,
      status: "ACTIVE",
      vendorCount: 0,
      productCount: 0,
      joinedOn: new Date().toISOString().split("T")[0],
    };
    setDrs((prev) => {
      const updated = [fallbackDr, ...prev];
      try {
        const sanitized = updated.map(({ password, ...rest }) => rest);
        localStorage.setItem(DRS_STORAGE_KEY, JSON.stringify(sanitized));
      } catch {}
      return updated;
    });
    return fallbackDr;
  };

  const updateDr = async (id, drData) => {
    const regionObj = regions.find((r) => r.id === drData.regionId) || {};
    const newRegName = regionObj.name || drData.regionName || "General";
    markRecentEdit(id, { ...drData, regionName: newRegName });

    setDrs((prev) => {
      const updated = prev.map((d) =>
        d.id === id
          ? {
              ...d,
              name: drData.name || d.name,
              phone: drData.phone || d.phone,
              password: drData.password || d.password,
              regionId: drData.regionId || d.regionId,
              regionName: newRegName,
            }
          : d
      );
      try {
        const sanitized = updated.map(({ password, ...rest }) => rest);
        localStorage.setItem(DRS_STORAGE_KEY, JSON.stringify(sanitized));
      } catch {}
      return updated;
    });

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/drs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: drData.name,
          phone: drData.phone,
          password: drData.password ? drData.password.trim() : undefined,
          regionId: drData.regionId,
        }),
      });
      fetchCloudData();
      if (!res.ok) throw await staffRequestError(res);
    } catch (err) {
      if (err.staffError) throw err;
      console.warn("Update DR error:", err.message);
    }
  };

  const toggleDrActive = async (id) => {
    let nextStatus = "ACTIVE";
    setDrs((prev) => {
      const updated = prev.map((d) => {
        if (d.id === id) {
          nextStatus = d.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
          return { ...d, status: nextStatus };
        }
        return d;
      });
      try { localStorage.setItem(DRS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    markRecentEdit(id, { status: nextStatus });

    try {
      await authFetch(`${API_BASE_URL}/api/v1/drs/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      fetchCloudData();
    } catch {}
  };

  const removeDr = async (id) => {
    setDrs((prev) => {
      const updated = prev.filter((d) => d.id !== id);
      try { localStorage.setItem(DRS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    try {
      await authFetch(`${API_BASE_URL}/api/v1/drs/${id}`, {
        method: "DELETE",
      });
      // Success shows the server's list; a refusal reverts the optimistic removal
      fetchCloudData();
    } catch (err) {
      console.warn("Delete DR error:", err.message);
    }
  };

  const addVendor = async (vendorData, { confirmConvert } = {}) => {
    const regionObj = regions.find((r) => r.id === vendorData.regionId || r.name?.toLowerCase() === (vendorData.regionName || "").toLowerCase()) || {};
    const targetRegionName = regionObj.name || vendorData.regionName || vendorData.districtName || "Mirzapur";

    try {
      const res = await postStaffCreate("/api/v1/vendors", {
        shopName: vendorData.shopName,
        ownerName: vendorData.ownerName,
        phone: vendorData.phone,
        password: vendorData.password,
        status: vendorData.status || "APPROVED",
        regionId: vendorData.regionId,
        regionName: targetRegionName,
        districtName: targetRegionName,
        commissionRate: vendorData.commissionRate,
        addedByDr: vendorData.addedByDr,
      }, confirmConvert);
      if (res.ok) {
        const createdV = await res.json();
        const formattedNewVendor = {
          id: createdV.id,
          shopName: createdV.shopName,
          ownerName: createdV.ownerName,
          phone: createdV.phone,
          regionId: createdV.regionId,
          regionName: createdV.region?.name || targetRegionName,
          districtName: createdV.region?.name || targetRegionName,
          status: createdV.status || "APPROVED",
          commissionRate: Number(createdV.commissionRate) || 10,
          productCount: 0,
          joinedOn: createdV.joinedOn ? createdV.joinedOn.split("T")[0] : new Date().toISOString().split("T")[0],
          addedByDr: createdV.addedByDr || vendorData.addedByDr || "Admin",
        };
        setVendors((prev) => {
          const updated = [formattedNewVendor, ...prev.filter((v) => v.id !== formattedNewVendor.id && v.phone !== formattedNewVendor.phone)];
          try { localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
          return updated;
        });
        fetchCloudData();
        return formattedNewVendor;
      }
    } catch (err) {
      if (err.staffError) throw err;
      console.warn("Add vendor DB note:", err.message);
    }

    const fallbackVendor = {
      id: "v-" + Date.now(),
      shopName: vendorData.shopName,
      ownerName: vendorData.ownerName,
      phone: vendorData.phone,
      regionId: vendorData.regionId || "r1",
      regionName: targetRegionName,
      districtName: targetRegionName,
      status: "APPROVED",
      commissionRate: vendorData.commissionRate || 10,
      productCount: 0,
      joinedOn: new Date().toISOString().split("T")[0],
      addedByDr: vendorData.addedByDr || "Admin",
    };
    setVendors((prev) => {
      const updated = [fallbackVendor, ...prev];
      try { localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    return fallbackVendor;
  };

  const updateVendor = async (id, vendorData) => {
    markRecentEdit(id, vendorData);
    setVendors((prev) => {
      const updatedList = prev.map((v) =>
        v.id === id
          ? {
              ...v,
              shopName: vendorData.shopName || v.shopName,
              ownerName: vendorData.ownerName || v.ownerName,
              phone: vendorData.phone || v.phone,
              password: vendorData.password || v.password,
              commissionRate: vendorData.commissionRate !== undefined ? vendorData.commissionRate : v.commissionRate,
              status: vendorData.status || v.status,
            }
          : v
      );
      try {
        const sanitized = updatedList.map(({ password, ...rest }) => rest);
        localStorage.setItem("buildcity_admin_vendors", JSON.stringify(sanitized));
        localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(sanitized));
      } catch {}
      return updatedList;
    });

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/vendors/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: vendorData.shopName,
          ownerName: vendorData.ownerName,
          phone: vendorData.phone,
          password: vendorData.password,
          commissionRate: vendorData.commissionRate,
          status: vendorData.status,
        }),
      });

      if (res.ok) {
        const updatedApiV = await res.json();
        setVendors((prev) => {
          const freshList = prev.map((v) => (v.id === id ? { ...v, ...updatedApiV, password: vendorData.password || v.password } : v));
          try {
            const sanitized = freshList.map(({ password, ...rest }) => rest);
            localStorage.setItem("buildcity_admin_vendors", JSON.stringify(sanitized));
            localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(sanitized));
          } catch {}
          return freshList;
        });
        fetchCloudData();
      } else {
        fetchCloudData();
        throw await staffRequestError(res);
      }
    } catch (err) {
      if (err.staffError) throw err;
      console.warn("Update vendor error:", err.message);
    }
  };

  const setVendorStatus = async (id, status) => {
    markRecentEdit(id, { status });
    const isSusp = status === "SUSPENDED";

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/vendors/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (res.ok) {
        // backend me update hone ke baad local state aur storage ko sync kar rahe hai
        setVendors((prev) => {
          const updated = prev.map((v) => (v.id === id ? { ...v, status } : v));
          try {
            localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        });

        setProducts((prev) => {
          const targetVendor = vendors.find((v) => v.id === id);
          const targetShop = (targetVendor?.shopName || "").toLowerCase().trim();

          const updated = prev.map((p) => {
            const pShop = (p.vendorName || "").toLowerCase().trim();
            if (p.vendorId === id || (pShop && targetShop && pShop === targetShop)) {
              return { ...p, isVendorSuspended: isSusp, isActive: !isSusp };
            }
            return p;
          });
          try {
            localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        });
      } else {
        fetchCloudData();
      }
    } catch (err) {
      console.warn("Set vendor status error:", err.message);
    }
  };

  const removeVendor = async (id) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/vendors/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setVendors((prev) => {
          const updated = prev.filter((v) => v.id !== id);
          try {
            localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        await fetchCloudData();
        return { success: true };
      } else {
        const errData = await res.json().catch(() => ({}));
        console.warn("Delete vendor warning:", errData);
        await fetchCloudData();
        throw new Error(errData.error || "Failed to delete vendor from database");
      }
    } catch (err) {
      console.warn("Delete vendor network error:", err.message);
      await fetchCloudData();
      throw err;
    }
  };

  const removeCustomer = async (id) => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/users/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setUsers((prev) => {
          const updated = prev.filter((u) => u.id !== id && u.phone !== id);
          try {
            localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        });
        await fetchCloudData();
        return { success: true };
      } else {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to delete customer from database");
      }
    } catch (err) {
      console.warn("Delete customer error:", err.message);
      await fetchCloudData();
      throw err;
    }
  };

  const addCategory = async (categoryData) => {
    const newCat = {
      id: "c-" + Date.now(),
      name: categoryData.name,
      productCount: 0,
      isActive: true,
    };

    setCategories((prev) => {
      const updated = [newCat, ...prev];
      localStorage.setItem(CATS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_categories_updated"));
      return updated;
    });

    try {
      await authFetch(`${API_BASE_URL}/api/v1/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(categoryData),
      });
      fetchCloudData();
    } catch {}

    return newCat;
  };

  const updateCategory = async (id, updates) => {
    markRecentEdit(id, updates);
    setCategories((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, ...updates } : c));
      localStorage.setItem(CATS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_categories_updated"));
      return updated;
    });
    try {
      await authFetch(`${API_BASE_URL}/api/v1/categories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
    } catch (err) {
      console.warn("Update category note:", err.message);
    }
  };

  const removeCategory = async (catTarget) => {
    const catId = typeof catTarget === "object" ? catTarget.id : catTarget;
    const catName = typeof catTarget === "object" ? catTarget.name : null;

    setCategories((prev) => {
      const updated = prev.filter((c) => {
        if (catId && c.id === catId) return false;
        if (catName && c.name.toLowerCase().trim() === catName.toLowerCase().trim()) return false;
        return true;
      });
      localStorage.setItem(CATS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_categories_updated"));
      return updated;
    });

    try {
      const targetParam = catId || catName;
      if (targetParam) {
        await authFetch(`${API_BASE_URL}/api/v1/categories/${encodeURIComponent(targetParam)}`, {
          method: "DELETE",
        });
      }
    } catch (err) {
      console.warn("Delete category note:", err.message);
    }
  };

  const toggleCategoryActive = (catTarget) => {
    const catId = typeof catTarget === "object" ? catTarget.id : catTarget;
    const catName = typeof catTarget === "object" ? catTarget.name : null;

    let nextState = true;
    setCategories((prev) => {
      const target = prev.find((c) => (catId && c.id === catId) || (catName && c.name.toLowerCase().trim() === catName.toLowerCase().trim()));
      nextState = target ? (target.isActive === false ? true : false) : true;
      const updated = prev.map((c) => {
        if ((catId && c.id === catId) || (catName && c.name.toLowerCase().trim() === catName.toLowerCase().trim())) {
          return { ...c, isActive: nextState };
        }
        return c;
      });
      localStorage.setItem(CATS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_categories_updated"));
      return updated;
    });

    if (catId) markRecentEdit(catId, { isActive: nextState });
    if (catName) markRecentEdit(catName, { isActive: nextState });

    const targetParam = catId || catName;
    if (targetParam) {
      authFetch(`${API_BASE_URL}/api/v1/categories/${encodeURIComponent(targetParam)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextState }),
      }).catch((err) => console.warn("Toggle category DB note:", err.message));
    }
  };

  const addSubCategory = async ({ categoryId, name }) => {
    const trimmed = (name || "").trim();
    if (!categoryId || !trimmed) return null;
    const parentCat = categories.find((c) => c.id === categoryId);
    const localItem = {
      id: `sub-${categoryId}-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name: trimmed,
      categoryId,
      categoryName: parentCat?.name || "",
      isActive: true,
    };

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/subcategories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId, name: trimmed }),
      });
      if (res.ok) {
        const created = await res.json();
        const finalItem = { ...localItem, ...created, categoryName: created.categoryName || parentCat?.name || "" };
        setSubCategories((prev) => {
          const exists = prev.some(
            (s) => s.categoryId === finalItem.categoryId && s.name.toLowerCase() === finalItem.name.toLowerCase()
          );
          return exists ? prev : [...prev, finalItem];
        });
        return finalItem;
      }
    } catch (err) {
      console.warn("Add subcategory DB note:", err.message);
    }

    setSubCategories((prev) => {
      const exists = prev.some(
        (s) => s.categoryId === categoryId && s.name.toLowerCase() === trimmed.toLowerCase()
      );
      return exists ? prev : [...prev, localItem];
    });
    return localItem;
  };

  const removeSubCategory = async (subCatId) => {
    if (!subCatId) return;
    setSubCategories((prev) => prev.filter((s) => s.id !== subCatId));
    setMasterProducts((prev) =>
      prev.map((mp) => (mp.subCategoryId === subCatId ? { ...mp, subCategoryId: null, subCategoryName: "" } : mp))
    );
    setProducts((prev) =>
      prev.map((p) => (p.subCategoryId === subCatId ? { ...p, subCategoryId: null, subCategoryName: "" } : p))
    );
    try {
      await authFetch(`${API_BASE_URL}/api/v1/subcategories/${encodeURIComponent(subCatId)}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.warn("Delete subcategory DB note:", err.message);
    }
  };

  const backfillSubCategories = async () => {
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/subcategories/backfill`, {
        method: "POST",
      });
      if (res.ok) {
        const summary = await res.json();
        fetchCloudData();
        return summary;
      }
    } catch (err) {
      console.warn("Backfill subcategories DB note:", err.message);
    }
    return null;
  };

  const addRegion = async (regionData) => {
    const payload = {
      name: regionData.name,
      state: regionData.state || "Uttar Pradesh",
      baseDeliveryCharge: districtFee(regionData),
      isActive: true,
    };

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/regions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const savedDbReg = await res.json();
        setRegions((prev) => {
          const filtered = prev.filter((r) => r.name.toLowerCase().trim() !== payload.name.toLowerCase().trim());
          const updated = [savedDbReg, ...filtered];
          localStorage.setItem(REGS_STORAGE_KEY, JSON.stringify(updated));
          localStorage.setItem("buildcity_all_regions", JSON.stringify(updated));
          window.dispatchEvent(new Event("buildcity_regions_updated"));
          return updated;
        });
        return savedDbReg;
      }
    } catch (err) {
      console.warn("DB Region save note:", err.message);
    }

    const fallbackReg = {
      id: "r-" + Date.now(),
      ...payload,
    };

    setRegions((prev) => {
      const filtered = prev.filter((r) => r.name.toLowerCase().trim() !== payload.name.toLowerCase().trim());
      const updated = [fallbackReg, ...filtered];
      localStorage.setItem(REGS_STORAGE_KEY, JSON.stringify(updated));
      localStorage.setItem("buildcity_all_regions", JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_regions_updated"));
      return updated;
    });

    return fallbackReg;
  };

  const updateRegion = async (id, updates) => {
    markRecentEdit(id, updates);
    setRegions((prev) => {
      const updated = prev.map((r) => (r.id === id ? { ...r, ...updates } : r));
      localStorage.setItem(REGS_STORAGE_KEY, JSON.stringify(updated));
      localStorage.setItem("buildcity_all_regions", JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_regions_updated"));
      return updated;
    });
    try {
      await authFetch(`${API_BASE_URL}/api/v1/regions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
    } catch (err) {
      console.warn("Update region note:", err.message);
    }
  };

  const removeRegion = async (regTarget) => {
    const regId = typeof regTarget === "object" ? regTarget.id : regTarget;
    const regName = typeof regTarget === "object" ? regTarget.name : null;

    setRegions((prev) => {
      const updated = prev.filter((r) => {
        if (regId && r.id === regId) return false;
        if (regName && r.name.toLowerCase().trim() === regName.toLowerCase().trim()) return false;
        return true;
      });
      localStorage.setItem(REGS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_regions_updated"));
      return updated;
    });

    try {
      if (regId) {
        await authFetch(`${API_BASE_URL}/api/v1/regions/${regId}`, {
          method: "DELETE",
        });
      }
    } catch (err) {
      console.warn("Delete region note:", err.message);
    }
  };

  const toggleRegionActive = (regTarget) => {
    const regId = typeof regTarget === "object" ? regTarget.id : regTarget;
    const regName = typeof regTarget === "object" ? regTarget.name : null;

    let nextState = true;
    setRegions((prev) => {
      const target = prev.find((r) => (regId && r.id === regId) || (regName && r.name.toLowerCase().trim() === regName.toLowerCase().trim()));
      nextState = target ? (target.isActive === false ? true : false) : true;
      const updated = prev.map((r) => {
        if ((regId && r.id === regId) || (regName && r.name.toLowerCase().trim() === regName.toLowerCase().trim())) {
          return { ...r, isActive: nextState };
        }
        return r;
      });
      localStorage.setItem(REGS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_regions_updated"));
      return updated;
    });

    if (regId) markRecentEdit(regId, { isActive: nextState });
    if (regName) markRecentEdit(regName, { isActive: nextState });

    const targetParam = regId || regName;
    if (targetParam) {
      authFetch(`${API_BASE_URL}/api/v1/regions/${encodeURIComponent(targetParam)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextState }),
      }).catch((err) => console.warn("Toggle region DB note:", err.message));
    }
  };

  const addCoupon = async (couponData) => {
    const cleanCode = (couponData.code || "").trim().toUpperCase();
    const payload = {
      code: cleanCode,
      title: couponData.title ? couponData.title.trim() : `Flat ₹${couponData.discountAmount || 100} OFF`,
      discountAmount: Number(couponData.discountAmount) || 100,
      minOrder: Number(couponData.minOrder) || 1000,
      expiryDate: couponData.expiryDate || "2026-12-31",
      desc: couponData.desc || `Valid on orders above ₹${couponData.minOrder || 1000}`,
      isActive: couponData.isActive !== false,
    };

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/coupons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const savedDbCp = await res.json();
        setCoupons((prev) => {
          const filtered = prev.filter((c) => c.code !== cleanCode);
          const updated = [savedDbCp, ...filtered];
          localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
          window.dispatchEvent(new Event("buildcity_coupons_updated"));
          return updated;
        });
        return savedDbCp;
      }
    } catch (err) {
      console.warn("DB Coupon save note:", err.message);
    }

    const fallbackCp = {
      id: "cp-" + Date.now(),
      ...payload,
    };

    setCoupons((prev) => {
      const filtered = prev.filter((c) => c.code !== cleanCode);
      const updated = [fallbackCp, ...filtered];
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_coupons_updated"));
      return updated;
    });

    return fallbackCp;
  };

  const updateCoupon = async (id, updates) => {
    markRecentEdit(id, updates);
    if (updates.code) markRecentEdit(updates.code, updates);
    setCoupons((prev) => {
      const updated = prev.map((c) => (c.id === id || c.code === id ? { ...c, ...updates } : c));
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_coupons_updated"));
      return updated;
    });
    try {
      await authFetch(`${API_BASE_URL}/api/v1/coupons/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
    } catch (err) {
      console.warn("Update coupon note:", err.message);
    }
  };

  const toggleCouponActive = (target) => {
    const cpId = typeof target === "object" ? target.id : target;
    const cpCode = typeof target === "object" ? target.code : null;

    let nextState = true;
    setCoupons((prev) => {
      const item = prev.find((c) => (cpId && c.id === cpId) || (cpCode && c.code === cpCode));
      nextState = item ? (item.isActive === false ? true : false) : true;
      const updated = prev.map((c) => {
        if ((cpId && c.id === cpId) || (cpCode && c.code === cpCode)) {
          return { ...c, isActive: nextState };
        }
        return c;
      });
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_coupons_updated"));
      return updated;
    });

    if (cpId) markRecentEdit(cpId, { isActive: nextState });
    if (cpCode) markRecentEdit(cpCode, { isActive: nextState });

    const param = cpId || cpCode;
    if (param) {
      authFetch(`${API_BASE_URL}/api/v1/coupons/${encodeURIComponent(param)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextState }),
      }).catch(() => {});
    }
  };

  const removeCoupon = async (target) => {
    const cpId = typeof target === "object" ? target.id : target;
    const cpCode = typeof target === "object" ? target.code : null;

    setCoupons((prev) => {
      const updated = prev.filter((c) => {
        if (cpId && c.id === cpId) return false;
        if (cpCode && c.code === cpCode) return false;
        return true;
      });
      localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_coupons_updated"));
      return updated;
    });

    const param = cpId || cpCode;
    if (param) {
      try {
        await authFetch(`${API_BASE_URL}/api/v1/coupons/${encodeURIComponent(param)}`, {
          method: "DELETE",
        });
      } catch {}
    }
  };

  const setBannerPosition = async (id, newPosition) => {
    const targetPos = Math.max(1, parseInt(newPosition, 10) || 1);
    let finalUpdated = [];

    setBanners((prev) => {
      const sorted = [...prev].sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
      const currentIdx = sorted.findIndex((b) => b.id === id);
      if (currentIdx === -1) return prev;

      const targetIdx = Math.max(0, Math.min(sorted.length - 1, targetPos - 1));
      if (currentIdx === targetIdx) return prev;

      const [moved] = sorted.splice(currentIdx, 1);
      sorted.splice(targetIdx, 0, moved);

      finalUpdated = sorted.map((b, idx) => ({
        ...b,
        displayOrder: idx + 1,
      }));

      try {
        localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(finalUpdated));
        window.dispatchEvent(new Event("buildcity_banners_updated"));
      } catch {}

      return finalUpdated;
    });

    if (finalUpdated.length > 0) {
      for (const b of finalUpdated) {
        recentEditsRef.current.set(String(b.id), { updates: { displayOrder: b.displayOrder }, timestamp: Date.now() });
        authFetch(`${API_BASE_URL}/api/v1/banners/${encodeURIComponent(b.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayOrder: b.displayOrder }),
        }).catch((e) => console.warn("Sync banner position note:", e.message));
      }
    }
  };

  const addBanner = async (bannerData) => {
    if (!bannerData || !bannerData.imageUrl) throw new Error("Image URL is required");

    const desiredOrder = Math.max(1, Number(bannerData.displayOrder) || (banners.length + 1));

    const payload = {
      tag: bannerData.tag || "BUILD YOUR DREAM SPACE",
      title: bannerData.title || "Quality Products. Best Prices.",
      imageUrl: bannerData.imageUrl.trim(),
      targetUrl: bannerData.targetUrl || "/categories",
      isActive: bannerData.isActive !== false,
      displayOrder: desiredOrder,
    };

    let saved = null;
    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/banners`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        saved = await res.json();
      }
    } catch (err) {
      console.warn("DB Banner save note:", err.message);
    }

    if (!saved) {
      saved = {
        id: "b-" + Date.now(),
        ...payload,
        createdAt: new Date().toISOString(),
      };
    }

    let finalUpdated = [];
    setBanners((prev) => {
      const filtered = prev.filter((b) => b.id !== saved.id).sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
      const targetIdx = Math.max(0, Math.min(filtered.length, desiredOrder - 1));
      filtered.splice(targetIdx, 0, saved);

      finalUpdated = filtered.map((b, idx) => ({ ...b, displayOrder: idx + 1 }));
      try {
        localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(finalUpdated));
        window.dispatchEvent(new Event("buildcity_banners_updated"));
      } catch {}
      return finalUpdated;
    });

    if (finalUpdated.length > 0) {
      for (const b of finalUpdated) {
        if (b.id !== saved.id) {
          recentEditsRef.current.set(String(b.id), { updates: { displayOrder: b.displayOrder }, timestamp: Date.now() });
          authFetch(`${API_BASE_URL}/api/v1/banners/${encodeURIComponent(b.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ displayOrder: b.displayOrder }),
          }).catch(() => {});
        }
      }
    }

    return saved;
  };

  const updateBanner = async (id, updates) => {
    recentEditsRef.current.set(String(id), { updates, timestamp: Date.now() });

    if (updates.displayOrder !== undefined && Number(updates.displayOrder) > 0) {
      await setBannerPosition(id, Number(updates.displayOrder));
    }

    setBanners((prev) => {
      const updated = prev.map((b) => (b.id === id ? { ...b, ...updates } : b));
      try {
        localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(updated));
        window.dispatchEvent(new Event("buildcity_banners_updated"));
      } catch {}
      return updated;
    });

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/banners/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        const saved = await res.json();
        setBanners((prev) => {
          const updated = prev.map((b) => (b.id === saved.id ? { ...b, ...saved } : b));
          try {
            localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(updated));
          } catch {}
          return updated;
        });
      }
    } catch (err) {
      console.warn("Update banner note:", err.message);
    }
  };

  const toggleBannerActive = async (id) => {
    let nextState = true;
    setBanners((prev) => {
      const item = prev.find((b) => b.id === id);
      nextState = item ? (item.isActive === false ? true : false) : true;
      recentEditsRef.current.set(String(id), { updates: { isActive: nextState }, timestamp: Date.now() });
      const updated = prev.map((b) => (b.id === id ? { ...b, isActive: nextState } : b));
      localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("buildcity_banners_updated"));
      return updated;
    });

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/banners/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextState }),
      });
      if (res.ok) {
        const saved = await res.json();
        setBanners((prev) => {
          const updated = prev.map((b) => (b.id === saved.id ? { ...b, ...saved } : b));
          localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(updated));
          return updated;
        });
      }
    } catch (err) {
      console.warn("Toggle banner DB sync note:", err.message);
    }
  };

  const removeBanner = async (id) => {
    recentEditsRef.current.delete(String(id));
    setBanners((prev) => {
      const remaining = prev
        .filter((b) => b.id !== id)
        .sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0))
        .map((b, idx) => ({ ...b, displayOrder: idx + 1 }));
      localStorage.setItem(BANNERS_STORAGE_KEY, JSON.stringify(remaining));
      window.dispatchEvent(new Event("buildcity_banners_updated"));
      return remaining;
    });

    try {
      await authFetch(`${API_BASE_URL}/api/v1/banners/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    } catch (err) {
      console.warn("Delete banner note:", err.message);
    }
  };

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
    try {
      setWalletSettings((prev) => ({ ...prev, ...newSettings }));
      const res = await authFetch(`${API_BASE_URL}/api/v1/admin/wallet-settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newSettings),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setWalletSettings(data.settings);
          return data.settings;
        }
      }
    } catch (err) {
      console.error("updateWalletSettings error:", err);
      throw err;
    }
  };

  const updateMart = async (slug, changes) => {
    const res = await authFetch(`${API_BASE_URL}/api/v1/marts/${slug}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(data?.error || "Please try again.");
    setMarts((prev) => prev.map((m) => (m.slug === slug ? data : m)));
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

  const readServerError = async (res, fallback) => {
    const data = await res.json().catch(() => null);
    return data?.error || data?.message || `${fallback} (${res.status})`;
  };

  const addMasterProduct = async (mpData) => {
    const catObj = categories.find((c) => c.id === mpData.categoryId) || {};
    const catName = catObj.name || mpData.categoryName || "General";

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/master-products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mpData),
      });
      if (res.ok) {
        const created = await res.json();
        const formattedNewMp = {
          id: created.id,
          name: created.name,
          categoryId: created.categoryId,
          categoryName: created.category?.name || catName,
          subCategoryId: created.subCategoryId || mpData.subCategoryId || null,
          subCategoryName: created.subCategoryName || created.subCategory?.name || mpData.subCategoryName || "",
          brand: created.brand || mpData.brand || "Generic",
          type: created.type || mpData.type || "Standard",
          grade: created.grade || mpData.grade || "Standard Grade",
          unit: created.unit || mpData.unit || "Unit",
          customPacks: created.customPacks || mpData.customPacks || null,
          suggestedPrice: Number(created.suggestedPrice) || Number(mpData.suggestedPrice) || 100,
          imageUrl: (created.imageUrl && !created.imageUrl.includes("photo-1589939705384-5185137a7f0f")) || (mpData.imageUrl && !mpData.imageUrl.includes("photo-1589939705384-5185137a7f0f")) || "",
          description: created.description !== undefined ? created.description : (mpData.description || null),
          addedBy: created.addedBy || mpData.addedBy || "Admin",
        };
        setMasterProducts((prev) => {
          const updated = [formattedNewMp, ...prev.filter((m) => m.id !== formattedNewMp.id)];
          try { localStorage.setItem(MASTER_PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
          return updated;
        });
        fetchCloudData();
        return formattedNewMp;
      }
      throw new Error(await readServerError(res, "Failed to add master product"));
    } catch (err) {
      console.warn("DB Master product add note:", err.message);
      throw err;
    }
  };

  const updateMasterProduct = async (id, updates) => {
    const targetPrice = Number(updates.suggestedPrice !== undefined ? updates.suggestedPrice : updates.price);
    // Snapshots so a rejected edit can be rolled back
    const prevMasterProducts = masterProducts;
    const prevProducts = products;
    const prevRecentEdit = recentEditsRef.current.get(String(id));
    const readStored = (key) => {
      try { return localStorage.getItem(key); } catch { return null; }
    };
    const prevStoredMasterProducts = readStored(MASTER_PRODUCTS_STORAGE_KEY);
    const prevStoredProducts = readStored(PRODUCTS_STORAGE_KEY);
    const rollback = () => {
      setMasterProducts(prevMasterProducts);
      setProducts(prevProducts);
      if (prevRecentEdit) recentEditsRef.current.set(String(id), prevRecentEdit);
      else recentEditsRef.current.delete(String(id));
      try {
        if (prevStoredMasterProducts === null) localStorage.removeItem(MASTER_PRODUCTS_STORAGE_KEY);
        else localStorage.setItem(MASTER_PRODUCTS_STORAGE_KEY, prevStoredMasterProducts);
        if (prevStoredProducts === null) localStorage.removeItem(PRODUCTS_STORAGE_KEY);
        else localStorage.setItem(PRODUCTS_STORAGE_KEY, prevStoredProducts);
      } catch {}
    };

    markRecentEdit(id, {
      ...updates,
      suggestedPrice: !isNaN(targetPrice) && targetPrice > 0 ? targetPrice : updates.suggestedPrice,
    });

    setMasterProducts((prev) => {
      const updated = prev.map((mp) => (mp.id === id ? { ...mp, ...updates, suggestedPrice: !isNaN(targetPrice) && targetPrice > 0 ? targetPrice : mp.suggestedPrice } : mp));
      try { localStorage.setItem(MASTER_PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });

    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (p.masterProductId === id || p.id === id) {
          let mergedCp = updates.customPacks !== undefined ? updates.customPacks : p.customPacks;
          if (
            updates.customPacks !== undefined &&
            p.customPacks &&
            typeof p.customPacks === "object" &&
            !Array.isArray(p.customPacks) &&
            typeof updates.customPacks === "object" &&
            !Array.isArray(updates.customPacks)
          ) {
            mergedCp = { ...p.customPacks, ...updates.customPacks };
          }
          const item = {
            ...p,
            ...masterFieldsForListing(updates),
            ...(updates.customPacks !== undefined ? { customPacks: mergedCp } : {}),
            // NOTE: Master product edit only updates suggestedPrice reference; vendors retain their individual selling prices (p.price)
            ...(!isNaN(targetPrice) && targetPrice > 0 ? { suggestedPrice: targetPrice } : {}),
          };
          return withTmt(item, p.id, updates.customPacks, p.tmt ? { sizeRates: p.tmt } : null);
        }
        return p;
      });
      try { localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/master-products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...updates,
          suggestedPrice: !isNaN(targetPrice) ? targetPrice : undefined,
        }),
      });

      if (!res.ok) {
        throw new Error(await readServerError(res, "Failed to update master product"));
      }
      fetchCloudData();
    } catch (err) {
      console.warn("Update master product error:", err.message);
      rollback();
      throw err;
    }
  };

  const removeMasterProduct = async (id) => {
    setMasterProducts((prev) => {
      const updated = prev.filter((mp) => mp.id !== id);
      try { localStorage.setItem(MASTER_PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    setProducts((prev) => {
      const updated = prev.filter((p) => p.masterProductId !== id && p.id !== id);
      try { localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    try {
      await authFetch(`${API_BASE_URL}/api/v1/master-products/${id}`, {
        method: "DELETE",
      });
      fetchCloudData();
    } catch (err) {
      console.warn("Delete master product error:", err.message);
    }
  };

  const assignMasterProductToVendor = async ({ masterProductId, vendorId, vendorName, regionId, regionName, districtName, price, mrp, stockQty, customPacks, addedBy }) => {
    const matchedVendor = vendors.find((v) => v.id === vendorId || (vendorName && (v.shopName || "").toLowerCase() === vendorName.toLowerCase()));
    const regName = regionName || districtName || matchedVendor?.regionName || matchedVendor?.districtName || matchedVendor?.region?.name || "Mirzapur";
    const validUuidRegionId = (regionId && regionId.length > 10) ? regionId : (matchedVendor?.regionId && matchedVendor.regionId.length > 10) ? matchedVendor.regionId : undefined;
    const mp = masterProducts.find((m) => m.id === masterProductId);

    const tempId = "temp-" + Date.now();
    const tmtSetup = readSizeRates(mp?.customPacks);
    const optimisticListing = withTmt({
      id: tempId,
      masterProductId: masterProductId || mp?.id,
      name: mp ? mp.name : "Construction Material Product",
      categoryId: mp ? mp.categoryId : "c1",
      categoryName: mp ? mp.categoryName : "General",
      brand: mp ? mp.brand : "Generic",
      type: mp ? mp.type : "Standard",
      grade: mp ? mp.grade : "Standard Grade",
      unit: mp ? mp.unit : "Unit",
      description: mp?.description || null,
      vendorId: vendorId || ("v-" + Date.now()),
      vendorName: vendorName || "District Vendor",
      regionId: regionId || "r1",
      regionName: regName,
      districtName: regName,
      mrp: Number(mrp) || Number(mp?.mrp) || 0,
      price: Number(price) || (mp ? mp.suggestedPrice : 100),
      stockQty: Number(stockQty) || 100,
      customPacks: customPacks || null,
      imageUrl: (mp?.imageUrl && !mp.imageUrl.includes("photo-1589939705384-5185137a7f0f")) ? mp.imageUrl : "",
      isActive: (addedBy === "Admin" || addedBy === "DR") ? true : false,
      approvalStatus: (addedBy === "Admin" || addedBy === "DR") ? "APPROVED" : "PENDING_REVIEW",
      addedBy: addedBy || "Vendor",
    }, tempId, tmtSetup ? mp.customPacks : null, customPacks);

    // screen par bina ruke turant change dikhane ke liye optimistic update kiya hai
    setProducts((prev) => [optimisticListing, ...prev]);

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/vendor/listings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
          approvalStatus: optimisticListing.approvalStatus,
          isActive: optimisticListing.isActive,
        }),
      });
      if (res.ok) {
        const createdItem = await res.json().catch(() => null);
        if (createdItem && createdItem.id) {
          const resolvedItem = withTmt({
            ...optimisticListing,
            ...createdItem,
            id: createdItem.id,
            imageUrl: createdItem.imageUrl || mp?.imageUrl || optimisticListing.imageUrl,
            isActive: createdItem.isActive !== undefined ? createdItem.isActive : optimisticListing.isActive,
            approvalStatus: createdItem.approvalStatus || optimisticListing.approvalStatus,
            mrp: Number(createdItem.mrp || mrp || optimisticListing.mrp),
            price: Number(createdItem.price || price),
            stockQty: Number(createdItem.stockQty !== undefined ? createdItem.stockQty : stockQty),
            customPacks: createdItem.customPacks || createdItem.custom_packs || customPacks || null,
          }, createdItem.id, tmtSetup ? mp.customPacks : null, createdItem.customPacks || customPacks);
          setProducts((prev) => {
            const updated = prev.map((p) => (p.id === tempId ? resolvedItem : p));
            try { localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
            return updated;
          });
        }
      } else {
        throw new Error(await readServerError(res, "Failed to add listing"));
      }
    } catch (err) {
      console.warn("Assign master product error:", err.message);
      setProducts((prev) => prev.filter((p) => p.id !== tempId));
      throw err;
    }
  };

  const updateVendorProductListing = async (id, updates) => {
    markRecentEdit(id, updates);

    // Vendor ke custom packs aur mrp ko local storage map me turant persist karte hai
    try {
      const storedPacks = JSON.parse(localStorage.getItem("buildcity_custom_packs") || "{}");
      if (updates.customPacks !== undefined) {
        if (updates.customPacks === null) {
          delete storedPacks[id];
        } else {
          storedPacks[id] = updates.customPacks;
        }
      }
      localStorage.setItem("buildcity_custom_packs", JSON.stringify(storedPacks));
    } catch {}

    try {
      if (updates.bulkEnabled !== undefined) {
        const storedBulk = JSON.parse(localStorage.getItem("buildcity_bulk_enabled") || "{}");
        storedBulk[id] = Boolean(updates.bulkEnabled);
        localStorage.setItem("buildcity_bulk_enabled", JSON.stringify(storedBulk));
      }
    } catch {}

    try {
      if (updates.mmPricingEnabled !== undefined) {
        const storedMm = JSON.parse(localStorage.getItem("buildcity_mm_pricing") || "{}");
        storedMm[id] = Boolean(updates.mmPricingEnabled);
        localStorage.setItem("buildcity_mm_pricing", JSON.stringify(storedMm));
      }
    } catch {}

    try {
      if (updates.mmRates !== undefined) {
        const storedMmRates = JSON.parse(localStorage.getItem("buildcity_mm_rates") || "{}");
        storedMmRates[id] = updates.mmRates;
        localStorage.setItem("buildcity_mm_rates", JSON.stringify(storedMmRates));
      }
    } catch {}

    try {
      const storedMrps = JSON.parse(localStorage.getItem("buildcity_listing_mrps") || "{}");
      if (updates.mrp && Number(updates.mrp) > 0) {
        storedMrps[id] = Number(updates.mrp);
        localStorage.setItem("buildcity_listing_mrps", JSON.stringify(storedMrps));
      }
    } catch {}

    setProducts((prev) => {
      const updated = prev.map((p) => (p.id === id ? { ...p, ...updates } : p));
      try { localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });

    // Customer page aur other tabs ko turant live update karne ke liye event bhej rahe hai
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("buildcity_products_updated", { detail: { id, updates } }));
    }

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/vendor/listings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        fetchCloudData();
      }
    } catch (err) {
      console.warn("Live listing price update note:", err.message);
    }
  };

  // TMT rates decide what customers are charged, so nothing changes on screen until the server has accepted them
  const saveTmtListing = async (id, { sizeRates, stockQty, isActive }) => {
    const res = await authFetch(`${API_BASE_URL}/api/v1/vendor/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customPacks: { sizeRates }, stockQty, isActive }),
    });
    if (!res.ok) throw new Error(await readServerError(res, "Failed to save the rates"));
    const saved = await res.json();
    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (p.id !== id) return p;
        return withTmt({ ...p, stockQty: Number(saved.stockQty), isActive: saved.isActive !== false }, id, saved.masterProduct?.customPacks, saved.customPacks);
      });
      try { localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    fetchCloudData();
  };

  // Take a listing off sale or put it back. Nothing changes on screen until the server has saved it.
  const setListingActive = async (id, isActive) => {
    const res = await authFetch(`${API_BASE_URL}/api/v1/vendor/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    if (!res.ok) throw new Error(await readServerError(res, "Failed to update the product"));
    const saved = { isActive: (await res.json()).isActive !== false };
    markRecentEdit(id, saved);
    setProducts((prev) => {
      const updated = prev.map((p) => (p.id === id ? { ...p, ...saved } : p));
      try { localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    fetchCloudData();
  };

  const removeVendorProductListing = (id) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const updateListingApprovalStatus = async (id, approvalStatus) => {
    markRecentEdit(id, { approvalStatus, isActive: approvalStatus === "APPROVED" });
    // targeted item ke liye turant optimistic update kar rahe hai
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, approvalStatus, isActive: approvalStatus === "APPROVED" } : p))
    );

    try {
      const res = await authFetch(`${API_BASE_URL}/api/v1/vendor/listings/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalStatus }),
      });

      if (res.ok) {
        const updatedItem = await res.json().catch(() => null);
        if (updatedItem) {
          setProducts((prev) =>
            prev.map((p) =>
              p.id === id || (updatedItem.id && p.id === updatedItem.id)
                ? {
                    ...p,
                    approvalStatus: updatedItem.approvalStatus || approvalStatus,
                    isActive: updatedItem.isActive !== undefined ? updatedItem.isActive : (approvalStatus === "APPROVED"),
                  }
                : p
            )
          );
        }
      }
    } catch (err) {
      console.warn("Live status update note:", err.message);
    }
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
        storefront,
        hasScopedSync,
        openStorefront,
        stats,
        addDr,
        updateDr,
        removeDr,
        toggleDrActive,
        addVendor,
        updateVendor,
        setVendorStatus,
        removeVendor,
        removeCustomer,
        addCategory,
        updateCategory,
        removeCategory,
        toggleCategoryActive,
        addSubCategory,
        removeSubCategory,
        backfillSubCategories,
        addRegion,
        updateRegion,
        removeRegion,
        toggleRegionActive,
        addCoupon,
        updateCoupon,
        toggleCouponActive,
        removeCoupon,
        banners,
        addBanner,
        updateBanner,
        toggleBannerActive,
        removeBanner,
        setBannerPosition,
        addMasterProduct,
        updateMasterProduct,
        removeMasterProduct,
        assignMasterProductToVendor,
        updateVendorProductListing,
        saveTmtListing,
        setListingActive,
        removeVendorProductListing,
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
