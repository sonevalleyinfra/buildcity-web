// Everything the admin saves for reps, shops, customers, categories, districts, coupons and banners.
// Each function waits for the server and changes the screen only with what was saved. On failure it throws an
// Error with a message to show, and nothing has changed.
import { saveToServer } from "../config/saveToServer";
import { districtFee } from "../utils/orderTotals";

export const STORAGE_KEYS = {
  categories: "buildcity_admin_categories",
  regions: "buildcity_admin_regions",
  drs: "buildcity_admin_drs",
  vendors: "buildcity_admin_vendors",
  coupons: "buildcity_admin_coupons",
  banners: "buildcity_admin_banners",
  products: "buildcity_admin_products",
  masterProducts: "buildcity_admin_master_products",
};

export const storeList = (key, list) => {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch {}
};

const byOrder = (a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0);
const idOf = (target) => encodeURIComponent(typeof target === "object" ? target.id : target);

// lists: the current data. set: the state setters. refresh: load everything again.
// markRecentEdit: keeps a saved value when an older sync that is still on its way arrives after it.
export function createAdminSaves({ lists, set, refresh, markRecentEdit }) {
  // Changes a list on screen and its stored copy, then tells the rest of the app
  const change = (name, update, event) => {
    set[name]((prev) => {
      const next = update(prev);
      storeList(STORAGE_KEYS[name], next);
      return next;
    });
    if (event) setTimeout(() => window.dispatchEvent(new Event(event)));
  };
  const added = (item) => (list) => [item, ...list.filter((x) => x.id !== item.id)];
  const removed = (id) => (list) => list.filter((x) => x.id !== id);
  const edited = (id, fields) => (list) => list.map((x) => (x.id === id ? { ...x, ...fields } : x));
  const edit = (name, id, fields, event) => {
    markRecentEdit(id, fields);
    change(name, edited(id, fields), event);
  };

  // A customer's number becomes a staff number only after the admin or DR confirms the server's question.
  // confirmConvert: async (message) => boolean; absent means no.
  const createStaff = async (path, body, confirmConvert) => {
    try {
      return await saveToServer("POST", path, body);
    } catch (err) {
      if (err.code !== "CONVERT_CONFIRM_REQUIRED") throw err;
      if (!confirmConvert || !(await confirmConvert(err.message))) throw Object.assign(err, { cancelled: true });
      return saveToServer("POST", path, { ...body, confirmConvert: true });
    }
  };

  // ---- District Representatives
  const drRow = (dr) => ({ name: dr.name, phone: dr.phone, regionId: dr.regionId, regionName: dr.region?.name || lists.regions.find((r) => r.id === dr.regionId)?.name || "", status: dr.status || "ACTIVE" });
  const addDr = async (data, { confirmConvert } = {}) => {
    const saved = await createStaff("/api/v1/drs", { name: data.name, phone: data.phone.trim(), password: (data.password || "").trim(), regionId: data.regionId }, confirmConvert);
    const row = { id: saved.id, ...drRow(saved) };
    change("drs", added(row));
    refresh();
    return row;
  };
  const saveDr = async (id, body) => {
    const saved = await saveToServer("PATCH", `/api/v1/drs/${idOf(id)}`, body);
    edit("drs", id, drRow(saved));
    refresh();
  };
  const updateDr = (id, data) => saveDr(id, { name: data.name, phone: data.phone, password: data.password ? data.password.trim() : undefined, regionId: data.regionId });
  const toggleDrActive = (dr) => saveDr(dr.id, { status: dr.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE" });
  const removeDr = async (id) => {
    await saveToServer("DELETE", `/api/v1/drs/${idOf(id)}`);
    change("drs", removed(id));
    refresh();
  };

  // ---- Vendors
  const vendorRow = (v) => ({ shopName: v.shopName, ownerName: v.ownerName, phone: v.phone, status: v.status || "APPROVED", commissionRate: Number(v.commissionRate ?? 10) });
  const addVendor = async (data, { confirmConvert } = {}) => {
    const region = lists.regions.find((r) => r.id === data.regionId || r.name?.toLowerCase() === (data.regionName || "").toLowerCase());
    const regionName = region?.name || data.regionName;
    const saved = await createStaff("/api/v1/vendors", {
      shopName: data.shopName,
      ownerName: data.ownerName,
      phone: data.phone,
      password: data.password,
      status: data.status || "APPROVED",
      regionId: data.regionId,
      regionName,
      districtName: regionName,
      commissionRate: data.commissionRate,
      addedByDr: data.addedByDr,
    }, confirmConvert);
    const row = {
      id: saved.id,
      ...vendorRow(saved),
      regionId: saved.regionId,
      regionName: saved.region?.name || regionName,
      districtName: saved.region?.name || regionName,
      addedByDr: saved.addedByDr || data.addedByDr || "Admin",
    };
    change("vendors", added(row));
    refresh();
    return row;
  };
  const updateVendor = async (id, data) => {
    const saved = await saveToServer("PATCH", `/api/v1/vendors/${idOf(id)}`, {
      shopName: data.shopName,
      ownerName: data.ownerName,
      phone: data.phone,
      password: data.password || undefined,
      commissionRate: data.commissionRate,
      status: data.status,
    });
    edit("vendors", id, vendorRow(saved));
    refresh();
  };
  const setVendorStatus = async (id, status) => {
    await saveToServer("PATCH", `/api/v1/vendors/${idOf(id)}/status`, { status });
    edit("vendors", id, { status });
    // A suspended shop sells nothing; what is live again after approval comes with the refresh
    if (status === "SUSPENDED") change("products", (list) => list.map((p) => (p.vendorId === id ? { ...p, isVendorSuspended: true, isActive: false } : p)));
    refresh();
  };
  const removeVendor = async (id) => {
    await saveToServer("DELETE", `/api/v1/vendors/${idOf(id)}`);
    change("vendors", removed(id));
    refresh();
  };

  // What the shop asks for a mixed colour goes with every product of the shop. rates: { light, medium, dark }, all empty for none.
  const saveColorantRates = async (vendorId, rates) => {
    const { colorantRates } = await saveToServer("PUT", "/api/v1/vendor/colorant-rates", { ...rates, vendorId });
    change("products", (list) => list.map((p) => {
      if (p.vendorId !== vendorId) return p;
      markRecentEdit(p.id, { colorantRates });
      return { ...p, colorantRates };
    }));
    refresh();
  };

  const removeCustomer = async (id) => {
    await saveToServer("DELETE", `/api/v1/users/${idOf(id)}`);
    refresh();
  };

  // ---- Categories and sub-categories
  const CATEGORIES = "buildcity_categories_updated";
  const saveCategory = async (id, body) => {
    const { name, isActive } = await saveToServer("PATCH", `/api/v1/categories/${idOf(id)}`, body);
    edit("categories", id, { name, isActive }, CATEGORIES);
    refresh();
  };
  const addCategory = async ({ name }) => {
    change("categories", added(await saveToServer("POST", "/api/v1/categories", { name })), CATEGORIES);
    refresh();
  };
  const updateCategory = (id, { name }) => saveCategory(id, { name });
  const toggleCategoryActive = (category) => saveCategory(category.id, { isActive: category.isActive === false });
  const removeCategory = async (category) => {
    await saveToServer("DELETE", `/api/v1/categories/${idOf(category)}`);
    change("categories", removed(category.id), CATEGORIES);
    refresh();
  };
  const addSubCategory = async ({ categoryId, name }) => {
    const saved = await saveToServer("POST", "/api/v1/subcategories", { categoryId, name });
    // The suggested sub-categories shown for an empty category are not saved ones
    set.subCategories((prev) => [...prev.filter((s) => s.categoryId !== categoryId || s.name.toLowerCase() !== saved.name.toLowerCase()), saved]);
    refresh();
    return saved;
  };
  const removeSubCategory = async (id) => {
    await saveToServer("DELETE", `/api/v1/subcategories/${idOf(id)}`);
    set.subCategories(removed(id));
    refresh();
  };
  const backfillSubCategories = async () => {
    const summary = await saveToServer("POST", "/api/v1/subcategories/backfill");
    refresh();
    return summary;
  };

  // ---- Regions
  const REGIONS = "buildcity_regions_updated";
  const regionRow = (r) => ({ name: r.name, state: r.state || "Uttar Pradesh", baseDeliveryCharge: districtFee(r), isActive: r.isActive !== false });
  const saveRegion = async (id, body) => {
    edit("regions", id, regionRow(await saveToServer("PATCH", `/api/v1/regions/${idOf(id)}`, body)), REGIONS);
    refresh();
  };
  const addRegion = async (data) => {
    const saved = await saveToServer("POST", "/api/v1/regions", { name: data.name, state: data.state || "Uttar Pradesh", baseDeliveryCharge: districtFee(data), isActive: true });
    change("regions", added({ id: saved.id, ...regionRow(saved) }), REGIONS);
    refresh();
  };
  const updateRegion = (id, { name, baseDeliveryCharge }) => saveRegion(id, { name, baseDeliveryCharge });
  const toggleRegionActive = (region) => saveRegion(region.id, { isActive: region.isActive === false });
  const removeRegion = async (region) => {
    await saveToServer("DELETE", `/api/v1/regions/${idOf(region)}`);
    change("regions", removed(region.id), REGIONS);
    refresh();
  };

  // ---- Coupons
  const COUPONS = "buildcity_coupons_updated";
  const saveCoupon = async (id, body) => {
    edit("coupons", id, await saveToServer("PATCH", `/api/v1/coupons/${idOf(id)}`, body), COUPONS);
    refresh();
  };
  const addCoupon = async (data) => {
    change("coupons", added(await saveToServer("POST", "/api/v1/coupons", data)), COUPONS);
    refresh();
  };
  const updateCoupon = (id, data) => saveCoupon(id, data);
  const toggleCouponActive = (coupon) => saveCoupon(coupon.id, { isActive: coupon.isActive === false });
  const removeCoupon = async (coupon) => {
    await saveToServer("DELETE", `/api/v1/coupons/${idOf(coupon)}`);
    change("coupons", removed(coupon.id), COUPONS);
    refresh();
  };

  // ---- Banners
  const BANNERS = "buildcity_banners_updated";
  const patchBanner = (id, body) => saveToServer("PATCH", `/api/v1/banners/${idOf(id)}`, body);
  // Moves one banner to a slide number and renumbers the rest. If one save fails, the server's order is loaded again.
  const placeBanner = async (list, id, position) => {
    const sorted = [...list].sort(byOrder);
    const from = sorted.findIndex((b) => b.id === id);
    const [moved] = sorted.splice(from, 1);
    sorted.splice(Math.max(0, Math.min(sorted.length, (Math.trunc(Number(position)) || 1) - 1)), 0, moved);
    try {
      for (const [i, banner] of sorted.entries()) {
        if (Number(banner.displayOrder) !== i + 1) await patchBanner(banner.id, { displayOrder: i + 1 });
      }
    } catch (err) {
      refresh();
      throw err;
    }
    const placed = sorted.map((b, i) => ({ ...b, displayOrder: i + 1 }));
    placed.forEach((b) => markRecentEdit(b.id, { displayOrder: b.displayOrder }));
    change("banners", () => placed, BANNERS);
    refresh();
  };
  const setBannerPosition = (id, position) => placeBanner(lists.banners, id, position);
  const addBanner = async (data) => {
    const saved = await saveToServer("POST", "/api/v1/banners", {
      tag: data.tag || "",
      title: data.title || "",
      imageUrl: data.imageUrl.trim(),
      targetUrl: data.targetUrl || "/categories",
      isActive: data.isActive !== false,
      displayOrder: lists.banners.length + 1,
    });
    const list = [...lists.banners, saved];
    change("banners", () => list, BANNERS);
    await placeBanner(list, saved.id, data.displayOrder);
  };
  const updateBanner = async (id, { tag, title, imageUrl, targetUrl, isActive, displayOrder }) => {
    const saved = await patchBanner(id, { tag, title, imageUrl, targetUrl, isActive });
    edit("banners", id, saved, BANNERS);
    if (Number(displayOrder) > 0 && Number(displayOrder) !== Number(saved.displayOrder)) await placeBanner(edited(id, saved)(lists.banners), id, displayOrder);
  };
  const toggleBannerActive = async (banner) => {
    edit("banners", banner.id, await patchBanner(banner.id, { isActive: banner.isActive === false }), BANNERS);
  };
  const removeBanner = async (id) => {
    await saveToServer("DELETE", `/api/v1/banners/${idOf(id)}`);
    change("banners", removed(id), BANNERS);
  };

  return {
    addDr, updateDr, toggleDrActive, removeDr,
    addVendor, updateVendor, setVendorStatus, removeVendor, saveColorantRates,
    removeCustomer,
    addCategory, updateCategory, toggleCategoryActive, removeCategory,
    addSubCategory, removeSubCategory, backfillSubCategories,
    addRegion, updateRegion, toggleRegionActive, removeRegion,
    addCoupon, updateCoupon, toggleCouponActive, removeCoupon,
    addBanner, updateBanner, toggleBannerActive, removeBanner, setBannerPosition,
  };
}
