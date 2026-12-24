import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import { useAdmin } from "../../context/AdminContext";
import { useOrders } from "../../context/OrderContext";
import { useAlert } from "../../context/AlertContext";
import { useNotifications } from "../../context/NotificationContext";
import { formatShortId, formatDateTimeIST } from "../../utils/formatId";
import { cleanProductImage } from "../../utils/productImage";
import { getCategorySpec } from "../../utils/categoryAttributes";
import { isLoose, readSizeRates, sizeText, unitWord, validateMasterSizeRates } from "../../utils/steelPricing";
import TmtSizeEditor from "../../components/tmt/TmtSizeEditor";
import { emptyRatesFor } from "../../components/tmt/tmtDraft";
import { orderQtyText } from "../../utils/tmtCart";
import { rupees } from "../../utils/priceDisplay";
import TmtRateSummary from "../../components/tmt/TmtRateSummary";
import LoadMoreButton from "../../components/LoadMoreButton";
import WalletSettingsTab from "./WalletSettingsTab";
import MartSettings from "./MartSettings";
import AdminShell from "./AdminShell";
import {
  AlertIcon,
  PlusIcon,
  TagIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  CheckIcon,
  ChevronRightIcon,
  CloseIcon,
  ImageIcon,
  MegaphoneIcon,
  PinIcon,
  ReceiptIcon,
  RefreshIcon,
  RupeeIcon,
  SearchIcon,
  StoreIcon,
  UsersIcon,
} from "../../components/ui/Icons";

const PRESET_IMAGES = [
  { label: "Cement Bag", url: "/categories/cement.png" },
  { label: "Paint Bucket", url: "/categories/paints.png" },
  { label: "Steel Rebars", url: "/categories/steel.png" },
  { label: "Pipes & Plumbing", url: "/categories/plumbing.png" },
  { label: "Tiles / Ceramic", url: "/categories/tiles.png" },
];

const STATUS_STYLE = {
  APPROVED: "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold",
  PENDING: "bg-amber-50 text-amber-700 border border-amber-200/80 font-bold",
  SUSPENDED: "bg-rose-50 text-rose-700 border border-rose-200/80 font-bold",
  ACTIVE: "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold",
  INACTIVE: "bg-rose-50 text-rose-700 border border-rose-200/80 font-bold",
  DELIVERED: "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold",
  COMPLETED: "bg-teal-50 text-teal-800 border border-teal-300 font-semibold",
  Delivered: "bg-emerald-50 text-emerald-700 border border-emerald-200/80 font-bold",
  Shipped: "bg-blue-50 text-blue-700 border border-blue-200/80 font-bold",
  Pending: "bg-amber-50 text-amber-700 border border-amber-200/80 font-bold",
  Cancelled: "bg-rose-50 text-rose-700 border border-rose-200/80 font-bold",
};

// Checks the TMT sizes before saving and fills in the unit and headline price that follow from them
const withCheckedSizes = (product) => {
  const draft = readSizeRates(product.customPacks);
  if (!draft) return { product };
  const { value, error } = validateMasterSizeRates(draft);
  if (error) return { error };
  return {
    product: {
      ...product,
      customPacks: { ...product.customPacks, sizeRates: value },
      unit: unitWord(value.sellBy),
      suggestedPrice: Math.min(...value.sizes.map((s) => s.rate)),
    },
  };
};

// Steel that isn't sold by thickness (binding wire, angles) keeps the normal unit and price
function PriceByThicknessToggle({ checked, onChange, loose = false }) {
  return (
    <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white p-3 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-600" />
      <span>
        <span className="block text-xs font-bold text-navy-900">{loose ? "Sand or gitti, sold loose by the CFT" : "TMT bars, priced by thickness"}</span>
        <span className="block text-[11px] text-slate-500">
          {loose ? "Turn off for packed goods such as bricks or blocks." : "Turn off for other steel such as binding wire or angles."}
        </span>
      </span>
    </label>
  );
}

// Super Admin Dashboard component — Master Control Center for platform operations
// Admin yahan se DRs assign karta hai, Vendors approve/suspend karta hai, Master products manage karta hai, aur Categories/Regions configure karta hai.
export default function AdminDashboard() {
  const { user, logout } = useAuth();
  const { showAlert, showConfirm } = useAlert();
  const confirmConvert = (message) => new Promise((resolve) => {
    showConfirm({ title: "Convert customer?", message, confirmText: "Convert", type: "warning",
      onConfirm: () => resolve(true), onCancel: () => resolve(false) });
  });
  const {
    drs = [],
    vendors = [],
    users = [],
    orders = [],
    categories = [],
    regions = [],
    coupons = [],
    masterProducts = [],
    products = [],
    productsLoading,
    usersPage,
    loadingMoreUsers,
    loadMoreUsers,
    ordersSummary: syncOrdersSummary,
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
    subCategories = [],
    addSubCategory,
    removeSubCategory,
    backfillSubCategories,
    addRegion,
    updateRegion,
    removeRegion,
    toggleRegionActive,
    addCoupon,
    updateCoupon,
    removeCoupon,
    toggleCouponActive,
    banners = [],
    addBanner,
    updateBanner,
    removeBanner,
    toggleBannerActive,
    setBannerPosition,
    addMasterProduct,
    updateMasterProduct,
    removeMasterProduct,
    updateListingApprovalStatus,
    updateOrderStatus,
    fetchCloudData,
    walletSettings,
    fetchWalletSettings,
    updateWalletSettings,
  } = useAdmin();

  const {
    orders: contextOrders = [],
    fetchAllOrders,
    hasMoreOrders,
    loadingMoreOrders,
    loadMoreOrders,
    ordersSummary: contextOrdersSummary,
  } = useOrders() || {};

  // Smart Real-time Sync for Super Admin: Instant Event Sync + Focus/Visibility Aware (Zero waste on inactive tabs)
  useEffect(() => {
    if (fetchCloudData) fetchCloudData();
    if (fetchAllOrders) fetchAllOrders();

    // 1. Smart Interval: Poll only when active tab is visible (5m fallback instead of 60s)
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        if (fetchAllOrders) fetchAllOrders();
      }
    }, 300000);

    // 2. Instant Sync on Focus
    const handleFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        if (fetchAllOrders) fetchAllOrders();
        if (fetchCloudData) fetchCloudData();
      }
    };

    // 3. Instant Event-Driven Sync
    const handleOrderSync = () => {
      if (fetchAllOrders) fetchAllOrders();
    };
    window.addEventListener("focus", handleFocus);
    window.addEventListener("visibilitychange", handleFocus);
    window.addEventListener("buildcity_orders_updated", handleOrderSync);
    window.addEventListener("buildcity_order_placed", handleOrderSync);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("visibilitychange", handleFocus);
      window.removeEventListener("buildcity_orders_updated", handleOrderSync);
      window.removeEventListener("buildcity_order_placed", handleOrderSync);
    };
  }, []);

  // Unified deduplicated live orders list for Super Admin
  const allAdminRawOrders = [...(contextOrders || []), ...(orders || [])];
  const adminOrderMap = new Map();
  allAdminRawOrders.forEach((o) => {
    if (o && o.id && !adminOrderMap.has(o.id)) {
      adminOrderMap.set(o.id, o);
    }
  });
  const displayOrders = Array.from(adminOrderMap.values()).sort(
    (a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0)
  );

  // Orders are paginated: platform-wide totals come from the server summary (exact across all pages)
  const deliveredOrdersList = displayOrders.filter((o) => {
    const st = (o.status || "").toUpperCase();
    return st === "DELIVERED" || st === "COMPLETED";
  });
  // Strictly require delivered_orders_total - never accept legacy all_orders_total
  const platformSummary = [syncOrdersSummary, contextOrdersSummary].find((s) => s?.revenueBasis === "delivered_orders_total");
  const totalOrdersCount = syncOrdersSummary?.totalOrders ?? (contextOrdersSummary?.totalOrders ?? displayOrders.length);
  const deliveredOrdersCount = platformSummary?.deliveredOrders ?? ((platformSummary?.byStatus?.DELIVERED || 0) + (platformSummary?.byStatus?.COMPLETED || 0) || deliveredOrdersList.length);
  // Revenue STRICTLY counts ONLY orders that are DELIVERED / COMPLETED!
  const liveTotalRevenue = platformSummary?.revenueBasis === "delivered_orders_total"
    ? Number(platformSummary.totalRevenue || 0)
    : deliveredOrdersList.reduce((sum, o) => sum + (Number(o.totalAmount || o.total || o.amount) || 0), 0);
  const totalCustomersCount = usersPage?.customers ?? users.filter((u) => !u.role || u.role === "CUSTOMER").length;

  // Tab State: Overview, District Reps, Vendors, Products, Listings, Orders, Categories, Regions
  const [tab, setTab] = useState("Overview");
  const [searchTerm, setSearchTerm] = useState("");
  const [listingFilter, setListingFilter] = useState("ALL");
  const [vendorStatusTabFilter, setVendorStatusTabFilter] = useState("ALL");

  // Modals state (Naya DR, Vendor, Category, Region, Product add karne ke liye)
  const [showDrForm, setShowDrForm] = useState(false);
  const [showVendorForm, setShowVendorForm] = useState(false);
  const [showCatForm, setShowCatForm] = useState(false);
  const [showRegionForm, setShowRegionForm] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);

  // Modals state (Existing DR, Vendor, Product, Category, Region EDIT karne ke liye)
  const [editingDr, setEditingDr] = useState(null);
  const [editingVendor, setEditingVendor] = useState(null);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingRegion, setEditingRegion] = useState(null);
  const [editingCoupon, setEditingCoupon] = useState(null);

  // Vendor Status Update Loading State
  const [updatingVendorStatus, setUpdatingVendorStatus] = useState(null);

  const handleToggleVendorStatus = async (vendorId, nextStatus) => {
    if (updatingVendorStatus) return;
    setUpdatingVendorStatus({ id: vendorId, action: nextStatus });
    try {
      await setVendorStatus(vendorId, nextStatus);
    } finally {
      setUpdatingVendorStatus(null);
    }
  };

  // Order Status Update Loading State
  const [updatingOrderStatusId, setUpdatingOrderStatusId] = useState(null);

  const handleAdminOrderStatusChange = async (orderId, nextSt) => {
    if (!updateOrderStatus) return;
    const execute = async () => {
      setUpdatingOrderStatusId(orderId);
      try {
        await updateOrderStatus(orderId, nextSt);
        await new Promise((res) => setTimeout(res, 300));
      } catch (err) {
        console.warn("Admin status update error:", err);
        showAlert({ title: "Couldn't update status", message: err?.message || "Please try again.", type: "warning" });
      } finally {
        setUpdatingOrderStatusId(null);
      }
    };

    if (nextSt === "COMPLETED") {
      showConfirm({
        title: "Mark Order as COMPLETED?",
        message: "Once marked COMPLETED, this order status cannot be changed anymore.",
        type: "warning",
        confirmText: "Yes, Mark Completed",
        cancelText: "Cancel",
        onConfirm: execute,
      });
    } else {
      execute();
    }
  };

  // Forms
  const [drForm, setDrForm] = useState({ name: "", phone: "", regionId: "" });
  const [vendorForm, setVendorForm] = useState({ shopName: "", ownerName: "", phone: "", password: "", regionId: "", commissionRate: 10 });
  const [catForm, setCatForm] = useState({ name: "" });
  const [regionForm, setRegionForm] = useState({ name: "", state: "Uttar Pradesh", baseDeliveryCharge: 49 });
  const [deliverySettings, setDeliverySettings] = useState({
    freeDeliveryEnabled: true,
    freeDeliveryMinAmount: 2000,
  });
  const [savingDeliverySettings, setSavingDeliverySettings] = useState(false);
  const [deliverySaveSuccess, setDeliverySaveSuccess] = useState(false);

  useEffect(() => {
    if (fetchWalletSettings) fetchWalletSettings();
  }, []);

  useEffect(() => {
    if (walletSettings && walletSettings.freeDeliveryMinAmount !== undefined) {
      setDeliverySettings({
        freeDeliveryEnabled: walletSettings.freeDeliveryEnabled !== false,
        freeDeliveryMinAmount: Number(walletSettings.freeDeliveryMinAmount) || 2000,
      });
    }
  }, [walletSettings?.freeDeliveryMinAmount, walletSettings?.freeDeliveryEnabled]);

  const handleSaveDeliverySettings = async (e) => {
    e?.preventDefault?.();
    if (!updateWalletSettings) return;
    setSavingDeliverySettings(true);
    const amountToSave = Math.max(0, Number(deliverySettings.freeDeliveryMinAmount) || 0);
    try {
      await updateWalletSettings({
        freeDeliveryEnabled: Boolean(deliverySettings.freeDeliveryEnabled),
        freeDeliveryMinAmount: amountToSave,
      });
      setDeliverySettings((prev) => ({
        ...prev,
        freeDeliveryMinAmount: amountToSave,
      }));
      setDeliverySaveSuccess(true);
      setTimeout(() => setDeliverySaveSuccess(false), 3000);
      showAlert({
        title: "Free Delivery Settings Saved",
        message: `Delivery rules updated: Orders above ₹${amountToSave.toLocaleString("en-IN")} qualify for free delivery.`,
        type: "success",
      });
    } catch (err) {
      showAlert({
        title: "Update Failed",
        message: err.message || "Could not save delivery settings",
        type: "error",
      });
    } finally {
      setSavingDeliverySettings(false);
    }
  };
  const [couponForm, setCouponForm] = useState({
    code: "",
    title: "",
    discountAmount: 100,
    minOrder: 1000,
    expiryDate: "2026-12-31",
    desc: "",
  });
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [isSubmittingCoupon, setIsSubmittingCoupon] = useState(false);
  const [deletingCouponId, setDeletingCouponId] = useState(null);

  // Banner Management State
  const [showBannerForm, setShowBannerForm] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [bannerForm, setBannerForm] = useState({
    tag: "",
    title: "",
    imageUrl: "",
    targetUrl: "/categories",
    isActive: true,
    displayOrder: 1,
  });
  const [isSubmittingBanner, setIsSubmittingBanner] = useState(false);
  const [deletingBannerId, setDeletingBannerId] = useState(null);

  // Admin Real-Time Customer Notification Broadcast State
  const {
    notifications: adminNotifs = [],
    sendBroadcastNotification,
    isSending: isSendingNotif,
    isLoadingNotifs,
    fetchDbNotifications,
    removeNotification: removeAdminNotif,
    clearAllNotifications: clearAllAdminNotifs,
  } = useNotifications();
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");
  const [notifCategory, setNotifCategory] = useState("offer");
  const [notifStatusMsg, setNotifStatusMsg] = useState("");
  const [deletingNotifId, setDeletingNotifId] = useState(null);
  const [isClearingAllNotifs, setIsClearingAllNotifs] = useState(false);

  const handleSendBroadcast = async (e) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) {
      showAlert({ title: "Missing Information", message: "Please provide both a Title and Message for the broadcast.", type: "warning" });
      return;
    }

    try {
      const ok = await sendBroadcastNotification({
        title: notifTitle.trim(),
        message: notifMessage.trim(),
        type: notifCategory,
      });

      if (ok) {
        setNotifStatusMsg("Notification sent to customers.");
        setNotifTitle("");
        setNotifMessage("");
        showAlert({
          title: "Notification sent",
          message: "It has been saved and pushed to customer devices.",
          type: "success",
        });
        setTimeout(() => setNotifStatusMsg(""), 5000);
      }
    } catch (err) {
      showAlert({ title: "Broadcast Error", message: err.message || "Failed to send broadcast.", type: "error" });
    }
  };

  const handleAddCoupon = async (e) => {
    e.preventDefault();
    if (!couponForm.code.trim()) {
      showAlert({ title: "Coupon Code Required", message: "Please enter a valid coupon code.", type: "warning" });
      return;
    }
    setIsSubmittingCoupon(true);
    try {
      await addCoupon({
        code: couponForm.code.trim(),
        title: couponForm.title.trim() || `Flat ₹${couponForm.discountAmount} OFF`,
        discountAmount: Number(couponForm.discountAmount) || 100,
        minOrder: Number(couponForm.minOrder) || 1000,
        expiryDate: couponForm.expiryDate || "2026-12-31",
        desc: couponForm.desc.trim() || `Valid on orders above ₹${couponForm.minOrder || 1000}`,
      });
      setCouponForm({ code: "", title: "", discountAmount: 100, minOrder: 1000, expiryDate: "2026-12-31", desc: "" });
      setShowCouponForm(false);
      showAlert({ title: "Coupon Created", message: `Coupon "${couponForm.code.trim().toUpperCase()}" created & activated successfully!`, type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Error adding coupon: " + (err.message || err), type: "error" });
    } finally {
      setIsSubmittingCoupon(false);
    }
  };

  const handleUpdateCouponSubmit = async (e) => {
    e.preventDefault();
    if (!editingCoupon) return;
    const couponToSave = { ...editingCoupon };
    setEditingCoupon(null);
    showAlert({ title: "Coupon Updated", message: "Coupon updated successfully!", type: "success" });
    try {
      await updateCoupon(couponToSave.id, couponToSave);
    } catch (err) {
      console.warn("Background update coupon note:", err.message);
    }
  };

  const handleDeleteCoupon = async (c) => {
    showConfirm({
      title: "Delete Coupon?",
      message: `Are you sure you want to delete coupon "${c.code}"?`,
      type: "warning",
      confirmText: "Delete",
      onConfirm: async () => {
        setDeletingCouponId(c.id);
        try {
          await removeCoupon(c);
          showAlert({ title: "Coupon Deleted", message: `Coupon "${c.code}" has been removed.`, type: "success" });
        } finally {
          setDeletingCouponId(null);
        }
      },
    });
  };

  const handleAddBanner = async (e) => {
    e.preventDefault();
    if (!bannerForm.imageUrl?.trim()) {
      showAlert({ title: "Missing Image", message: "Please provide a valid banner image URL.", type: "warning" });
      return;
    }
    setIsSubmittingBanner(true);
    try {
      await addBanner(bannerForm);
      setBannerForm({ tag: "", title: "", imageUrl: "", targetUrl: "/categories", isActive: true, displayOrder: 1 });
      setShowBannerForm(false);
      showAlert({ title: "Banner Created", message: "New homepage hero banner added successfully!", type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Error adding banner: " + (err.message || err), type: "error" });
    } finally {
      setIsSubmittingBanner(false);
    }
  };

  const handleUpdateBannerSubmit = async (e) => {
    e.preventDefault();
    if (!editingBanner || !editingBanner.imageUrl?.trim()) return;
    setIsSubmittingBanner(true);
    try {
      await updateBanner(editingBanner.id, editingBanner);
      setEditingBanner(null);
      showAlert({ title: "Banner Updated", message: "Homepage banner updated successfully!", type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Error updating banner: " + (err.message || err), type: "error" });
    } finally {
      setIsSubmittingBanner(false);
    }
  };

  const handleDeleteBanner = (banner) => {
    showConfirm({
      title: "Delete Banner?",
      message: `Are you sure you want to permanently remove this banner (${banner.tag || banner.title || "Hero Banner"})?`,
      confirmText: "Delete Banner",
      type: "danger",
      onConfirm: async () => {
        setDeletingBannerId(banner.id);
        try {
          await removeBanner(banner.id);
          showAlert({ title: "Banner Removed", message: "Banner deleted from Homepage.", type: "success" });
        } catch (err) {
          showAlert({ title: "Error", message: "Failed to delete banner: " + (err.message || err), type: "error" });
        } finally {
          setDeletingBannerId(null);
        }
      },
    });
  };
  const [productForm, setProductForm] = useState({
    name: "",
    categoryId: "",
    subCategoryId: "",
    subCategoryName: "",
    vendorId: "",
    brand: "",
    type: "",
    grade: "",
    unit: "",
    price: "",
    stockQty: "",
    description: "",
    imageUrl: "",
    customPacks: null,
  });
  const [subCategoryInputs, setSubCategoryInputs] = useState({});
  const [isBackfillingSubs, setIsBackfillingSubs] = useState(false);
  const [productImageSlotCount, setProductImageSlotCount] = useState(3);
  const [editImageSlotCount, setEditImageSlotCount] = useState(3);

  const [isSubmittingVendor, setIsSubmittingVendor] = useState(false);
  const [isSubmittingEditVendor, setIsSubmittingEditVendor] = useState(false);
  const [deletingVendorId, setDeletingVendorId] = useState(null);
  const [deletingCatId, setDeletingCatId] = useState(null);
  const [deletingRegionId, setDeletingRegionId] = useState(null);
  const [togglingDrId, setTogglingDrId] = useState(null);
  const [busyListingAction, setBusyListingAction] = useState(null); // { id, action: 'APPROVED' | 'REJECTED' }

  // Vendor Delete Handler — Live spinner animation aur double-click protection ke sath vendor remove karein
  const handleDeleteVendor = async (v) => {
    showConfirm({
      title: "Delete Vendor Partner?",
      message: `Are you sure you want to permanently delete vendor "${v.shopName}" from Database?`,
      type: "error",
      confirmText: "Delete Vendor",
      onConfirm: async () => {
        setDeletingVendorId(v.id);
        try {
          await removeVendor(v.id);
          showAlert({ title: "Vendor Deleted", message: `Vendor "${v.shopName}" removed successfully from database.`, type: "success" });
        } catch (err) {
          showAlert({ title: "Delete Failed", message: err.message || "Failed to delete vendor. Please try again or suspend the vendor instead.", type: "error" });
        } finally {
          setDeletingVendorId(null);
        }
      },
    });
  };

  // Customer Delete Handler — Permanent removal with confirm dialog
  const [deletingUserId, setDeletingUserId] = useState(null);
  const handleDeleteCustomer = async (cust) => {
    showConfirm({
      title: "Delete Customer Account?",
      message: `Are you sure you want to permanently delete customer "${cust.name || cust.phone}" (${cust.phone}) from database?`,
      type: "error",
      confirmText: "Delete Customer",
      onConfirm: async () => {
        setDeletingUserId(cust.id);
        try {
          await removeCustomer(cust.id);
          showAlert({ title: "Customer Deleted", message: `Customer account (${cust.phone}) removed successfully.`, type: "success" });
        } catch (err) {
          showAlert({ title: "Delete Failed", message: err.message || "Failed to delete customer.", type: "error" });
        } finally {
          setDeletingUserId(null);
        }
      },
    });
  };

  // Admin Add Vendor Handler — Direct APPROVED status aur submission spinner ke sath Naya Vendor save karein
  const handleAddVendorSubmit = async (e) => {
    e.preventDefault();
    if (!vendorForm.shopName.trim() || !vendorForm.ownerName.trim() || !vendorForm.phone.trim()) {
      showAlert({ title: "Validation Error", message: "Please fill all Vendor details!", type: "warning" });
      return;
    }
    if (vendorForm.password.trim().length < 8) {
      showAlert({ title: "Validation Error", message: "Password must be at least 8 characters.", type: "warning" });
      return;
    }
    if (isSubmittingVendor) return;

    setIsSubmittingVendor(true);
    try {
      const selectedReg = regions.find((r) => r.id === vendorForm.regionId || (r.name || "").toLowerCase() === (vendorForm.regionId || "").toLowerCase());
      const finalRegId = selectedReg ? selectedReg.id : (vendorForm.regionId || undefined);
      const finalRegName = selectedReg ? selectedReg.name : "Mirzapur";

      await addVendor({
        shopName: vendorForm.shopName.trim(),
        ownerName: vendorForm.ownerName.trim(),
        phone: vendorForm.phone.trim(),
        password: vendorForm.password.trim(),
        regionId: finalRegId,
        regionName: finalRegName,
        districtName: finalRegName,
        commissionRate: Number(vendorForm.commissionRate) || 10,
        status: "APPROVED",
        addedByDr: "Super Admin",
      }, { confirmConvert });
      setVendorForm({ shopName: "", ownerName: "", phone: "", password: "", regionId: "", commissionRate: 10 });
      setShowVendorForm(false);
      showAlert({ title: "Vendor Added", message: "Vendor added.", type: "success" });
    } catch (err) {
      if (err.cancelled) return;
      showAlert({ title: "Error", message: "Failed to add vendor: " + err.message, type: "error" });
    } finally {
      setIsSubmittingVendor(false);
    }
  };

  const [isSubmittingDr, setIsSubmittingDr] = useState(false);
  const [deletingDrId, setDeletingDrId] = useState(null);

  const handleDeleteDr = async (d) => {
    showConfirm({
      title: "Delete District Representative?",
      message: `Are you sure you want to permanently delete DR "${d.name}" (${d.phone}) from Database?`,
      type: "error",
      confirmText: "Delete DR",
      onConfirm: async () => {
        setDeletingDrId(d.id);
        try {
          await removeDr(d.id);
          showAlert({ title: "DR Deleted", message: `District Representative "${d.name}" removed successfully.`, type: "success" });
        } finally {
          setDeletingDrId(null);
        }
      },
    });
  };

  const handleCreateDr = async (e) => {
    e.preventDefault();
    if (!drForm.name.trim() || !drForm.phone.trim() || !drForm.regionId) {
      showAlert({ title: "Validation Error", message: "Please fill all District Rep details!", type: "warning" });
      return;
    }
    if ((drForm.password || "").trim().length < 8) {
      showAlert({ title: "Validation Error", message: "Password must be at least 8 characters.", type: "warning" });
      return;
    }
    if (isSubmittingDr) return;

    setIsSubmittingDr(true);
    try {
      await addDr({
        name: drForm.name.trim(),
        phone: drForm.phone.trim(),
        password: drForm.password.trim(),
        regionId: drForm.regionId,
      }, { confirmConvert });
      setDrForm({ name: "", phone: "", password: "", regionId: "" });
      setShowDrForm(false);
      showAlert({ title: "DR Added", message: "DR added.", type: "success" });
    } catch (err) {
      if (err.cancelled) return;
      showAlert({ title: "Error", message: "Failed to add DR: " + err.message, type: "error" });
    } finally {
      setIsSubmittingDr(false);
    }
  };

  const [isSubmittingEditDr, setIsSubmittingEditDr] = useState(false);

  const handleUpdateDrSubmit = async (e) => {
    e.preventDefault();
    if (!editingDr) return;
    const typedPassword = (editingDr.password || "").trim();
    if (typedPassword && typedPassword.length < 8) {
      showAlert({ title: "Validation Error", message: "Password must be at least 8 characters.", type: "warning" });
      return;
    }
    if (isSubmittingEditDr) return;
    setIsSubmittingEditDr(true);
    try {
      await updateDr(editingDr.id, { ...editingDr });
      setEditingDr(null);
      showAlert({ title: "DR Updated", message: "Changes saved.", type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Failed to update DR: " + err.message, type: "error" });
    } finally {
      setIsSubmittingEditDr(false);
    }
  };

  const handleUpdateVendorSubmit = async (e) => {
    e.preventDefault();
    if (!editingVendor) return;
    const typedPassword = (editingVendor.password || "").trim();
    if (typedPassword && typedPassword.length < 8) {
      showAlert({ title: "Validation Error", message: "Password must be at least 8 characters.", type: "warning" });
      return;
    }
    if (isSubmittingEditVendor) return;
    setIsSubmittingEditVendor(true);
    try {
      await updateVendor(editingVendor.id, { ...editingVendor });
      setEditingVendor(null);
      showAlert({ title: "Vendor Updated", message: "Changes saved.", type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Failed to update vendor: " + err.message, type: "error" });
    } finally {
      setIsSubmittingEditVendor(false);
    }
  };

  const [isSubmittingProduct, setIsSubmittingProduct] = useState(false);
  const [isSubmittingEditProduct] = useState(false);

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!productForm.name.trim() || !productForm.categoryId) {
      showAlert({ title: "Validation Error", message: "Please select Category and enter Product Title!", type: "warning" });
      return;
    }
    if (isSubmittingProduct) return;
    const checked = withCheckedSizes({ ...productForm, suggestedPrice: productForm.price || productForm.suggestedPrice });
    if (checked.error) {
      showAlert({ title: "Check the thickness list", message: checked.error, type: "warning" });
      return;
    }

    setIsSubmittingProduct(true);
    try {
      await addMasterProduct({
        name: productForm.name.trim(),
        categoryId: productForm.categoryId,
        subCategoryId: productForm.subCategoryId || null,
        subCategoryName: productForm.subCategoryName || "",
        brand: productForm.brand.trim() || "Generic",
        type: productForm.type.trim() || "Standard",
        grade: (productForm.grade || "").trim() || "Standard Grade",
        unit: (checked.product.unit || "").trim() || "50kg Bag",
        customPacks: checked.product.customPacks || null,
        suggestedPrice: Number(checked.product.suggestedPrice) || 100,
        imageUrl: productForm.imageUrl || "",
        description: productForm.description?.trim() || null,
        addedBy: "Admin",
      });

      setProductForm({ name: "", categoryId: "", subCategoryId: "", subCategoryName: "", brand: "", type: "", grade: "", unit: "", price: "", stockQty: "", description: "", imageUrl: "", customPacks: null });
      setProductImageSlotCount(3);
      setShowProductForm(false);
      showAlert({ title: "Master Product Created", message: `Master product "${productForm.name.trim()}" saved to Database successfully!`, type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Failed to create master product: " + (err.message || err), type: "error" });
    } finally {
      setIsSubmittingProduct(false);
    }
  };

  // Edit modal open hone par existing images count ke hisaab se minimum 3 ya existing count set karte hain (upto 6)
  useEffect(() => {
    if (editingProduct) {
      const list = Array.isArray(editingProduct.images) && editingProduct.images.length > 0
        ? editingProduct.images.filter(Boolean)
        : (editingProduct.imageUrl || "").split(",").map((s) => s.trim()).filter(Boolean);
      setEditImageSlotCount(Math.min(6, Math.max(3, list.length)));
    } else {
      setEditImageSlotCount(3);
    }
  }, [editingProduct?.id]);

  // Edit modal me product ki images (upto 6) manage karne ke liye helper state
  const editingImages = useMemo(() => {
    if (!editingProduct) return ["", "", ""];
    const list = Array.isArray(editingProduct.images) && editingProduct.images.length > 0
      ? editingProduct.images.filter(Boolean)
      : (editingProduct.imageUrl || "").split(",").map((s) => s.trim()).filter(Boolean);

    const count = Math.min(6, Math.max(3, editImageSlotCount, list.length));
    const slots = [];
    for (let i = 0; i < count; i++) {
      const explicitVal = editingProduct[`img${i + 1}`];
      slots.push(explicitVal !== undefined ? explicitVal : (list[i] || ""));
    }
    return slots;
  }, [editingProduct, editImageSlotCount]);

  // Homepage hero carousel banners sorted by user-selected displayOrder sequence
  const sortedBanners = useMemo(() => {
    return [...(banners || [])].sort((a, b) => (Number(a.displayOrder) || 0) - (Number(b.displayOrder) || 0));
  }, [banners]);

  const handleEditImageSlotChange = (slotIdx, val) => {
    if (!editingProduct) return;
    const nextSlots = [...editingImages];
    nextSlots[slotIdx] = val;
    const validList = nextSlots.map((s) => (s || "").trim()).filter(Boolean);
    const updatedProps = {
      ...editingProduct,
      imageUrl: validList.join(", "),
      images: validList,
    };
    nextSlots.forEach((v, idx) => {
      updatedProps[`img${idx + 1}`] = v;
    });
    setEditingProduct(updatedProps);
  };

  const handleUpdateProductSubmit = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    const checked = withCheckedSizes(editingProduct);
    if (checked.error) {
      showAlert({ title: "Check the thickness list", message: checked.error, type: "warning" });
      return;
    }

    // Saari images (upto 6) ko clean karke combine karte hai
    const finalImgs = editingImages.map((s) => (s || "").trim()).filter(Boolean);
    const finalImageUrl = finalImgs.join(", ") || editingProduct.imageUrl || "";

    const prodToSave = {
      ...checked.product,
      imageUrl: finalImageUrl,
      images: finalImgs,
      description: editingProduct.description !== undefined ? (editingProduct.description?.trim() || null) : undefined,
    };
    for (let i = 1; i <= 6; i++) {
      delete prodToSave[`img${i}`];
    }

    setEditingProduct(null);

    try {
      const targetPrice = Number(prodToSave.suggestedPrice || prodToSave.price || 100);
      const prodId = prodToSave.id || prodToSave.masterProductId;
      const catObj = categories?.find((c) => c.id === prodToSave.categoryId);

      await updateMasterProduct(prodId, {
        ...prodToSave,
        categoryName: catObj?.name || prodToSave.categoryName,
        imageUrl: finalImageUrl,
        images: finalImgs,
        suggestedPrice: targetPrice,
        description: prodToSave.description,
      });
      showAlert({ title: "Product Updated", message: "Product details aur images successfully update ho gaye!", type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Failed to update master product: " + (err.message || err), type: "error" });
    }
  };

  const [deletingProductId, setDeletingProductId] = useState(null);

  const handleDeleteProduct = async (p) => {
    showConfirm({
      title: "Delete Product?",
      message: `Are you sure you want to delete "${p.name}"? This will also remove it from vendor listings.`,
      type: "danger",
      confirmText: "Yes, Delete",
      cancelText: "Cancel",
      onConfirm: async () => {
        setDeletingProductId(p.id);
        try {
          await removeMasterProduct(p.id);
          showAlert({ title: "Product Deleted", message: `Product "${p.name}" has been removed.`, type: "success" });
        } catch (err) {
          showAlert({ title: "Error", message: "Failed to delete product: " + (err.message || err), type: "error" });
        } finally {
          setDeletingProductId(null);
        }
      },
    });
  };

  const [isSubmittingCat, setIsSubmittingCat] = useState(false);

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setIsSubmittingCat(true);
    try {
      await addCategory({ name: catForm.name });
      setCatForm({ name: "" });
      setShowCatForm(false);
      showAlert({ title: "Category Added", message: `Category "${catForm.name}" created successfully!`, type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Error adding category: " + (err.message || err), type: "error" });
    } finally {
      setIsSubmittingCat(false);
    }
  };

  const handleUpdateCategorySubmit = async (e) => {
    e.preventDefault();
    if (!editingCategory) return;
    const catToSave = { ...editingCategory };
    setEditingCategory(null);
    showAlert({ title: "Category Updated", message: `Category "${catToSave.name}" updated successfully!`, type: "success" });
    try {
      await updateCategory(catToSave.id, catToSave);
    } catch (err) {
      console.warn("Background update category note:", err.message);
    }
  };

  const [isSubmittingRegion, setIsSubmittingRegion] = useState(false);

  const handleAddRegion = async (e) => {
    e.preventDefault();
    if (!regionForm.name.trim()) return;
    setIsSubmittingRegion(true);
    try {
      await addRegion({
        name: regionForm.name.trim(),
        state: regionForm.state || "Uttar Pradesh",
        baseDeliveryCharge: Number(regionForm.baseDeliveryCharge) || 49,
      });
      setRegionForm({ name: "", state: "Uttar Pradesh", baseDeliveryCharge: 49 });
      setShowRegionForm(false);
      showAlert({ title: "Region Added", message: `District Region "${regionForm.name.trim()}" saved to Database successfully!`, type: "success" });
    } catch (err) {
      showAlert({ title: "Error", message: "Error adding district region: " + (err.message || err), type: "error" });
    } finally {
      setIsSubmittingRegion(false);
    }
  };

  const handleUpdateRegionSubmit = async (e) => {
    e.preventDefault();
    if (!editingRegion) return;
    const regToSave = { ...editingRegion };
    setEditingRegion(null);
    showAlert({ title: "Region Updated", message: "District Region updated successfully!", type: "success" });
    try {
      await updateRegion(regToSave.id, regToSave);
    } catch (err) {
      console.warn("Background update region note:", err.message);
    }
  };

  const filteredListings = products.filter((p) => {
    const st = p.approvalStatus || (p.isActive ? "APPROVED" : "PENDING_REVIEW");
    if (listingFilter === "ALL") return true;
    return st === listingFilter;
  });

  const renderTableSkeleton = (cols = 5) => (
    <tbody className="divide-y divide-slate-100">
      {[1, 2, 3, 4].map((n) => (
        <tr key={n}>
          {Array.from({ length: cols }).map((_, i) => (
            <td key={i} className="py-4 px-4">
              <div className="h-3.5 bg-slate-200 rounded w-3/4" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );

  // Overview + menu badges (from data already loaded on this screen; no extra API calls)
  const statusCounts = (() => {
    if (platformSummary?.byStatus) return platformSummary.byStatus;
    return displayOrders.reduce((acc, o) => {
      const st = String(o.status || "PENDING").toUpperCase();
      acc[st] = (acc[st] || 0) + 1;
      return acc;
    }, {});
  })();
  const pendingListingsCount = products.filter(
    (p) => (p.approvalStatus || (p.isActive ? "APPROVED" : "PENDING_REVIEW")) === "PENDING_REVIEW"
  ).length;
  const pendingOrdersCount = Number(statusCounts.PENDING || 0);
  const pendingVendorsCount = vendors.filter((v) => String(v.status || "").toUpperCase() === "PENDING").length;
  const liveListingsCount = products.filter((p) => (p.approvalStatus || (p.isActive ? "APPROVED" : "PENDING_REVIEW")) === "APPROVED").length;
  const adminBadges = {
    Users: { count: totalCustomersCount, tone: "slate" },
    Listings: { count: pendingListingsCount, tone: "amber" },
    Orders: { count: pendingOrdersCount, tone: "brand" },
    Vendors: { count: pendingVendorsCount, tone: "amber" },
  };

  return (
    <AdminShell tab={tab} onTabChange={setTab} user={user} onLogout={logout} badges={adminBadges}>
        {/* OVERVIEW TAB */}
        {tab === "Overview" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-navy-950">
                  {(() => {
                    const h = new Date().getHours();
                    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
                  })()}
                  {user?.name ? `, ${user.name.split(" ")[0]}` : ""}
                </h1>
                <p className="text-sm text-slate-500">
                  {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} · Platform overview
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTab("District Reps (DR)")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-medium text-navy-950 ring-1 ring-slate-200 transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  Add district rep
                </button>
                <button
                  type="button"
                  onClick={() => setTab("Vendors")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-navy-950 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-navy-900 cursor-pointer"
                >
                  Manage vendors
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  label: "Revenue",
                  value: `₹${Number(liveTotalRevenue || 0).toLocaleString("en-IN")}`,
                  note: `${deliveredOrdersCount} delivered orders`,
                  icon: RupeeIcon,
                  tone: "text-emerald-600 bg-emerald-50",
                  to: "Orders",
                },
                {
                  label: "Orders",
                  value: Number(totalOrdersCount || 0).toLocaleString("en-IN"),
                  note: pendingOrdersCount ? `${pendingOrdersCount} waiting for vendors` : "No pending orders",
                  icon: ReceiptIcon,
                  tone: "text-sky-600 bg-sky-50",
                  to: "Orders",
                },
                {
                  label: "Customers",
                  value: Number(totalCustomersCount || 0).toLocaleString("en-IN"),
                  note: "Registered accounts",
                  icon: UsersIcon,
                  tone: "text-indigo-600 bg-indigo-50",
                  to: "Users",
                },
                {
                  label: "Live listings",
                  value: Number(liveListingsCount || 0).toLocaleString("en-IN"),
                  note: pendingListingsCount ? `${pendingListingsCount} waiting for review` : "All reviewed",
                  icon: BadgeCheckIcon,
                  tone: "text-amber-600 bg-amber-50",
                  to: "Listings",
                },
              ].map((k) => (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => setTab(k.to)}
                  className="group rounded-2xl bg-white p-4 text-left ring-1 ring-slate-200/80 transition-shadow hover:shadow-[0_12px_28px_-18px_rgba(15,23,42,0.35)] cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${k.tone}`}>
                      <k.icon className="h-4 w-4" />
                    </span>
                    <span className="truncate">{k.label}</span>
                    <ChevronRightIcon className="ml-auto h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
                  </div>
                  <p className="mt-2.5 truncate text-xl font-semibold tracking-tight text-navy-950 tabular-nums sm:text-2xl">{k.value}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{k.note}</p>
                </button>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {/* Needs attention */}
              <section className="rounded-2xl bg-white p-4 ring-1 ring-slate-200/80 sm:p-5">
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Needs attention</h2>
                {pendingListingsCount + pendingOrdersCount + pendingVendorsCount === 0 ? (
                  <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-3 text-sm text-emerald-800">All caught up. Nothing is waiting on you.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100">
                    {[
                      { n: pendingListingsCount, label: "listings to review", to: "Listings" },
                      { n: pendingVendorsCount, label: "vendor requests", to: "Vendors" },
                      { n: pendingOrdersCount, label: "orders not yet accepted", to: "Orders" },
                    ]
                      .filter((r) => r.n > 0)
                      .map((r) => (
                        <li key={r.label}>
                          <button
                            type="button"
                            onClick={() => setTab(r.to)}
                            className="group flex w-full items-center gap-3 py-3 text-left cursor-pointer"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                              <AlertIcon className="h-4 w-4" />
                            </span>
                            <span className="flex-1 text-sm text-slate-700">
                              <span className="font-semibold text-navy-950 tabular-nums">{r.n}</span> {r.label}
                            </span>
                            <ArrowRightIcon className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                          </button>
                        </li>
                      ))}
                  </ul>
                )}

                <h3 className="mt-5 text-xs font-medium text-slate-500">Coverage</h3>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                  {[
                    { label: "Regions", value: regions.length, icon: PinIcon },
                    { label: "District reps", value: drs.length, icon: UsersIcon },
                    { label: "Vendors", value: vendors.filter((v) => v.status === "APPROVED").length, icon: StoreIcon },
                  ].map((c) => (
                    <div key={c.label} className="rounded-xl bg-slate-50 px-2 py-2.5">
                      <dd className="text-lg font-semibold text-navy-950 tabular-nums">{c.value}</dd>
                      <dt className="text-[11px] text-slate-500">{c.label}</dt>
                    </div>
                  ))}
                </dl>
              </section>

              {/* Recent orders */}
              <section className="rounded-2xl bg-white ring-1 ring-slate-200/80 lg:col-span-2">
                <div className="flex items-center justify-between px-4 pt-4 sm:px-5">
                  <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Recent orders</h2>
                  <button type="button" onClick={() => setTab("Orders")} className="inline-flex items-center gap-0.5 text-sm font-medium text-brand-700 hover:text-brand-600 cursor-pointer">
                    All orders <ChevronRightIcon className="h-4 w-4" />
                  </button>
                </div>
                {displayOrders.length === 0 ? (
                  <p className="px-5 py-10 text-center text-sm text-slate-500">No orders yet.</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100">
                    {displayOrders.slice(0, 6).map((o) => {
                      const st = String(o.status || "PENDING").toUpperCase();
                      const tone =
                        st === "DELIVERED" || st === "COMPLETED"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                          : st === "CANCELLED"
                          ? "bg-slate-100 text-slate-600 ring-slate-500/20"
                          : st === "PENDING"
                          ? "bg-amber-50 text-amber-800 ring-amber-600/20"
                          : "bg-sky-50 text-sky-800 ring-sky-600/20";
                      return (
                        <li key={o.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-navy-950">{o.customer?.name || o.customerName || "Customer"}</p>
                            <p className="truncate text-xs text-slate-500">
                              <span className="font-mono">{formatShortId(o.id, "ORD")}</span> · {formatDateTimeIST(o.createdAt || o.date)}
                            </p>
                          </div>
                          <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset sm:inline-flex ${tone}`}>
                            {st.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                          </span>
                          <span className="w-20 shrink-0 text-right text-sm font-semibold text-navy-950 tabular-nums">
                            ₹{Number(o.totalAmount || o.total || 0).toLocaleString("en-IN")}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {/* Orders by status */}
                <div className="border-t border-slate-100 px-4 py-4 sm:px-5">
                  <h3 className="text-xs font-medium text-slate-500">Orders by status</h3>
                  {(() => {
                    const rows = [
                      ["PENDING", "Pending", "bg-amber-400"],
                      ["PROCESSING", "Processing", "bg-sky-500"],
                      ["OUT_FOR_DELIVERY", "Out for delivery", "bg-indigo-500"],
                      ["DELIVERED", "Delivered", "bg-emerald-500"],
                      ["COMPLETED", "Completed", "bg-teal-600"],
                      ["CANCELLED", "Cancelled", "bg-slate-300"],
                    ].map(([k, l, c]) => ({ k, l, c, n: Number(statusCounts[k] || 0) }));
                    const total = rows.reduce((t, r) => t + r.n, 0) || 1;
                    return (
                      <>
                        <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                          {rows.map((r) => (r.n ? <span key={r.k} className={r.c} style={{ width: `${(r.n / total) * 100}%` }} /> : null))}
                        </div>
                        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
                          {rows.map((r) => (
                            <li key={r.k} className="flex items-center gap-2 text-xs text-slate-600">
                              <span className={`h-2 w-2 rounded-full ${r.c}`} aria-hidden="true" />
                              <span className="flex-1">{r.l}</span>
                              <span className="font-medium text-navy-950 tabular-nums">{r.n}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    );
                  })()}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* USERS & CUSTOMERS TRACKING TAB */}
        {tab === "Users" && (
          <div className="space-y-4 font-sans">
            {/* Header & Quick Stats */}
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 flex items-center gap-2">
                  <span>Customers</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Registered customer accounts, their site addresses and order activity.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    fetchCloudData();
                    showAlert({ title: "Refreshing", message: "Loading the latest customer accounts and addresses.", type: "info" });
                  }}
                  className="bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-brand-200 shadow-2xs active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshIcon className="h-4 w-4" /> Refresh
                </button>
              </div>
            </div>

            {/* Customer Stats Breakdown */}
            {(() => {
              const customerUsers = users.filter((u) => !u.role || u.role === "CUSTOMER");
              const withAddresses = customerUsers.filter((u) => (u.addresses && u.addresses.length > 0) || u.address).length;
              const withOrders = customerUsers.filter((u) => (u.orders && u.orders.length > 0) || (u.ordersCount > 0)).length;

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-white border border-slate-200/90 rounded-xl p-3.5">
                    <p className="text-xs font-medium text-slate-500">Registered customers</p>
                    <p className="text-xl font-semibold text-navy-950 mt-0.5 tabular-nums">{totalCustomersCount}</p>
                  </div>
                  <div className="bg-white border border-slate-200/90 rounded-xl p-3.5">
                    <p className="text-xs font-medium text-slate-500">With a saved address</p>
                    <p className="text-xl font-semibold text-navy-950 mt-0.5 tabular-nums">{withAddresses}</p>
                  </div>
                  <div className="bg-white border border-slate-200/90 rounded-xl p-3.5">
                    <p className="text-xs font-medium text-slate-500">Have placed orders</p>
                    <p className="text-xl font-semibold text-navy-950 mt-0.5 tabular-nums">{withOrders}</p>
                  </div>
                </div>
              );
            })()}

            {/* Search Input */}
            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"><SearchIcon className="h-[1em] w-[1em]" /></span>
                <input
                  type="text"
                  placeholder="Search customer by name, mobile phone, address, city, or pincode..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-50 text-xs font-medium border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 outline-none focus:border-brand-500 focus:bg-white transition-all"
                />
              </div>
            </div>

            {/* Customers Table */}
            <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="whitespace-nowrap p-3.5 pl-4">Customer Details</th>
                      <th className="whitespace-nowrap p-3.5">Mobile Phone</th>
                      <th className="whitespace-nowrap p-3.5">Full Delivery Address</th>
                      <th className="whitespace-nowrap p-3.5">Orders & Activity</th>
                      <th className="whitespace-nowrap p-3.5">Registered Date</th>
                      <th className="whitespace-nowrap p-3.5 pr-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users
                      .filter((u) => !u.role || u.role === "CUSTOMER")
                      .filter((u) => {
                        const query = searchTerm.toLowerCase().trim();
                        if (!query) return true;
                        const uName = (u.name || "").toLowerCase();
                        const uPhone = (u.phone || "").toLowerCase();
                        const uDist = (u.district || u.city || "").toLowerCase();
                        const uAddr = (
                          Array.isArray(u.addresses)
                            ? u.addresses.map((a) => `${a.streetAddress || ""} ${a.area || ""} ${a.city || ""} ${a.pincode || ""}`).join(" ")
                            : u.address || ""
                        ).toLowerCase();
                        return uName.includes(query) || uPhone.includes(query) || uDist.includes(query) || uAddr.includes(query);
                      })
                      .map((u, idx) => {
                        const resolvedAddress = (() => {
                          if (Array.isArray(u.addresses) && u.addresses.length > 0) {
                            const addr = u.addresses[0];
                            const parts = [
                              addr.houseNo || addr.streetAddress || addr.address,
                              addr.area || addr.landmark,
                              addr.city || addr.district || u.district,
                              addr.state || "Uttar Pradesh",
                              addr.pincode,
                            ].filter(Boolean);
                            if (parts.length > 0) return parts.join(", ");
                          }
                          if (Array.isArray(u.orders) && u.orders.length > 0) {
                            const lastOrder = u.orders[0];
                            if (lastOrder.address) {
                              if (typeof lastOrder.address === "string") return lastOrder.address;
                              if (typeof lastOrder.address === "object") {
                                const a = lastOrder.address;
                                return [a.street || a.address, a.city || a.district, a.pincode].filter(Boolean).join(", ");
                              }
                            }
                          }
                          if (u.address) return u.address;
                          if (u.district) return `${u.district}, Uttar Pradesh`;
                          return "Address Not Added Yet";
                        })();

                        const orderCount = Array.isArray(u.orders) ? u.orders.length : (u.ordersCount || 0);

                        return (
                          <tr key={u.id || idx} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-3.5 pl-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 font-semibold text-xs flex items-center justify-center border border-brand-200 shrink-0">
                                  {(u.name || u.phone || "C").charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <p className="font-semibold text-navy-900 text-xs tracking-tight">{u.name || "Customer Account"}</p>
                                  <p className="text-[11px] text-slate-400 font-mono">{formatShortId(u.id, "CUS")}</p>
                                </div>
                              </div>
                            </td>
                            <td className="p-3.5 font-bold text-slate-800 font-mono">
                              {u.phone}
                            </td>
                            <td className="p-3.5 max-w-xs">
                              <div className="flex items-start gap-1.5 text-xs text-navy-900 font-medium leading-snug">
                                <span className="text-sm shrink-0"><PinIcon className="h-[1em] w-[1em]" /></span>
                                <span className={resolvedAddress === "Address Not Added Yet" ? "text-slate-400 italic" : "font-bold text-slate-800"}>
                                  {resolvedAddress}
                                </span>
                              </div>
                            </td>
                            <td className="p-3.5">
                              <div className="flex items-center gap-2 text-[11px] font-bold">
                                <span className="bg-emerald-50 text-emerald-800 px-2.5 py-0.5 rounded border border-emerald-200">
                                  {orderCount} Orders
                                </span>
                              </div>
                            </td>
                            <td className="p-3.5 text-slate-500 font-medium text-[11px]">
                              {u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Recently"}
                            </td>
                            <td className="p-3.5 pr-4 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <a
                                  href={`tel:${u.phone}`}
                                  className="inline-flex items-center gap-1 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold text-[11px] px-2.5 py-1.5 rounded-lg border border-brand-200 transition-colors"
                                >
                                  Call
                                </a>
                                <button
                                  type="button"
                                  disabled={deletingUserId === u.id}
                                  onClick={() => handleDeleteCustomer(u)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                                >
                                  {deletingUserId === u.id ? (
                                    <>
                                      <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                                      Deleting...
                                    </>
                                  ) : (
                                    "Delete"
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    {users.filter((u) => !u.role || u.role === "CUSTOMER").length > 0 &&
                      searchTerm.trim() &&
                      users
                        .filter((u) => !u.role || u.role === "CUSTOMER")
                        .every((u) => {
                          const q = searchTerm.toLowerCase().trim();
                          const uName = (u.name || "").toLowerCase();
                          const uPhone = (u.phone || "").toLowerCase();
                          const uDist = (u.district || u.city || "").toLowerCase();
                          const uAddr = (
                            Array.isArray(u.addresses)
                              ? u.addresses.map((a) => `${a.streetAddress || ""} ${a.area || ""} ${a.city || ""} ${a.pincode || ""}`).join(" ")
                              : u.address || ""
                          ).toLowerCase();
                          return !(uName.includes(q) || uPhone.includes(q) || uDist.includes(q) || uAddr.includes(q));
                        }) && (
                        <tr>
                          <td colSpan={6} className="p-10 text-center text-sm text-slate-500">
                            No customers match “{searchTerm.trim()}”.
                          </td>
                        </tr>
                      )}
                    {users.filter((u) => !u.role || u.role === "CUSTOMER").length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-sm text-slate-500">
                          No customer accounts yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <LoadMoreButton
                hasMore={Boolean(usersPage?.hasMore)}
                loading={loadingMoreUsers}
                onClick={loadMoreUsers}
                label="Load more customers"
              />
            </div>
          </div>
        )}

        {/* DISTRICT REPS (DR) TAB  hai ye */}
        {tab === "District Reps (DR)" && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-slate-50/50">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">District reps</h2>
                <p className="text-xs text-slate-500 mt-0.5">Each DR onboards vendors and approves listings in their district.</p>
              </div>
              <button
                onClick={() => setShowDrForm((v) => !v)}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98] cursor-pointer sm:self-auto"
              >
                <PlusIcon className="h-4 w-4" /> Assign new DR
              </button>
            </div>

            {showDrForm && (
              <form onSubmit={handleCreateDr} className="p-5 border-b border-slate-200 bg-brand-50/30 space-y-4">
                <h4 className="font-bold text-navy-900 text-xs">Assign District Representative Credentials</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">DR Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ramesh Sharma"
                      value={drForm.name}
                      onChange={(e) => setDrForm({ ...drForm, name: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Assigned Mobile Number *</label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={drForm.phone}
                      onChange={(e) => setDrForm({ ...drForm, phone: e.target.value.replace(/\D/g, "") })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Set DR Login Password *</label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Password (min 8 characters)"
                      value={drForm.password || ""}
                      onChange={(e) => setDrForm({ ...drForm, password: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Assign District / Region *</label>
                    <select
                      required
                      value={drForm.regionId}
                      onChange={(e) => setDrForm({ ...drForm, regionId: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-bold"
                    >
                      <option value="">-- Select District --</option>
                      {regions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.state})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowDrForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl">Cancel</button>
                  <button
                    type="submit"
                    disabled={isSubmittingDr}
                    className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl shadow-xs hover:bg-brand-600 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmittingDr ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        Saving DR Access...
                      </>
                    ) : (
                      "Save DR Access"
                    )}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                    <th className="whitespace-nowrap py-3 px-4">DR Representative</th>
                    <th className="whitespace-nowrap py-3 px-4">Assigned Mobile</th>
                    <th className="whitespace-nowrap py-3 px-4">Assigned District</th>
                    <th className="whitespace-nowrap py-3 px-4">Status</th>
                    <th className="whitespace-nowrap py-3 px-4">Onboarded Stats</th>
                    <th className="whitespace-nowrap py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                {productsLoading ? (
                  renderTableSkeleton(6)
                ) : (
                  <tbody className="divide-y divide-slate-100">
                    {drs.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/80 transition-colors duration-150">
                        <td className="py-3.5 px-4 font-bold text-navy-900">{d.name}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-700">{d.phone}</td>
                        <td className="py-3.5 px-4">
                          <span className="bg-slate-100 text-slate-800 font-bold px-2.5 py-0.5 rounded text-[11px]">
                            {d.regionName}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${STATUS_STYLE[d.status]}`}>
                            {d.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {d.vendorCount || 0} Vendors · {d.productCount || 0} Products
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setEditingDr({ ...d })}
                              className="text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              disabled={togglingDrId === d.id}
                              onClick={async () => {
                                if (togglingDrId) return;
                                setTogglingDrId(d.id);
                                try {
                                  await toggleDrActive(d.id);
                                } finally {
                                  setTogglingDrId(null);
                                }
                              }}
                              className={`min-w-[90px] text-xs font-semibold px-3 py-1.5 rounded-lg border active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-1.5 ${
                                togglingDrId === d.id
                                  ? "bg-slate-100 text-slate-500 border-slate-300 cursor-wait pointer-events-none"
                                  : d.status === "ACTIVE"
                                  ? "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100 cursor-pointer"
                                  : "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 shadow-2xs cursor-pointer"
                              }`}
                            >
                              {togglingDrId === d.id ? (
                                <>
                                  <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                  <span>Saving...</span>
                                </>
                              ) : d.status === "ACTIVE" ? (
                                "Deactivate"
                              ) : (
                                "Activate"
                              )}
                            </button>
                            <button
                              disabled={deletingDrId === d.id}
                              onClick={() => handleDeleteDr(d)}
                              className="text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                            >
                              {deletingDrId === d.id ? (
                                <>
                                  <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                                  <span>Deleting...</span>
                                </>
                              ) : (
                                "Delete"
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                )}
              </table>
            </div>
          </div>
        )}

        {/* VENDORS TAB */}
        {tab === "Vendors" && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-slate-50/50">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Vendors</h2>
                <p className="text-xs text-slate-500 mt-0.5">Approve, edit, suspend or remove vendors. Approved vendors sign in with their mobile number and password.</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => setShowVendorForm(true)}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98] cursor-pointer"
                >
                  <PlusIcon className="h-4 w-4" /> Add vendor
                </button>
              </div>
            </div>

            {/* Admin Add Vendor Modal / Form */}
            {showVendorForm && (
              <form onSubmit={handleAddVendorSubmit} className="p-5 bg-slate-50 border-b border-slate-200 space-y-4">
                <h3 className="font-semibold text-navy-900 text-xs">Add New Vendor Partner</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Shop / Business Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Shree Cement Traders"
                      value={vendorForm.shopName}
                      onChange={(e) => setVendorForm({ ...vendorForm, shopName: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Owner Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Rakesh Gupta"
                      value={vendorForm.ownerName}
                      onChange={(e) => setVendorForm({ ...vendorForm, ownerName: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Mobile Phone *</label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={vendorForm.phone}
                      onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value.replace(/\D/g, "") })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Assign District *</label>
                    <select
                      required
                      value={vendorForm.regionId}
                      onChange={(e) => setVendorForm({ ...vendorForm, regionId: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500"
                    >
                      <option value="">-- Select District --</option>
                      {regions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.state})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Set Login Password *</label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      placeholder="Password (min 8 characters)"
                      value={vendorForm.password}
                      onChange={(e) => setVendorForm({ ...vendorForm, password: e.target.value })}
                      className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowVendorForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl active:scale-[0.98] transition-all duration-200 cursor-pointer">Cancel</button>
                  <button
                    type="submit"
                    disabled={isSubmittingVendor}
                    className="px-5 py-2 text-xs font-bold text-white bg-brand-600 rounded-xl shadow-xs hover:bg-brand-700 active:scale-[0.98] transition-all duration-200 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmittingVendor ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        Saving Vendor...
                      </>
                    ) : (
                      "Save Vendor Partner"
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Filter Pills for Vendors: All, Pending Requests, Approved, Suspended */}
            {(() => {
              const pendingCount = vendors.filter((v) => v.status === "PENDING").length;
              const approvedCount = vendors.filter((v) => v.status === "APPROVED").length;
              const suspendedCount = vendors.filter((v) => v.status === "SUSPENDED").length;

              const filteredVendors = vendors.filter((v) => {
                if (vendorStatusTabFilter === "PENDING") return v.status === "PENDING";
                if (vendorStatusTabFilter === "APPROVED") return v.status === "APPROVED";
                if (vendorStatusTabFilter === "SUSPENDED") return v.status === "SUSPENDED";
                return true;
              });

              return (
                <>
                  <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-slate-50/30">
                    <button
                      type="button"
                      onClick={() => setVendorStatusTabFilter("ALL")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        vendorStatusTabFilter === "ALL"
                          ? "bg-navy-900 text-white shadow-2xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      All Partners ({vendors.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVendorStatusTabFilter("PENDING")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        vendorStatusTabFilter === "PENDING"
                          ? "bg-amber-600 text-white shadow-2xs"
                          : "bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
                      }`}
                    >
                      <span>Pending Requests</span>
                      {pendingCount > 0 && (
                        <span className={`px-1.5 py-0.2 rounded-full text-[11px] font-semibold ${
                          vendorStatusTabFilter === "PENDING" ? "bg-white text-amber-700" : "bg-amber-600 text-white"
                        }`}>
                          {pendingCount}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVendorStatusTabFilter("APPROVED")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        vendorStatusTabFilter === "APPROVED"
                          ? "bg-emerald-600 text-white shadow-2xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      Approved ({approvedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVendorStatusTabFilter("SUSPENDED")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        vendorStatusTabFilter === "SUSPENDED"
                          ? "bg-rose-600 text-white shadow-2xs"
                          : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      Suspended ({suspendedCount})
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                          <th className="whitespace-nowrap py-3 px-4">Shop Name</th>
                          <th className="whitespace-nowrap py-3 px-4">Owner & Mobile</th>
                          <th className="whitespace-nowrap py-3 px-4">District</th>
                          <th className="whitespace-nowrap py-3 px-4">Products Added</th>
                          <th className="whitespace-nowrap py-3 px-4">Status</th>
                          <th className="whitespace-nowrap py-3 px-4">Commission Rate</th>
                          <th className="whitespace-nowrap py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      {productsLoading ? (
                        renderTableSkeleton(7)
                      ) : filteredVendors.length === 0 ? (
                        <tbody>
                          <tr>
                            <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                              {vendorStatusTabFilter === "PENDING"
                                ? "No pending partner registration requests at this time."
                                : "No vendors match the selected filter."}
                            </td>
                          </tr>
                        </tbody>
                      ) : (
                        <tbody className="divide-y divide-slate-100">
                          {filteredVendors.map((v) => {
                            const vItemCount = products.filter(
                              (p) => p.vendorId === v.id || (p.vendorName || "").toLowerCase() === (v.shopName || "").toLowerCase()
                            ).length;

                            return (
                        <tr key={v.id} className="hover:bg-slate-50/80 transition-colors duration-150">
                          <td className="py-3.5 px-4 font-bold text-navy-900">{v.shopName}</td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-800">{v.ownerName}</p>
                            <p className="text-[11px] text-slate-500">{v.phone}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-semibold">
                              {v.regionName}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-navy-900">
                            <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[11px]">
                              {vItemCount} Items
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${STATUS_STYLE[v.status]}`}>
                              {v.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-navy-900">{v.commissionRate || 10}%</td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setEditingVendor({ ...v })}
                                className="text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer"
                              >
                                Edit
                              </button>
                              {v.status !== "APPROVED" && (
                                <button
                                  disabled={updatingVendorStatus?.id === v.id}
                                  onClick={() => handleToggleVendorStatus(v.id, "APPROVED")}
                                  className="text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-2.5 py-1.5 shadow-2xs active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1 min-w-[75px] justify-center"
                                >
                                  {updatingVendorStatus?.id === v.id && updatingVendorStatus?.action === "APPROVED" ? (
                                    <>
                                      <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                      <span>Approving...</span>
                                    </>
                                  ) : (
                                    "Approve"
                                  )}
                                </button>
                              )}
                              {v.status !== "SUSPENDED" && (
                                <button
                                  disabled={updatingVendorStatus?.id === v.id}
                                  onClick={() => handleToggleVendorStatus(v.id, "SUSPENDED")}
                                  className="text-[11px] font-semibold border border-amber-300 text-amber-700 hover:bg-amber-50 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1 min-w-[75px] justify-center"
                                >
                                  {updatingVendorStatus?.id === v.id && updatingVendorStatus?.action === "SUSPENDED" ? (
                                    <>
                                      <span className="w-3 h-3 border-2 border-amber-700 border-t-transparent rounded-full animate-spin"></span>
                                      <span>Suspending...</span>
                                    </>
                                  ) : (
                                    "Suspend"
                                  )}
                                </button>
                              )}
                              <button
                                disabled={deletingVendorId === v.id}
                                onClick={() => handleDeleteVendor(v)}
                                className="text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                              >
                                {deletingVendorId === v.id ? (
                                  <>
                                    <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin"></span>
                                    Deleting...
                                  </>
                                ) : (
                                  "Delete"
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                )}
              </table>
            </div>
          </>
        );
      })()}
    </div>
  )}

        {/* PRODUCTS TAB */}
        {tab === "Products" && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-slate-50/50">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950">Master products</h2>
                <p className="text-xs text-slate-500 mt-0.5">The shared catalog vendors pick from when they list products.</p>
              </div>
              <button onClick={() => setShowProductForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 self-start sm:self-auto rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98] cursor-pointer">
                <PlusIcon className="h-4 w-4" /> New product
              </button>
            </div>

            {showProductForm && (() => {
              const selectedCatObj = categories.find((c) => c.id === productForm.categoryId);
              const activeSpec = getCategorySpec(selectedCatObj?.name || "");

              return (
                <form onSubmit={handleAddProduct} className="p-5 border-b border-slate-200 bg-brand-50/30 space-y-4">
                  {/* Category Header Badge */}
                  {productForm.categoryId && (
                    <div className="flex items-center justify-between p-2.5 rounded-xl border bg-white shadow-xs">
                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${activeSpec.badgeColor}`}>
                          {activeSpec.label}
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium">
                          Smart form adapted for <strong className="text-slate-800">{activeSpec.label}</strong> specifications.
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-400 font-mono">
                        Mode: {activeSpec.categoryType}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Product Category *</label>
                      <select
                        required
                        value={productForm.categoryId}
                        onChange={(e) => {
                          const catId = e.target.value;
                          const cat = categories.find((c) => c.id === catId);
                          const spec = getCategorySpec(cat?.name || "");
                          setProductForm({
                            ...productForm,
                            categoryId: catId,
                            subCategoryId: "",
                            subCategoryName: "",
                            unit: spec.defaultUnit || "Unit",
                            suggestedPrice: productForm.suggestedPrice || spec.defaultSuggestedPrice || "",
                            brand: productForm.brand || (spec.brandPresets ? spec.brandPresets[0] : ""),
                            type: productForm.type || (spec.typePresets ? spec.typePresets[0] : ""),
                            grade: productForm.grade || (spec.gradePresets ? spec.gradePresets[0] : ""),
                            customPacks: spec.availablePackSizes
                              ? { availablePackSizes: [...spec.availablePackSizes] }
                              : spec.sizePricing
                              ? { sizeRates: emptyRatesFor(spec) }
                              : null,
                          });
                        }}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-medium"
                      >
                        <option value="">-- Select Category --</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Subcategory (e.g. Interior / Exterior)</label>
                      <select
                        value={productForm.subCategoryId || productForm.subCategoryName || ""}
                        disabled={!productForm.categoryId}
                        onChange={(e) => {
                          const val = e.target.value;
                          const matched = subCategories.find(
                            (sc) => sc.categoryId === productForm.categoryId && (sc.id === val || sc.name === val)
                          );
                          setProductForm({
                            ...productForm,
                            subCategoryId: matched ? matched.id : "",
                            subCategoryName: matched ? matched.name : val,
                          });
                        }}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-medium disabled:opacity-50"
                      >
                        <option value="">-- Auto / None --</option>
                        {subCategories
                          .filter((sc) => sc.categoryId === productForm.categoryId)
                          .map((sc) => (
                            <option key={sc.id} value={sc.id}>{sc.name}</option>
                          ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-navy-900 mb-1">Product Title / Name *</label>
                      <input
                        type="text"
                        required
                        placeholder={activeSpec.titlePlaceholder || "e.g. Product Title"}
                        value={productForm.name}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-bold"
                      />
                    </div>
                  </div>

                  {/* Brand, Dynamic Type, Dynamic Grade */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Brand Name</label>
                      <input
                        type="text"
                        placeholder={activeSpec.brandPresets ? `e.g. ${activeSpec.brandPresets[0]}` : "e.g. Brand"}
                        value={productForm.brand}
                        onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                      />
                      {activeSpec.brandPresets && activeSpec.brandPresets.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5 max-h-16 overflow-y-auto no-scrollbar">
                          {activeSpec.brandPresets.slice(0, 6).map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setProductForm((f) => ({ ...f, brand: b }))}
                              className={`text-[11px] px-1.5 py-0.5 rounded border transition-all cursor-pointer font-medium ${
                                productForm.brand === b
                                  ? "bg-brand-50 border-brand-300 text-brand-700 font-bold"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">{activeSpec.typeLabel || "Product Type"}</label>
                      <input
                        type="text"
                        placeholder={activeSpec.typePresets ? `e.g. ${activeSpec.typePresets[0]}` : "e.g. Standard"}
                        value={productForm.type}
                        onChange={(e) => setProductForm({ ...productForm, type: e.target.value })}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                      />
                      {activeSpec.typePresets && activeSpec.typePresets.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5 max-h-16 overflow-y-auto no-scrollbar">
                          {activeSpec.typePresets.slice(0, 5).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setProductForm((f) => ({ ...f, type: t }))}
                              className={`text-[11px] px-1.5 py-0.5 rounded border transition-all cursor-pointer font-medium ${
                                productForm.type === t
                                  ? "bg-brand-50 border-brand-300 text-brand-700 font-bold"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">{activeSpec.gradeLabel || "Grade / Specification"}</label>
                      <input
                        type="text"
                        placeholder={activeSpec.gradePresets ? `e.g. ${activeSpec.gradePresets[0]}` : "e.g. Standard Grade"}
                        value={productForm.grade}
                        onChange={(e) => setProductForm({ ...productForm, grade: e.target.value })}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                      />
                      {activeSpec.gradePresets && activeSpec.gradePresets.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5 max-h-16 overflow-y-auto no-scrollbar">
                          {activeSpec.gradePresets.slice(0, 5).map((g) => (
                            <button
                              key={g}
                              type="button"
                              onClick={() => setProductForm((f) => ({ ...f, grade: g }))}
                              className={`text-[11px] px-1.5 py-0.5 rounded border transition-all cursor-pointer font-medium ${
                                productForm.grade === g
                                  ? "bg-amber-50 border-amber-300 text-amber-800 font-bold"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Category-Specific Extra Attributes (Paint Pack Sizes / Steel Diameters / Tile Sizes / Pipe Sizes) */}
                  {activeSpec.availablePackSizes && (
                    <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-200">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-purple-950">
                          Paint Variant Pack Sizes (Select available volumes for this product)
                        </label>
                        <span className="text-[11px] text-purple-700 font-semibold">Saved in Master Spec</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {activeSpec.availablePackSizes.map((pack) => {
                          const selectedPacks = productForm.customPacks?.availablePackSizes || [];
                          const isSelected = selectedPacks.includes(pack);
                          return (
                            <button
                              key={pack}
                              type="button"
                              onClick={() => {
                                const next = isSelected
                                  ? selectedPacks.filter((p) => p !== pack)
                                  : [...selectedPacks, pack];
                                setProductForm({
                                  ...productForm,
                                  customPacks: { ...productForm.customPacks, availablePackSizes: next },
                                });
                              }}
                              className={`text-xs px-3 py-1.5 rounded-lg border font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                isSelected
                                  ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                                  : "bg-white text-purple-900 border-purple-200 hover:bg-purple-100/50"
                              }`}
                            >
                              <span>{isSelected ? "\u2713" : "+"}</span>
                              <span>{pack}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {activeSpec.sizePricing && (
                    <div className="space-y-2">
                      <PriceByThicknessToggle
                        loose={Boolean(activeSpec.loosePricing)}
                        checked={Boolean(productForm.customPacks?.sizeRates)}
                        onChange={(on) => setProductForm((f) => ({ ...f, customPacks: on ? { ...f.customPacks, sizeRates: emptyRatesFor(activeSpec) } : null }))}
                      />
                      {productForm.customPacks?.sizeRates && (
                        <TmtSizeEditor
                          value={productForm.customPacks.sizeRates}
                          onChange={(sizeRates) => setProductForm((f) => ({ ...f, customPacks: { ...f.customPacks, sizeRates } }))}
                        />
                      )}
                    </div>
                  )}

                  {activeSpec.tileSizes && (
                    <div className="p-3 bg-teal-50/70 rounded-xl border border-teal-200">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-teal-950">
                          Standard Tile Dimensions (Click to append to Product Title)
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSpec.tileSizes.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => {
                              let name = productForm.name;
                              if (!name.includes(sz)) {
                                name = name ? `${name} (${sz})` : `Vitrified Floor Tiles (${sz})`;
                              }
                              setProductForm((f) => ({ ...f, name, customPacks: { ...f.customPacks, tileSize: sz } }));
                            }}
                            className="text-xs px-2.5 py-1 rounded-lg border border-teal-200 bg-white hover:bg-teal-100 text-teal-900 font-bold cursor-pointer transition-all active:scale-95"
                          >
                            + {sz}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeSpec.pipeSizes && (
                    <div className="p-3 bg-cyan-50/70 rounded-xl border border-cyan-200">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-bold text-cyan-950">
                          Pipe Diameter / Bore Size (Click to append to Product Title)
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSpec.pipeSizes.map((psz) => (
                          <button
                            key={psz}
                            type="button"
                            onClick={() => {
                              let name = productForm.name;
                              if (!name.includes(psz)) {
                                name = name ? `${name} ${psz}` : `CPVC Pipe ${psz}`;
                              }
                              setProductForm((f) => ({ ...f, name, customPacks: { ...f.customPacks, pipeSize: psz } }));
                            }}
                            className="text-xs px-2.5 py-1 rounded-lg border border-cyan-200 bg-white hover:bg-cyan-100 text-cyan-900 font-bold cursor-pointer transition-all active:scale-95"
                          >
                            + {psz}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Unit Packaging, Suggested Price, Stock Quantity */}
                  {!productForm.customPacks?.sizeRates && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-navy-900">{activeSpec.unitLabel || "Unit Packaging"}</label>
                      </div>
                      <input
                        type="text"
                        placeholder={activeSpec.defaultUnit || "e.g. 50kg Bag, 20L Bucket, Box"}
                        value={productForm.unit !== undefined ? productForm.unit : ""}
                        onChange={(e) => setProductForm({ ...productForm, unit: e.target.value })}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                      />
                      {activeSpec.unitPresets && activeSpec.unitPresets.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {activeSpec.unitPresets.map((u) => (
                            <button
                              key={u}
                              type="button"
                              onClick={() => setProductForm((f) => ({ ...f, unit: u }))}
                              className={`text-[11px] px-1.5 py-0.5 rounded border transition-all cursor-pointer font-medium ${
                                productForm.unit === u
                                  ? "bg-brand-50 border-brand-300 text-brand-700 font-bold"
                                  : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {u}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Suggested Price (₹) *</label>
                      <input
                        type="number"
                        required
                        placeholder={activeSpec.defaultSuggestedPrice ? `e.g. ${activeSpec.defaultSuggestedPrice}` : "e.g. 390"}
                        value={productForm.suggestedPrice || productForm.price || ""}
                        onChange={(e) => setProductForm({ ...productForm, suggestedPrice: e.target.value, price: e.target.value })}
                        className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-brand-500 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Stock Quantity</label>
                      <input type="number" placeholder="e.g. 100" value={productForm.stockQty || ""} onChange={(e) => setProductForm({ ...productForm, stockQty: e.target.value })} className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold" />
                    </div>
                  </div>
                  )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-navy-900">
                      Product Images (1 to 6 Images for Interactive Slider)
                    </label>
                    <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                      {Math.max(1, (productForm.imageUrl || "").split(",").map((s) => s.trim()).filter(Boolean).length)} / {productImageSlotCount} Slots Filled
                    </span>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-2 mb-2 no-scrollbar">
                    {PRESET_IMAGES.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          const currentList = (productForm.imageUrl || "").split(",").map(s => s.trim()).filter(Boolean);
                          if (!currentList.includes(preset.url)) {
                            const newList = [...currentList, preset.url].slice(0, 6);
                            setProductImageSlotCount((c) => Math.min(6, Math.max(c, newList.length)));
                            setProductForm({ ...productForm, imageUrl: newList.join(", ") });
                          }
                        }}
                        className="px-3 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-brand-50 hover:border-brand-300 text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        + {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {Array.from({ length: productImageSlotCount }).map((_, slotIdx) => {
                      const parts = (productForm.imageUrl || "").split(",").map((s) => s.trim());
                      const slotVal = parts[slotIdx] || "";
                      const isRequired = slotIdx === 0;
                      const placeholder = slotIdx === 0 ? "Main Image 1 URL *" : `Image ${slotIdx + 1} URL (Optional)`;

                      return (
                        <div key={slotIdx} className="flex items-center gap-2.5 bg-slate-50 p-2 rounded-xl border border-slate-200">
                          <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0 flex items-center justify-center">
                            {slotVal && slotVal.trim() ? (
                              <img
                                src={slotVal}
                                alt={`Slot ${slotIdx + 1}`}
                                className="w-full h-full object-cover"
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            ) : (
                              <span className="text-[11px] text-slate-400 font-semibold">
                                #{slotIdx + 1}
                              </span>
                            )}
                          </div>

                          <div className="flex-1">
                            <input
                              type="url"
                              placeholder={placeholder}
                              required={isRequired}
                              value={slotVal}
                              onChange={(e) => {
                                const nextParts = [...parts];
                                nextParts[slotIdx] = e.target.value;
                                setProductForm({ ...productForm, imageUrl: nextParts.filter(Boolean).join(", ") });
                              }}
                              className="w-full bg-white text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none font-medium font-mono text-[11px] focus:border-brand-500"
                            />
                          </div>

                          {slotVal ? (
                            <button
                              type="button"
                              onClick={() => {
                                const nextParts = [...parts];
                                nextParts[slotIdx] = "";
                                setProductForm({ ...productForm, imageUrl: nextParts.filter(Boolean).join(", ") });
                              }}
                              className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg text-xs cursor-pointer hover:bg-rose-50"
                              title="Clear image"
                            >
                              <CloseIcon className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {productImageSlotCount < 6 && (
                    <button
                      type="button"
                      onClick={() => setProductImageSlotCount((c) => Math.min(6, c + 1))}
                      className="mt-2.5 w-full py-2 px-3 border border-dashed border-brand-300 hover:border-brand-500 bg-brand-50/50 hover:bg-brand-50 text-brand-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]"
                    >
                      <span>+ Add More Image ({productImageSlotCount}/6)</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1">Product Description (Optional)</label>
                  <textarea
                    rows={3}
                    placeholder="Enter detailed product specifications, material grade, usage guidelines, etc."
                    value={productForm.description || ""}
                    onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                    className="w-full bg-white text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-brand-500 font-medium resize-y"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={() => setShowProductForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50">Cancel</button>
                  <button
                    type="submit"
                    disabled={isSubmittingProduct}
                    className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl shadow-xs hover:bg-brand-600 disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                  >
                    {isSubmittingProduct ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving Master Product...</span>
                      </>
                    ) : (
                      "Save Master Product"
                    )}
                  </button>
                </div>
              </form>
            );
          })()}

            {/* MASTER PRODUCT CATALOG */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                    <th className="whitespace-nowrap py-3 px-4">Product Details</th>
                    <th className="whitespace-nowrap py-3 px-4">Category & Brand</th>
                    <th className="whitespace-nowrap py-3 px-4">Type & Grade</th>
                    <th className="whitespace-nowrap py-3 px-4">Suggested Price</th>
                    <th className="whitespace-nowrap py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                {productsLoading ? (
                  renderTableSkeleton(5)
                ) : (
                  <tbody className="divide-y divide-slate-100">
                    {masterProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={cleanProductImage(p)}
                              alt={p.name}
                              className="w-10 h-10 object-cover rounded-lg border border-slate-200 shrink-0"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = cleanProductImage(null, p?.categoryName || p?.category, p?.name);
                              }}
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="font-medium text-navy-950">{p.name}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] text-slate-400">{formatShortId(p.id, "PRD")}</span>
                              </div>
                              <p className="text-[11px] text-slate-400">Packaging: {p.unit}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-semibold">
                            {p.categoryName}
                          </span>
                          <p className="text-slate-700 font-medium mt-0.5">{p.brand}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-slate-800">{p.type}</p>
                          <div className="flex flex-wrap gap-1 mt-0.5 items-center">
                            {p.grade && (
                              <span className="bg-slate-100 text-slate-700 text-[11px] font-medium px-1.5 py-0.5 rounded-md inline-block whitespace-nowrap">
                                {p.grade}
                              </span>
                            )}
                            {p.customPacks?.availablePackSizes && Array.isArray(p.customPacks.availablePackSizes) && (
                              <span className="bg-purple-50 text-purple-700 text-[11px] font-bold px-1.5 py-0.5 rounded border border-purple-200 inline-block" title={p.customPacks.availablePackSizes.join(", ")}>
                                {p.customPacks.availablePackSizes.length} Pack Sizes
                              </span>
                            )}
                            {p.customPacks?.sizeRates && (
                              <span className="bg-blue-50 text-blue-700 text-[11px] font-bold px-1.5 py-0.5 rounded border border-blue-200 inline-block tabular-nums">
                                {isLoose(p.customPacks.sizeRates)
                                  ? p.customPacks.sizeRates.sizes.map((s) => sizeText("CFT", s.mm) || "Loose, one rate").join(", ")
                                  : `${p.customPacks.sizeRates.sizes.map((s) => s.mm).join(", ")} mm`}
                              </span>
                            )}
                            {p.customPacks?.diameter && !p.customPacks?.sizeRates && (
                              <span className="bg-blue-50 text-blue-700 text-[11px] font-bold px-1.5 py-0.5 rounded border border-blue-200 inline-block">
                                {p.customPacks.diameter}
                              </span>
                            )}
                            {p.customPacks?.tileSize && (
                              <span className="bg-teal-50 text-teal-700 text-[11px] font-bold px-1.5 py-0.5 rounded border border-teal-200 inline-block">
                                {p.customPacks.tileSize}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {p.customPacks?.sizeRates && <span className="text-[11px] text-slate-500">From </span>}
                          <span className="font-semibold text-navy-950 text-sm tabular-nums">₹{Number(p.suggestedPrice || p.price || 0).toLocaleString("en-IN")}</span>
                          <span className="text-[11px] text-slate-500"> /{p.unit}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                const defaultDesc = `High-quality certified ${p.name || "Product"} by ${p.brand || "Authorized Brand"}. Supplied directly via BuildCity Certified Delivery Network.`;
                                setEditingProduct({
                                  ...p,
                                  description: (p.description && p.description.trim()) ? p.description : defaultDesc,
                                });
                              }}
                              className="text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              disabled={deletingProductId === p.id}
                              onClick={() => handleDeleteProduct(p)}
                              className="text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-50"
                            >
                              {deletingProductId === p.id ? "Deleting…" : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                )}
              </table>
            </div>
          </div>
        )}

        {/* LISTINGS & APPROVALS TAB */}
        {tab === "Listings" && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden p-5 space-y-4 font-sans">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 flex items-center gap-2">
                  Listings & approvals
                  <span className="bg-brand-50 text-brand-700 text-xs font-bold px-2.5 py-0.5 rounded-full border border-brand-200">
                    {products.length} total
                  </span>
                </h2>
                <p className="text-xs text-slate-500">Review, approve, or reject vendor custom product price & stock offerings across all districts.</p>
              </div>

              {/* Filter Pills */}
              <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl w-fit text-xs font-bold">
                {["ALL", "PENDING_REVIEW", "APPROVED", "REJECTED"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setListingFilter(st)}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                      listingFilter === st ? "bg-white text-navy-900 shadow-2xs" : "text-slate-600 hover:text-navy-900"
                    }`}
                  >
                    {st === "ALL" ? "All" : st === "PENDING_REVIEW" ? "Pending review" : st === "APPROVED" ? "Approved" : "Rejected"}
                  </button>
                ))}
              </div>
            </div>

            {/* Listings Table */}
            {filteredListings.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500 font-medium">No product listings found for selected filter status ({listingFilter}).</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="whitespace-nowrap py-3 px-4">Vendor Shop</th>
                      <th className="whitespace-nowrap py-3 px-4">Product Name</th>
                      <th className="whitespace-nowrap py-3 px-4">Category & Brand</th>
                      <th className="whitespace-nowrap py-3 px-4">Selling Price</th>
                      <th className="whitespace-nowrap py-3 px-4">Stock Qty</th>
                      <th className="whitespace-nowrap py-3 px-4">Approval Status</th>
                      <th className="whitespace-nowrap py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredListings.map((p) => {
                      const st = p.approvalStatus || (p.isActive ? "APPROVED" : "PENDING_REVIEW");
                      const stBadge =
                        st === "APPROVED"
                          ? "bg-green-50 text-green-700 border-green-200"
                          : st === "REJECTED"
                          ? "bg-red-50 text-red-600 border-red-200"
                          : "bg-amber-50 text-amber-700 border-amber-200";

                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3.5 px-4 font-bold text-navy-900">
                            {p.vendorName || "Shree Cement Traders"}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800 flex items-center gap-2">
                            <img
                              src={cleanProductImage(p)}
                              alt={p.name}
                              className="h-8 w-8 rounded-lg object-cover border border-slate-200 shrink-0"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = cleanProductImage(null, p?.categoryName || p?.category, p?.name);
                              }}
                            />
                            <span>{p.name}</span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            {p.categoryName || "Category"} · {p.brand} ({p.grade})
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-navy-900">
                            {p.tmt ? <TmtRateSummary tmt={p.tmt} /> : `₹${p.price}`}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-700">{p.stockQty} {p.unit || "units"}</td>
                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${stBadge}`}>
                              {st === "APPROVED" ? "APPROVED" : st === "REJECTED" ? "REJECTED" : "PENDING REVIEW"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                disabled={Boolean(busyListingAction?.id === p.id) || st === "APPROVED"}
                                onClick={async (e) => {
                                  e.preventDefault();
                                  if (busyListingAction) return;
                                  setBusyListingAction({ id: p.id, action: "APPROVED" });
                                  try {
                                    await updateListingApprovalStatus(p.id, "APPROVED");
                                  } finally {
                                    setBusyListingAction(null);
                                  }
                                }}
                                className={`min-w-[100px] text-[11px] font-semibold px-3 py-1.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 select-none ${
                                  st === "APPROVED"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default opacity-90 pointer-events-none"
                                    : busyListingAction?.id === p.id && busyListingAction?.action === "APPROVED"
                                    ? "bg-emerald-600 text-white cursor-wait pointer-events-none"
                                    : busyListingAction?.id === p.id
                                    ? "opacity-40 cursor-not-allowed bg-emerald-600 text-white"
                                    : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs active:scale-[0.98] cursor-pointer"
                                }`}
                              >
                                {busyListingAction?.id === p.id && busyListingAction?.action === "APPROVED" ? (
                                  <>
                                    <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                    <span>Approving...</span>
                                  </>
                                ) : st === "APPROVED" ? (
                                  "Approved"
                                ) : (
                                  "Approve"
                                )}
                              </button>

                              <button
                                disabled={Boolean(busyListingAction?.id === p.id) || st === "REJECTED"}
                                onClick={async (e) => {
                                  e.preventDefault();
                                  if (busyListingAction) return;
                                  setBusyListingAction({ id: p.id, action: "REJECTED" });
                                  try {
                                    await updateListingApprovalStatus(p.id, "REJECTED");
                                  } finally {
                                    setBusyListingAction(null);
                                  }
                                }}
                                className={`min-w-[95px] text-[11px] font-semibold px-3 py-1.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 select-none ${
                                  st === "REJECTED"
                                    ? "bg-rose-50 text-rose-600 border border-rose-200 cursor-default opacity-90 pointer-events-none"
                                    : busyListingAction?.id === p.id && busyListingAction?.action === "REJECTED"
                                    ? "bg-rose-100 text-rose-700 border border-rose-300 cursor-wait pointer-events-none"
                                    : busyListingAction?.id === p.id
                                    ? "opacity-40 cursor-not-allowed bg-white text-rose-600 border border-rose-200"
                                    : "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 active:scale-[0.98] cursor-pointer"
                                }`}
                              >
                                {busyListingAction?.id === p.id && busyListingAction?.action === "REJECTED" ? (
                                  <>
                                    <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                                    <span>Rejecting...</span>
                                  </>
                                ) : st === "REJECTED" ? (
                                  "Rejected"
                                ) : (
                                  "Reject"
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ORDERS TAB — Super Admin Master View */}
        {tab === "Orders" && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden p-5 space-y-4 font-sans">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 flex items-center gap-2">
                  <span>Orders</span>
                  <span className="bg-brand-50 text-brand-700 border border-brand-200 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                    {totalOrdersCount} total
                  </span>
                </h2>
                <p className="text-xs text-slate-500">Every customer order across all districts. Change an order's status from the right-hand column.</p>
              </div>
            </div>

            {displayOrders.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-500 font-medium">
                No customer orders recorded in system yet.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full min-w-[960px] text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="whitespace-nowrap py-3 px-4">Order ID & Date</th>
                      <th className="whitespace-nowrap py-3 px-4">Customer Info</th>
                      <th className="whitespace-nowrap py-3 px-4">Delivery Address</th>
                      <th className="whitespace-nowrap py-3 px-4">Ordered Items & Vendor</th>
                      <th className="whitespace-nowrap py-3 px-4">Total Amount</th>
                      <th className="whitespace-nowrap py-3 px-4">Status & Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayOrders.map((o) => {
                      const displayAmt = Number(o.totalAmount || o.total || o.amount || 0);
                      const custName = o.customer?.name || o.customerName || "Verified Customer";
                      const custPhone = o.customer?.phone || o.customerPhone || "7607650875";
                      const rawAddr = o.address;
                      const isObj = typeof rawAddr === "object" && rawAddr !== null;
                      const isStr = typeof rawAddr === "string" && rawAddr.trim().length > 0;

                      let streetAddr = isObj ? (rawAddr.street || rawAddr.line || rawAddr.address) : (isStr ? rawAddr : null);
                      let cityAddr = isObj ? rawAddr.city : (o.districtName || o.regionName || "");
                      let pincodeAddr = isObj ? rawAddr.pincode : "";

                      if (!streetAddr || streetAddr.includes("Site Delivery Address") || streetAddr.includes("Main Delivery Address")) {
                        if (o.customer?.address && !o.customer.address.includes("Site Delivery Address")) {
                          streetAddr = o.customer.address;
                        } else if (custPhone) {
                          streetAddr = `Site Location for Mobile ${custPhone}`;
                        } else {
                          streetAddr = `Site Delivery Location (${cityAddr || 'Mirzapur'})`;
                        }
                      }

                      if (!cityAddr || cityAddr.toLowerCase() === "district") {
                        cityAddr = o.districtName || o.regionName || "Mirzapur";
                      }

                      const dateStr = formatDateTimeIST(o.createdAt || o.date);
                      const statusStyle = STATUS_STYLE[o.status] || "bg-amber-50 text-amber-700 border-amber-200";

                      return (
                        <tr key={o.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-mono font-medium text-navy-950 block text-xs">{formatShortId(o.id || o.orderNumber, "ORD")}</span>
                            <span className="text-[11px] text-slate-500">{dateStr}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-navy-900 block">{custName}</span>
                            <span className="text-[11px] text-slate-500 font-semibold">{custPhone}</span>
                          </td>
                          <td className="py-3.5 px-4 min-w-[220px]">
                            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                              <p className="font-bold text-navy-900 leading-snug whitespace-normal break-words">{streetAddr}</p>
                              <p className="text-[11px] text-slate-600 font-medium mt-0.5">{cityAddr} {pincodeAddr ? `- ${pincodeAddr}` : ""}</p>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 min-w-[220px]">
                            {Array.isArray(o.items) && o.items.length > 0 ? (
                              <div className="space-y-2">
                                {o.items.map((it, idx) => {
                                  const vendorShopName =
                                    it.vendorName ||
                                    it.vendor?.shopName ||
                                    it.vendor?.ownerName ||
                                    (Array.isArray(vendors) && vendors.find((v) => v.id === it.vendorId || v.id === it.vendor?.id)?.shopName) ||
                                    (Array.isArray(vendors) && vendors.find((v) => v.id === it.vendorId || v.id === it.vendor?.id)?.ownerName) ||
                                    o.vendorName ||
                                    o.vendor?.shopName ||
                                    "District Vendor";

                                  return (
                                    <div key={idx} className="text-[11px] pb-1.5 border-b border-slate-100 last:border-0 last:pb-0">
                                      <div className="flex items-baseline gap-1">
                                        <span className="font-bold text-slate-800">• {it.productName || it.name}</span>
                                        <span className="text-slate-500 font-medium whitespace-nowrap">{orderQtyText(it, `x${it.quantity || it.qty || 1}`)} (₹{rupees(it.priceAtPurchase || it.price || 0)})</span>
                                      </div>
                                      <div className="mt-1 ml-2.5 flex items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 shadow-2xs">
                                          {vendorShopName}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <span className="text-slate-500 font-medium">Construction Materials Order</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-navy-900 text-sm">₹{displayAmt.toLocaleString("en-IN")}</span>
                            <span className="block text-[11px] font-medium text-slate-500">COD</span>
                            {o.couponCode && (
                              <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                {o.couponCode} {Number(o.discountAmount) > 0 ? `(-₹${Number(o.discountAmount).toLocaleString("en-IN")})` : ""}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {(() => {
                              const stUpper = (o.status || "PENDING").toUpperCase();
                              const isLocked = stUpper === "COMPLETED";
                              const isUpdatingThis = updatingOrderStatusId === o.id;

                              return (
                                <div className="flex items-center gap-2">
                                  <span className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${statusStyle}`}>
                                    {isLocked ? "COMPLETED" : (o.status || "PENDING")}
                                  </span>
                                  {isUpdatingThis ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2 py-1 text-[11px] font-bold text-amber-800">
                                      <svg className="animate-spin h-3 w-3 text-amber-600" viewBox="0 0 24 24" fill="none">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                                      </svg>
                                      Updating...
                                    </span>
                                  ) : (
                                    !isLocked && updateOrderStatus && (
                                      <select
                                        value={stUpper}
                                        disabled={updatingOrderStatusId !== null}
                                        onChange={(e) => handleAdminOrderStatusChange(o.id, e.target.value)}
                                        className="text-[11px] font-bold bg-slate-100 border border-slate-200 rounded-lg px-2 py-1 outline-none text-navy-900 cursor-pointer disabled:opacity-50"
                                      >
                                        <option value="PENDING">PENDING</option>
                                        <option value="PROCESSING">PROCESSING</option>
                                        <option value="OUT_FOR_DELIVERY">OUT FOR DELIVERY</option>
                                        <option value="DELIVERED">DELIVERED</option>
                                        <option value="COMPLETED">COMPLETED</option>
                                        <option value="CANCELLED">CANCELLED</option>
                                      </select>
                                    )
                                  )}
                                </div>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <LoadMoreButton
              hasMore={hasMoreOrders}
              loading={loadingMoreOrders}
              onClick={loadMoreOrders}
              shown={displayOrders.length}
              total={totalOrdersCount}
            />
          </div>
        )}

        {/* CATEGORIES TAB */}
        {tab === "Categories" && (
          <div className="space-y-4">
            <MartSettings />
            <div data-testid="categories-header" className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Categories</h2>
                <p className="text-xs text-slate-500">Categories &amp; subcategories shown on the storefront and catalog.</p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={isBackfillingSubs}
                  onClick={async () => {
                    setIsBackfillingSubs(true);
                    try {
                      const res = await backfillSubCategories?.();
                      showAlert({
                        title: "Subcategories Synced",
                        message: res
                          ? `Created ${res.createdSubCategories || 0} subcategories, tagged ${res.backfilledMasters || 0} master products & ${res.syncedListings || 0} vendor listings.`
                          : "Subcategories synced for existing products.",
                        type: "success",
                      });
                    } finally {
                      setIsBackfillingSubs(false);
                    }
                  }}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white border border-slate-200 px-3.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isBackfillingSubs ? "Syncing..." : "Auto-Assign Subcategories"}
                </button>
                <button onClick={() => setShowCatForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98] cursor-pointer">
                  <PlusIcon className="h-4 w-4" /> Add category
                </button>
              </div>
            </div>

            {showCatForm && (
              <form onSubmit={handleAddCategory} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex gap-3">
                <input
                  type="text"
                  required
                  placeholder="Category Name (e.g. Tiles & Flooring)"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  className="bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 flex-1"
                />
                <button type="submit" className="bg-brand-500 text-white text-xs font-bold px-4 py-2 rounded-xl">Save</button>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {Array.from(new Map(categories.map((c) => [c.name.toLowerCase().trim(), c])).values()).map((c) => {
                const isActive = c.isActive !== false;
                const realCount = masterProducts.filter(
                  (m) =>
                    m.categoryId === c.id ||
                    (m.categoryName && m.categoryName.toLowerCase().trim() === c.name.toLowerCase().trim())
                ).length + products.filter(
                  (p) =>
                    p.categoryId === c.id ||
                    (p.categoryName && p.categoryName.toLowerCase().trim() === c.name.toLowerCase().trim())
                ).length;

                const catSubs = subCategories.filter(
                  (sc) => sc.categoryId === c.id || (sc.categoryName || "").toLowerCase().trim() === c.name.toLowerCase().trim()
                );
                const subInputVal = subCategoryInputs[c.id] || "";

                return (
                  <div key={c.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-navy-900 text-sm">{c.name}</h3>
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isActive ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-600 border border-rose-200"}`}>
                              {isActive ? "ACTIVE" : "INACTIVE"}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{realCount} products listed</p>
                        </div>
                      </div>

                      {/* Subcategories chips + quick add */}
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <span className="text-[11px] font-semibold text-slate-500 block">
                          Subcategories ({catSubs.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {catSubs.map((sc) => (
                            <span
                              key={sc.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-navy-900 text-[11px] font-medium"
                            >
                              <span>{sc.name}</span>
                              {!String(sc.id).startsWith("sub-") && (
                                <button
                                  type="button"
                                  title="Remove subcategory"
                                  onClick={() => removeSubCategory?.(sc.id)}
                                  className="text-slate-400 hover:text-rose-600 ml-0.5 cursor-pointer"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Add subcategory (e.g. Interior)"
                            value={subInputVal}
                            onChange={(e) => setSubCategoryInputs((prev) => ({ ...prev, [c.id]: e.target.value }))}
                            onKeyDown={async (e) => {
                              if (e.key === "Enter" && subInputVal.trim()) {
                                e.preventDefault();
                                await addSubCategory?.({ categoryId: c.id, name: subInputVal.trim() });
                                setSubCategoryInputs((prev) => ({ ...prev, [c.id]: "" }));
                              }
                            }}
                            className="flex-1 bg-slate-50 text-[11px] border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none focus:border-brand-500"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (!subInputVal.trim()) return;
                              await addSubCategory?.({ categoryId: c.id, name: subInputVal.trim() });
                              setSubCategoryInputs((prev) => ({ ...prev, [c.id]: "" }));
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-navy-950 hover:bg-brand-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => toggleCategoryActive(c)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${isActive ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100" : "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700"}`}
                      >
                        {isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        onClick={() => setEditingCategory({ ...c })}
                        className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        disabled={deletingCatId === c.id}
                        onClick={async () => {
                          if (!confirm(`Are you sure you want to delete category "${c.name}"?`)) return;
                          setDeletingCatId(c.id);
                          try {
                            await removeCategory(c);
                          } finally {
                            setDeletingCatId(null);
                          }
                        }}
                        className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                      >
                        {deletingCatId === c.id ? (
                          <>
                            <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                            <span>Deleting...</span>
                          </>
                        ) : (
                          "Delete"
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* REGIONS TAB */}
        {tab === "Regions" && (
          <div className="space-y-4">
            {/* Free Delivery Control Hub */}
            <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-200/90 rounded-2xl p-5 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Free delivery</h2>
                    <button
                      type="button"
                      onClick={() => setDeliverySettings((prev) => ({ ...prev, freeDeliveryEnabled: !prev.freeDeliveryEnabled }))}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer active:scale-95 ${
                        deliverySettings.freeDeliveryEnabled
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                      }`}
                      title="Click to toggle active status"
                    >
                      {deliverySettings.freeDeliveryEnabled ? "FREE DELIVERY ACTIVE" : "DISABLED (ALWAYS CHARGE)"}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Decide whether orders get 100% Free Delivery above a minimum qualifying cart value or if district fee always applies.
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 cursor-pointer bg-white border border-slate-200 px-3 py-2 rounded-xl shadow-2xs hover:bg-slate-50 transition-colors select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(deliverySettings.freeDeliveryEnabled)}
                      onChange={(e) => setDeliverySettings((prev) => ({ ...prev, freeDeliveryEnabled: e.target.checked }))}
                      className="w-4 h-4 rounded text-emerald-600 accent-emerald-600 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-navy-900">Enable Free Delivery</span>
                  </label>

                  <div className="flex items-center gap-1.5 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                    <span className="text-xs font-bold text-slate-500">Above ₹</span>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      value={deliverySettings.freeDeliveryMinAmount ?? ""}
                      onChange={(e) => setDeliverySettings((prev) => ({ ...prev, freeDeliveryMinAmount: e.target.value }))}
                      className="w-24 text-xs font-semibold text-navy-900 outline-none"
                      placeholder="2000"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveDeliverySettings}
                    disabled={savingDeliverySettings}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xs cursor-pointer active:scale-95 disabled:opacity-50 flex items-center gap-1.5 transition-all"
                  >
                    {savingDeliverySettings ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : deliverySaveSuccess ? (
                      <>
                        <svg className="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" />
                        </svg>
                        <span>Saved!</span>
                      </>
                    ) : (
                      <span>Save Delivery Rule</span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Regions & delivery fees</h2>
                <p className="text-xs text-slate-500">Districts BuildCity delivers to, with their delivery fee.</p>
              </div>
              <button onClick={() => setShowRegionForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98] cursor-pointer">
                <PlusIcon className="h-4 w-4" /> Add region
              </button>
            </div>

            {showRegionForm && (
              <form onSubmit={handleAddRegion} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex gap-3">
                <input
                  type="text"
                  required
                  placeholder="District Name (e.g. Gazipur)"
                  value={regionForm.name}
                  onChange={(e) => setRegionForm({ ...regionForm, name: e.target.value })}
                  className="bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 flex-1"
                />
                <input
                  type="number"
                  placeholder="Delivery Charge (₹)"
                  value={regionForm.baseDeliveryCharge}
                  onChange={(e) => setRegionForm({ ...regionForm, baseDeliveryCharge: e.target.value })}
                  className="bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 w-36"
                />
                <button type="submit" disabled={isSubmittingRegion} className="bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                  {isSubmittingRegion ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    "Save"
                  )}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from(new Map(regions.map((r) => [r.name.toLowerCase().trim(), r])).values()).map((r) => {
                const isActive = r.isActive !== false;
                return (
                  <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-navy-900 text-sm flex items-center gap-1">{r.name}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isActive ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-600 border border-rose-200"}`}>
                          {isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{r.state || "Uttar Pradesh"}</p>
                      <p className="text-xs font-bold text-brand-600 mt-1">Delivery Charge: ₹{r.baseDeliveryCharge || 49}</p>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        onClick={() => toggleRegionActive(r)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${isActive ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100" : "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700"}`}
                      >
                        {isActive ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        onClick={() => setEditingRegion({ ...r })}
                        className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        disabled={deletingRegionId === r.id}
                        onClick={async () => {
                          if (!confirm(`Are you sure you want to delete district region "${r.name}"?`)) return;
                          setDeletingRegionId(r.id);
                          try {
                            await removeRegion(r);
                          } finally {
                            setDeletingRegionId(null);
                          }
                        }}
                        className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                      >
                        {deletingRegionId === r.id ? (
                          <>
                            <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                            <span>Deleting...</span>
                          </>
                        ) : (
                          "Delete"
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* COUPONS TAB */}
        {tab === "Coupons" && (
          <div className="space-y-4 font-sans">
            <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">Coupons</h2>
                <p className="text-xs text-slate-500">Discount codes customers can apply at checkout.</p>
              </div>
              <button onClick={() => setShowCouponForm((v) => !v)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-navy-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-navy-900 active:scale-[0.98] cursor-pointer">
                <PlusIcon className="h-4 w-4" /> New coupon
              </button>
            </div>

            {showCouponForm && (
              <form onSubmit={handleAddCoupon} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                <h4 className="font-bold text-navy-900 text-xs">Create New Promotional Coupon</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Coupon Code *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. SUMMER200"
                      value={couponForm.code}
                      onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Discount Amount (₹) *</label>
                    <input
                      type="number"
                      required
                      placeholder="200"
                      value={couponForm.discountAmount}
                      onChange={(e) => setCouponForm({ ...couponForm, discountAmount: e.target.value.replace(/^0+(?=\d)/, "") })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Minimum Order Value (₹) *</label>
                    <input
                      type="number"
                      required
                      placeholder="1500"
                      value={couponForm.minOrder}
                      onChange={(e) => setCouponForm({ ...couponForm, minOrder: e.target.value.replace(/^0+(?=\d)/, "") })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Expiry Date *</label>
                    <input
                      type="date"
                      required
                      value={couponForm.expiryDate}
                      onChange={(e) => setCouponForm({ ...couponForm, expiryDate: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Offer Title / Heading</label>
                    <input
                      type="text"
                      placeholder="e.g. Flat ₹200 OFF on Construction Materials"
                      value={couponForm.title}
                      onChange={(e) => setCouponForm({ ...couponForm, title: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setShowCouponForm(false)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                  <button type="submit" disabled={isSubmittingCoupon} className="px-5 py-2 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                    {isSubmittingCoupon ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving Coupon...</span>
                      </>
                    ) : (
                      "Save & Activate Coupon"
                    )}
                  </button>
                </div>
              </form>
            )}

            {(coupons || []).length === 0 && !showCouponForm && (
              <div className="rounded-2xl bg-white px-6 py-12 text-center ring-1 ring-slate-200/80">
                <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <TagIcon className="h-6 w-6" />
                </span>
                <p className="text-sm font-semibold text-navy-950">No coupons yet</p>
                <p className="mt-1 text-sm text-slate-500">Create a code to offer customers a discount at checkout.</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(coupons || []).map((cp) => {
                const todayStr = new Date().toISOString().split("T")[0];
                const isExpired = cp.expiryDate && cp.expiryDate < todayStr;
                const isActive = cp.isActive !== false && !isExpired;

                return (
                  <div key={cp.id} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4 relative overflow-hidden">
                    <div className="absolute top-0 left-0 right-0 h-1 bg-brand-500" />
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="bg-brand-50 text-brand-700 font-semibold px-3 py-1 rounded-xl text-xs border border-brand-200 flex items-center gap-1 tracking-wider">
                          {cp.code}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${isActive ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-600 border border-rose-200"}`}>
                          {isExpired ? "EXPIRED" : isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </div>
                      <h3 className="font-semibold text-navy-900 text-sm mt-3">{cp.title || `Flat ₹${cp.discountAmount} OFF`}</h3>
                      <p className="text-xs font-bold text-emerald-600 mt-1">Discount: ₹{cp.discountAmount} OFF</p>
                      <p className="text-xs text-slate-500 mt-0.5">Min Order: ₹{cp.minOrder?.toLocaleString("en-IN") || 1000}</p>
                      <p className="text-[11px] text-slate-400 mt-1">Expires On: {cp.expiryDate || "Never"}</p>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100">
                      <button
                        onClick={() => toggleCouponActive(cp)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${isActive ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100" : "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700"}`}
                      >
                        {isActive ? "Expire / Deactivate" : "Activate"}
                      </button>
                      <button
                        onClick={() => setEditingCoupon({ ...cp })}
                        className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        disabled={deletingCouponId === cp.id}
                        onClick={() => handleDeleteCoupon(cp)}
                        className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                      >
                        {deletingCouponId === cp.id ? (
                          <>
                            <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                            <span>Deleting...</span>
                          </>
                        ) : (
                          "Delete"
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* BANNERS TAB */}
        {tab === "Banners" && (
          <div className="space-y-4 font-sans">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
              <div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 flex items-center gap-2">
                  <span>Home banners</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage homepage hero carousel graphics, promotional banners, and redirect links live without rebuilding the app.
                </p>
              </div>
              <button
                onClick={() => setShowBannerForm((v) => !v)}
                className="bg-brand-500 hover:bg-brand-600 active:scale-[0.98] text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
              >
                <span>{showBannerForm ? "Close Form" : "Add banner"}</span>
              </button>
            </div>

            {/* ADD BANNER FORM */}
            {showBannerForm && (
              <form onSubmit={handleAddBanner} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4 animate-in fade-in duration-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h4 className="font-bold text-navy-900 text-xs">Create New Homepage Banner</h4>
                  <span className="text-[11px] text-slate-400 font-medium">Recommended: 5:2 landscape banner (e.g. 1200×480 or 1000×400)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Banner Image URL *</label>
                      <input
                        type="url"
                        required
                        placeholder="https://res.cloudinary.com/..."
                        value={bannerForm.imageUrl}
                        onChange={(e) => setBannerForm({ ...bannerForm, imageUrl: e.target.value })}
                        className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                      />
                      {/* Quick Preset Buttons */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        <span className="text-[11px] text-slate-400 font-bold self-center">Presets:</span>
                        <button
                          type="button"
                          onClick={() => setBannerForm({ ...bannerForm, imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788936739/buildcitybanner.jpg", tag: "BUILD YOUR DREAM SPACE", title: "Quality Products. Best Prices." })}
                          className="text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md cursor-pointer"
                        >
                          Banner 1 (Cloudinary)
                        </button>
                        <button
                          type="button"
                          onClick={() => setBannerForm({ ...bannerForm, imageUrl: "https://res.cloudinary.com/lbwxvqmg/image/upload/v1788938503/banner3.png", tag: "DIRECT SITE DELIVERY", title: "Wholesale Rates. Zero Middlemen." })}
                          className="text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md cursor-pointer"
                        >
                          Banner 2 (Site Delivery)
                        </button>
                        <button
                          type="button"
                          onClick={() => setBannerForm({ ...bannerForm, imageUrl: "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791021553/banner_6.png.png", tag: "100% CERTIFIED MATERIALS", title: "Lab Tested. Site Delivered." })}
                          className="text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md cursor-pointer"
                        >
                          Banner 3 (Architectural)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-navy-900 mb-1">Banner Tag / Small Header</label>
                        <input
                          type="text"
                          placeholder="e.g. DIWALI MEGA SALE"
                          value={bannerForm.tag}
                          onChange={(e) => setBannerForm({ ...bannerForm, tag: e.target.value.toUpperCase() })}
                          className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-navy-900 mb-1">Main Heading / Title</label>
                        <input
                          type="text"
                          placeholder="e.g. Up to 25% OFF on Paints & Cement"
                          value={bannerForm.title}
                          onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
                          className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-navy-900 mb-1">Click Redirect Link (Target URL)</label>
                      <input
                        type="text"
                        placeholder="e.g. /categories, /categories?cat=Cement, /search?q=Steel"
                        value={bannerForm.targetUrl}
                        onChange={(e) => setBannerForm({ ...bannerForm, targetUrl: e.target.value })}
                        className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium"
                      />
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <span className="text-[11px] text-slate-400 font-bold self-center">Shortcuts:</span>
                        {["/services/construction", "/categories", "/categories?cat=Cement", "/categories?cat=Paints", "/categories?cat=Steel", "/categories?cat=Plumbing"].map((path) => (
                          <button
                            key={path}
                            type="button"
                            onClick={() => setBannerForm({ ...bannerForm, targetUrl: path })}
                            className="text-[11px] font-semibold bg-slate-100 hover:bg-brand-50 hover:text-brand-600 text-slate-600 px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                          >
                            {path}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Slider Position (Slide Number) & Active Selector */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                      <div>
                        <label className="block text-xs font-bold text-navy-900 mb-1">
                          Slider Position (Slide Number) *
                        </label>
                        <select
                          value={bannerForm.displayOrder}
                          onChange={(e) => setBannerForm({ ...bannerForm, displayOrder: Number(e.target.value) })}
                          className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none font-bold text-navy-900 focus:border-brand-500 cursor-pointer"
                        >
                          <option value={1}>Slide 1 (First Slide)</option>
                          {sortedBanners.map((_, i) => (
                            <option key={i + 2} value={i + 2}>
                              Slide {i + 2} {i + 1 === sortedBanners.length ? "(Last Slide)" : ""}
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Select the slide sequence number. Other banners will auto-shift accordingly.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 sm:pt-6">
                        <input
                          type="checkbox"
                          id="banner_active_checkbox"
                          checked={bannerForm.isActive}
                          onChange={(e) => setBannerForm({ ...bannerForm, isActive: e.target.checked })}
                          className="w-4 h-4 text-brand-600 rounded cursor-pointer"
                        />
                        <label htmlFor="banner_active_checkbox" className="text-xs font-bold text-navy-900 cursor-pointer">
                          Active & Visible on Homepage
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Live Image Preview */}
                  <div className="flex flex-col">
                    <label className="block text-xs font-bold text-navy-900 mb-1">Live Image Preview</label>
                    <div className="flex-1 min-h-[160px] bg-slate-100 border-2 border-dashed border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center relative group">
                      {bannerForm.imageUrl ? (
                        <img
                          src={bannerForm.imageUrl}
                          alt="Banner Preview"
                          className="w-full h-full object-cover max-h-[220px]"
                          onError={(e) => {
                            e.target.src = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";
                          }}
                        />
                      ) : (
                        <div className="text-center p-6 text-slate-400">
                          <p className="text-3xl mb-1"><ImageIcon className="h-[1em] w-[1em]" /></p>
                          <p className="text-xs font-bold">No image URL provided</p>
                          <p className="text-[11px]">Enter image URL above to preview</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowBannerForm(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingBanner}
                    className="px-5 py-2 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 active:scale-[0.98] rounded-xl shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    {isSubmittingBanner ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Saving Banner...</span>
                      </>
                    ) : (
                      "Save & Publish Banner"
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* BANNERS LIST GRID - Order sorted sequence */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {sortedBanners.map((b, idx) => {
                const isActive = b.isActive !== false;
                const bImg = b.imageUrl || b.img;
                const bTag = b.tag || "HERO BANNER";
                const currentPos = b.displayOrder || (idx + 1);
                const bTitle = b.title || `Homepage Slide #${currentPos}`;
                const bLink = b.targetUrl || b.link || "/categories";

                return (
                  <div
                    key={b.id || idx}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3 relative overflow-hidden group hover:border-brand-300 hover:shadow-md transition-all"
                  >
                    <div className="space-y-3">
                      {/* Banner Image Preview */}
                      <div className="relative aspect-[16/8] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                        <img
                          src={bImg}
                          alt={bTitle}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            e.target.src = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";
                          }}
                        />
                        <span className={`absolute top-2 right-2 text-[11px] font-semibold px-2 py-0.5 rounded-full shadow-xs ${isActive ? "bg-emerald-500 text-white" : "bg-slate-700 text-white"}`}>
                          {isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                        <span className="absolute bottom-2 left-2 text-[11px] font-semibold bg-navy-950/85 text-white px-2.5 py-1 rounded-lg backdrop-blur-xs flex items-center border border-white/20 shadow-md">
                          Slide #{currentPos}
                        </span>
                      </div>

                      {/* Slider Sequence Position Control Dropdown & Quick Shift Buttons */}
                      <div className="flex items-center justify-between bg-slate-50 border border-slate-200/90 rounded-xl p-2 gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[11px] font-semibold text-navy-900 shrink-0">Slider No:</span>
                          <select
                            value={currentPos}
                            onChange={(e) => setBannerPosition(b.id, Number(e.target.value))}
                            className="bg-white text-navy-950 font-semibold text-xs px-2.5 py-1 rounded-lg border border-slate-300 outline-none cursor-pointer focus:ring-2 focus:ring-brand-500 shadow-2xs"
                            title="Slide Number"
                          >
                            {sortedBanners.map((_, sIdx) => (
                              <option key={sIdx + 1} value={sIdx + 1}>
                                Slide {sIdx + 1} {sIdx === 0 ? "(First)" : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => setBannerPosition(b.id, currentPos - 1)}
                            className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all shadow-2xs"
                            title="Move Up"
                          >
                            &larr; Up
                          </button>
                          <button
                            type="button"
                            disabled={idx === sortedBanners.length - 1}
                            onClick={() => setBannerPosition(b.id, currentPos + 1)}
                            className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer active:scale-95 transition-all shadow-2xs"
                            title="Move Down"
                          >
                            Down &rarr;
                          </button>
                        </div>
                      </div>

                      {/* Details */}
                      <div>
                        <span className="text-[11px] font-semibold text-brand-600 block">
                          {bTag}
                        </span>
                        <h3 className="font-semibold text-navy-900 text-sm tracking-tight line-clamp-1 mt-0.5">
                          {bTitle}
                        </h3>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1">
                          <span className="text-slate-400 font-mono text-[11px]">Link:</span>
                          <span className="bg-slate-100 text-slate-700 font-mono text-[11px] px-2 py-0.5 rounded-md truncate max-w-[200px]">
                            {bLink}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-1.5">
                      <button
                        onClick={() => toggleBannerActive(b.id)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                          isActive
                            ? "bg-amber-50 text-amber-700 hover:bg-amber-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {isActive ? "Hide / Inactive" : "Show / Activate"}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setEditingBanner({ ...b, imageUrl: bImg, tag: bTag, title: bTitle, targetUrl: bLink, isActive, displayOrder: currentPos })}
                          className="text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1 cursor-pointer active:scale-95 transition-all"
                        >
                          Edit
                        </button>
                        <button
                          disabled={deletingBannerId === b.id}
                          onClick={() => handleDeleteBanner(b)}
                          className="text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1 cursor-pointer disabled:opacity-50 flex items-center gap-1 active:scale-95 transition-all"
                        >
                          {deletingBannerId === b.id ? (
                            <>
                              <span className="w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                              <span>...</span>
                            </>
                          ) : (
                            "Delete"
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* NOTIFICATIONS BROADCAST TAB */}
        {tab === "Notifications" && (
          <div className="space-y-5 font-sans">
            {notifStatusMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold px-4 py-3 rounded-2xl shadow-2xs flex items-center gap-2 animate-in fade-in duration-200">
                <span><CheckIcon className="h-[1em] w-[1em]" /></span>
                <span>{notifStatusMsg}</span>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-5">
                <span className="h-10 w-10 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-center text-xl shadow-2xs">
                  <MegaphoneIcon className="h-[1em] w-[1em]" />
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">
                    Send a notification
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Send offers, price updates or announcements to every customer's phone.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSendBroadcast} className="space-y-4 max-w-2xl">
                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1.5">
                    Notification Category / Section *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: "offer", label: "Offer & Discounts", color: "border-emerald-300 bg-emerald-50 text-emerald-800" },
                      { id: "price", label: "Price Drop / Rates", color: "border-blue-300 bg-blue-50 text-blue-800" },
                      { id: "info", label: "General Announcement", color: "border-slate-300 bg-slate-50 text-slate-800" },
                    ].map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setNotifCategory(cat.id)}
                        className={`text-xs font-bold px-3.5 py-2 rounded-xl border transition-all cursor-pointer ${
                          notifCategory === cat.id
                            ? `${cat.color} ring-2 ring-brand-500 font-semibold shadow-xs`
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1.5">
                    Notification Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Special cement rates live today"
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3.5 py-3 outline-none font-bold focus:border-brand-500 focus:bg-white transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1.5">
                    Notification Message / Body *
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="e.g. UltraTech & Ambuja Cement available at wholesale rates with same-day site delivery across Mirzapur & Varanasi."
                    value={notifMessage}
                    onChange={(e) => setNotifMessage(e.target.value)}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl p-3.5 outline-none font-medium focus:border-brand-500 focus:bg-white transition-all leading-relaxed"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSendingNotif}
                    className="bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white text-xs font-semibold px-6 py-3 rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-60 flex items-center gap-2"
                  >
                    {isSendingNotif ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Sending Broadcast...</span>
                      </>
                    ) : (
                      <>
                        <span><ArrowRightIcon className="h-[1em] w-[1em]" /></span>
                        <span>Broadcast to All Customers</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Broadcast History */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-xs font-semibold text-navy-900">
                    Active Live Notifications ({adminNotifs.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => fetchDbNotifications(true)}
                    disabled={isLoadingNotifs}
                    className="text-[11px] font-bold text-slate-500 hover:text-brand-600 bg-slate-50 hover:bg-brand-50 border border-slate-200 px-2 py-0.5 rounded-md transition-all cursor-pointer inline-flex items-center gap-1"
                  >
                    <RefreshIcon className={`h-4 w-4 ${isLoadingNotifs ? "animate-spin" : ""}`} /><span>{isLoadingNotifs ? "Refreshing…" : "Refresh"}</span>
                  </button>
                </div>
                {adminNotifs.length > 0 && (
                  <button
                    type="button"
                    disabled={isClearingAllNotifs}
                    onClick={async () => {
                      if (confirm("Are you sure you want to clear all active broadcast notifications?")) {
                        setIsClearingAllNotifs(true);
                        try {
                          await clearAllAdminNotifs();
                        } finally {
                          setIsClearingAllNotifs(false);
                        }
                      }
                    }}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {isClearingAllNotifs ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-rose-600" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>Clearing all...</span>
                      </>
                    ) : (
                      <span>Clear All Notifications</span>
                    )}
                  </button>
                )}
              </div>

              {isLoadingNotifs && adminNotifs.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Loading notifications…
                </div>
              ) : adminNotifs.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No active broadcast notifications sent yet. Use the form above to send your first real-time alert!
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {adminNotifs.map((n) => (
                    <div key={n.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-navy-900">{n.title}</span>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {new Date(n.timestamp || Date.now()).toLocaleString("en-IN")}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-snug">{n.message}</p>
                      </div>
                      <button
                        type="button"
                        disabled={deletingNotifId === n.id || isClearingAllNotifs}
                        onClick={async () => {
                          setDeletingNotifId(n.id);
                          try {
                            await removeAdminNotif(n.id);
                          } finally {
                            setDeletingNotifId(null);
                          }
                        }}
                        className="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 border border-rose-200/80 px-3 py-1.5 rounded-xl transition-all cursor-pointer shrink-0 inline-flex items-center gap-1.5 shadow-2xs active:scale-[0.98]"
                      >
                        {deletingNotifId === n.id ? (
                          <>
                            <svg className="animate-spin h-3.5 w-3.5 text-rose-600" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span>Deleting...</span>
                          </>
                        ) : (
                          <span>Delete</span>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* WALLET & REWARDS CONTROL TAB */}
        {tab === "Wallet & Rewards" && <WalletSettingsTab />}

      {/* EDIT MODAL: COUPON */}
      {editingCoupon && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-navy-900 text-base">Edit Coupon Details</h3>
              <button onClick={() => setEditingCoupon(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUpdateCouponSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Coupon Code *</label>
                <input
                  type="text"
                  required
                  value={editingCoupon.code}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, code: e.target.value.toUpperCase() })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Discount Amount (₹) *</label>
                <input
                  type="number"
                  required
                  value={editingCoupon.discountAmount}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, discountAmount: e.target.value.replace(/^0+(?=\d)/, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Minimum Order Value (₹) *</label>
                <input
                  type="number"
                  required
                  value={editingCoupon.minOrder}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, minOrder: e.target.value.replace(/^0+(?=\d)/, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Expiry Date *</label>
                <input
                  type="date"
                  required
                  value={editingCoupon.expiryDate}
                  onChange={(e) => setEditingCoupon({ ...editingCoupon, expiryDate: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingCoupon(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                <button type="submit" disabled={isSubmittingCoupon} className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                  {isSubmittingCoupon ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Coupon"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL: BANNER */}
      {editingBanner && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-navy-900 text-base">Edit Homepage Banner</h3>
              <button onClick={() => setEditingBanner(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none cursor-pointer"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUpdateBannerSubmit} className="space-y-4">
              {/* Image Preview */}
              <div className="aspect-[5/2] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                <img
                  src={editingBanner.imageUrl}
                  alt="Banner Preview"
                  className="w-full h-full object-contain"
                  onError={(e) => {
                    e.target.src = "https://res.cloudinary.com/pvzxcmsk/image/upload/v1791020539/banner_5.png.png";
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Banner Image URL *</label>
                <input
                  type="url"
                  required
                  value={editingBanner.imageUrl}
                  onChange={(e) => setEditingBanner({ ...editingBanner, imageUrl: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium focus:border-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1">Tag / Small Header</label>
                  <input
                    type="text"
                    value={editingBanner.tag || ""}
                    onChange={(e) => setEditingBanner({ ...editingBanner, tag: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1">Main Heading</label>
                  <input
                    type="text"
                    value={editingBanner.title || ""}
                    onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Click Redirect Link</label>
                <input
                  type="text"
                  value={editingBanner.targetUrl || ""}
                  onChange={(e) => setEditingBanner({ ...editingBanner, targetUrl: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-medium"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {["/services/construction", "/categories", "/categories?cat=Cement", "/categories?cat=Paints", "/categories?cat=Steel"].map((path) => (
                    <button
                      key={path}
                      type="button"
                      onClick={() => setEditingBanner({ ...editingBanner, targetUrl: path })}
                      className="text-[11px] font-semibold bg-slate-100 hover:bg-brand-50 hover:text-brand-600 text-slate-600 px-2 py-0.5 rounded-md cursor-pointer"
                    >
                      {path}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1">
                    Slider Position (Slide Number)
                  </label>
                  <select
                    value={editingBanner.displayOrder || 1}
                    onChange={(e) => setEditingBanner({ ...editingBanner, displayOrder: Number(e.target.value) })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none font-bold text-navy-900 focus:border-brand-500 cursor-pointer"
                  >
                    {sortedBanners.map((_, i) => (
                      <option key={i + 1} value={i + 1}>
                        Slide {i + 1} {i === 0 ? "(First Slide)" : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Changing position will reorder the other slides accordingly.
                  </p>
                </div>

                <div className="flex items-center gap-2 sm:pt-6">
                  <input
                    type="checkbox"
                    id="edit_banner_active"
                    checked={editingBanner.isActive !== false}
                    onChange={(e) => setEditingBanner({ ...editingBanner, isActive: e.target.checked })}
                    className="w-4 h-4 text-brand-600 rounded cursor-pointer"
                  />
                  <label htmlFor="edit_banner_active" className="text-xs font-bold text-navy-900 cursor-pointer">
                    Active & Visible on Homepage
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingBanner}
                  className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
                >
                  {isSubmittingBanner ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL: DR */}
      {editingDr && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-navy-900 text-base">Edit District Representative (DR)</h3>
              <button onClick={() => { if (!isSubmittingEditDr) setEditingDr(null); }} disabled={isSubmittingEditDr} className="text-slate-400 hover:text-navy-900 text-lg leading-none disabled:opacity-60 disabled:cursor-not-allowed"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUpdateDrSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">DR Full Name *</label>
                <input
                  type="text"
                  required
                  value={editingDr.name}
                  onChange={(e) => setEditingDr({ ...editingDr, name: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Assigned Mobile Number *</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={editingDr.phone}
                  onChange={(e) => setEditingDr({ ...editingDr, phone: e.target.value.replace(/\D/g, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">DR Login Password</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder="New password (min 8 characters)"
                  value={editingDr.password || ""}
                  onChange={(e) => setEditingDr({ ...editingDr, password: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Assigned District Region *</label>
                <select
                  value={editingDr.regionId}
                  onChange={(e) => setEditingDr({ ...editingDr, regionId: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                >
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.state})</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingDr(null)} disabled={isSubmittingEditDr} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl disabled:opacity-60 disabled:cursor-not-allowed">Cancel</button>
                <button
                  type="submit"
                  disabled={isSubmittingEditDr}
                  className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmittingEditDr ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save DR Changes"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL: VENDOR */}
      {editingVendor && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-navy-900 text-base">Edit Vendor Details</h3>
              <button onClick={() => { if (!isSubmittingEditVendor) setEditingVendor(null); }} disabled={isSubmittingEditVendor} className="text-slate-400 hover:text-navy-900 text-lg leading-none disabled:opacity-60 disabled:cursor-not-allowed"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUpdateVendorSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Shop / Business Name *</label>
                <input
                  type="text"
                  required
                  value={editingVendor.shopName}
                  onChange={(e) => setEditingVendor({ ...editingVendor, shopName: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Owner Name *</label>
                <input
                  type="text"
                  required
                  value={editingVendor.ownerName}
                  onChange={(e) => setEditingVendor({ ...editingVendor, ownerName: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Mobile Phone Number *</label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={editingVendor.phone}
                  onChange={(e) => setEditingVendor({ ...editingVendor, phone: e.target.value.replace(/\D/g, "") })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Commission Rate (%)</label>
                <input
                  type="number"
                  value={editingVendor.commissionRate}
                  onChange={(e) => setEditingVendor({ ...editingVendor, commissionRate: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Vendor Login Password</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder="New password (min 8 characters)"
                  value={editingVendor.password || ""}
                  onChange={(e) => setEditingVendor({ ...editingVendor, password: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingVendor(null)} disabled={isSubmittingEditVendor} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl disabled:opacity-60 disabled:cursor-not-allowed">Cancel</button>
                <button
                  type="submit"
                  disabled={isSubmittingEditVendor}
                  className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmittingEditVendor ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Vendor Changes"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL: MASTER PRODUCT */}
      {editingProduct && (() => {
        const editCatObj = categories.find((c) => c.id === editingProduct.categoryId);
        const editSpec = getCategorySpec(editingProduct.categoryName || editCatObj?.name || "");

        return (
          <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bc-pop-in bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-100 max-h-[92vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-navy-950 text-base">Edit master product</h3>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${editSpec.badgeColor}`}>
                    {editSpec.label}
                  </span>
                </div>
                <button onClick={() => setEditingProduct(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none cursor-pointer"><CloseIcon className="h-4 w-4" /></button>
              </div>
              <form onSubmit={handleUpdateProductSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                    className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Category</label>
                    <select
                      value={editingProduct.categoryId || ""}
                      onChange={(e) => {
                        const nextCatId = e.target.value;
                        const nextCat = categories.find((c) => c.id === nextCatId);
                        setEditingProduct({
                          ...editingProduct,
                          categoryId: nextCatId,
                          categoryName: nextCat?.name || editingProduct.categoryName,
                          subCategoryId: "",
                          subCategoryName: "",
                        });
                      }}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Subcategory</label>
                    <select
                      value={editingProduct.subCategoryId || editingProduct.subCategoryName || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const matched = subCategories.find(
                          (sc) => sc.categoryId === editingProduct.categoryId && (sc.id === val || sc.name === val)
                        );
                        setEditingProduct({
                          ...editingProduct,
                          subCategoryId: matched ? matched.id : null,
                          subCategoryName: matched ? matched.name : val,
                        });
                      }}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    >
                      <option value="">-- Auto / None --</option>
                      {subCategories
                        .filter(
                          (sc) =>
                            sc.categoryId === editingProduct.categoryId ||
                            (sc.categoryName || "").toLowerCase().trim() === (editingProduct.categoryName || editCatObj?.name || "").toLowerCase().trim()
                        )
                        .map((sc) => (
                          <option key={sc.id} value={sc.id}>{sc.name}</option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Brand</label>
                    <input
                      type="text"
                      value={editingProduct.brand || ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                    {editSpec.brandPresets && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {editSpec.brandPresets.slice(0, 4).map((b) => (
                          <button
                            key={b}
                            type="button"
                            onClick={() => setEditingProduct((p) => ({ ...p, brand: b }))}
                            className="text-[11px] px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-medium cursor-pointer"
                          >
                            {b}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">{editSpec.typeLabel || "Product Type"}</label>
                    <input
                      type="text"
                      value={editingProduct.type || ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, type: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                    {editSpec.typePresets && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {editSpec.typePresets.slice(0, 3).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setEditingProduct((p) => ({ ...p, type: t }))}
                            className="text-[11px] px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-medium cursor-pointer"
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">{editSpec.gradeLabel || "Grade / Spec"}</label>
                    <input
                      type="text"
                      value={editingProduct.grade || ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, grade: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                    {editSpec.gradePresets && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {editSpec.gradePresets.slice(0, 3).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setEditingProduct((p) => ({ ...p, grade: g }))}
                            className="text-[11px] px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 font-medium cursor-pointer"
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Edit Pack Sizes for Paints */}
                {editSpec.availablePackSizes && (
                  <div className="p-2.5 bg-purple-50/70 rounded-xl border border-purple-200">
                    <label className="block text-xs font-bold text-purple-950 mb-1">
                      Paint Pack Sizes
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {editSpec.availablePackSizes.map((pack) => {
                        const curPacks = editingProduct.customPacks?.availablePackSizes || [];
                        const isSel = curPacks.includes(pack);
                        return (
                          <button
                            key={pack}
                            type="button"
                            onClick={() => {
                              const next = isSel ? curPacks.filter((p) => p !== pack) : [...curPacks, pack];
                              setEditingProduct({
                                ...editingProduct,
                                customPacks: { ...editingProduct.customPacks, availablePackSizes: next },
                              });
                            }}
                            className={`text-xs px-2.5 py-1 rounded-lg border font-bold transition-all cursor-pointer ${
                              isSel ? "bg-purple-600 text-white border-purple-600 shadow-xs" : "bg-white text-purple-900 border-purple-200 hover:bg-purple-100/50"
                            }`}
                          >
                            {isSel ? "\u2713 " : "+ "}{pack}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {editSpec.sizePricing && (
                  <div className="space-y-2">
                    {!readSizeRates(masterProducts.find((m) => m.id === editingProduct.id)?.customPacks) && (
                      <PriceByThicknessToggle
                        loose={Boolean(editSpec.loosePricing)}
                        checked={Boolean(editingProduct.customPacks?.sizeRates)}
                        onChange={(on) =>
                          setEditingProduct((p) => {
                            const { sizeRates: _removed, ...rest } = p.customPacks || {};
                            return { ...p, customPacks: on ? { ...rest, sizeRates: emptyRatesFor(editSpec) } : rest };
                          })
                        }
                      />
                    )}
                    {editingProduct.customPacks?.sizeRates && (
                      <TmtSizeEditor
                        value={editingProduct.customPacks.sizeRates}
                        onChange={(sizeRates) => setEditingProduct((p) => ({ ...p, customPacks: { ...p.customPacks, sizeRates } }))}
                        sellByLocked={
                          Boolean(readSizeRates(masterProducts.find((m) => m.id === editingProduct.id)?.customPacks)) &&
                          products.some((p) => p.masterProductId === editingProduct.id)
                        }
                      />
                    )}
                  </div>
                )}

                {!editingProduct.customPacks?.sizeRates && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">Suggested Price (₹) *</label>
                    <input
                      type="number"
                      required
                      value={editingProduct.suggestedPrice || editingProduct.price}
                      onChange={(e) => setEditingProduct({ ...editingProduct, suggestedPrice: e.target.value, price: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-navy-900 mb-1">{editSpec.unitLabel || "Unit Packaging"}</label>
                    <input
                      type="text"
                      placeholder="e.g. 50kg Bag, Box, 20L"
                      value={editingProduct.unit !== undefined ? editingProduct.unit : ""}
                      onChange={(e) => setEditingProduct({ ...editingProduct, unit: e.target.value })}
                      className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                    />
                    {editSpec.unitPresets && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {editSpec.unitPresets.slice(0, 4).map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() => setEditingProduct((p) => ({ ...p, unit: u }))}
                            className="text-[11px] px-1.5 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 font-medium cursor-pointer"
                          >
                            {u}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                )}
                <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-navy-900">
                    Product Images (1 to 6 Images for Interactive Slider)
                  </label>
                  <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                    {editingImages.filter(Boolean).length} / {editingImages.length} Slots Filled
                  </span>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-2 mb-2.5 no-scrollbar">
                  {PRESET_IMAGES.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const emptyIdx = editingImages.findIndex((s) => !s.trim());
                        if (emptyIdx !== -1) {
                          handleEditImageSlotChange(emptyIdx, preset.url);
                        } else if (editingImages.length < 6) {
                          const nextIdx = editingImages.length;
                          setEditImageSlotCount(nextIdx + 1);
                          handleEditImageSlotChange(nextIdx, preset.url);
                        } else {
                          handleEditImageSlotChange(0, preset.url);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-brand-50 hover:border-brand-300 text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      + {preset.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {editingImages.map((slotValue, slotIdx) => {
                    const isRequired = slotIdx === 0;
                    const placeholder =
                      slotIdx === 0
                        ? "Main Image 1 URL *"
                        : `Image ${slotIdx + 1} URL (Optional)`;

                    return (
                      <div key={slotIdx} className="flex items-center gap-2.5 bg-slate-50 p-2 rounded-xl border border-slate-200">
                        <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0 flex items-center justify-center">
                          {slotValue && slotValue.trim() ? (
                            <img
                              src={slotValue}
                              alt={`Slot ${slotIdx + 1}`}
                              className="w-full h-full object-cover"
                              onError={(e) => { e.currentTarget.style.display = "none"; }}
                            />
                          ) : (
                            <span className="text-[11px] text-slate-400 font-semibold">
                              #{slotIdx + 1}
                            </span>
                          )}
                        </div>

                        <div className="flex-1">
                          <input
                            type="url"
                            placeholder={placeholder}
                            required={isRequired}
                            value={slotValue}
                            onChange={(e) => handleEditImageSlotChange(slotIdx, e.target.value)}
                            className="w-full bg-white text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none font-medium font-mono text-[11px] focus:border-brand-500"
                          />
                        </div>

                        {slotValue ? (
                          <button
                            type="button"
                            onClick={() => handleEditImageSlotChange(slotIdx, "")}
                            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg text-xs cursor-pointer hover:bg-rose-50"
                            title="Clear image"
                          >
                            <CloseIcon className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {editingImages.length < 6 && (
                  <button
                    type="button"
                    onClick={() => setEditImageSlotCount((c) => Math.min(6, Math.max(editingImages.length + 1, c + 1)))}
                    className="mt-2.5 w-full py-2 px-3 border border-dashed border-brand-300 hover:border-brand-500 bg-brand-50/50 hover:bg-brand-50 text-brand-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]"
                  >
                    <span>+ Add More Image ({editingImages.length}/6)</span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">
                  Product Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Enter detailed product description, specifications, usage guidelines..."
                  value={editingProduct.description || ""}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none font-medium resize-y focus:border-brand-500 focus:bg-white transition-colors"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingProduct(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                <button
                  type="submit"
                  disabled={isSubmittingEditProduct}
                  className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmittingEditProduct ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Product Changes"
                  )}
                </button>
              </div>
            </form>
            </div>
          </div>
        );
      })()}

      {/* EDIT MODAL: CATEGORY hai ye  */}
      {editingCategory && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-navy-900 text-base">Edit Category</h3>
              <button onClick={() => setEditingCategory(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUpdateCategorySubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={editingCategory.name}
                  onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingCategory(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                <button type="submit" disabled={isSubmittingCat} className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                  {isSubmittingCat ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save Category"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL: REGION */}
      {editingRegion && (
        <div className="bc-fade-in fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bc-pop-in bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h3 className="font-bold text-navy-900 text-base">Edit District Region</h3>
              <button onClick={() => setEditingRegion(null)} className="text-slate-400 hover:text-navy-900 text-lg leading-none"><CloseIcon className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleUpdateRegionSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">District Name *</label>
                <input
                  type="text"
                  required
                  value={editingRegion.name}
                  onChange={(e) => setEditingRegion({ ...editingRegion, name: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-900 mb-1">Base Delivery Charge (₹)</label>
                <input
                  type="number"
                  value={editingRegion.baseDeliveryCharge}
                  onChange={(e) => setEditingRegion({ ...editingRegion, baseDeliveryCharge: e.target.value })}
                  className="w-full bg-slate-50 text-xs border border-slate-200 rounded-xl px-3 py-2.5 outline-none font-bold"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setEditingRegion(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                <button type="submit" disabled={isSubmittingRegion} className="px-5 py-2 text-xs font-bold text-white bg-brand-500 rounded-xl hover:bg-brand-600 shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer">
                  {isSubmittingRegion ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    "Save District Region"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}