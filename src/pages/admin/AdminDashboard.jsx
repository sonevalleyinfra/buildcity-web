import { useState, useEffect } from "react";
import { useAuth } from "../../context/AuthContext";
import { useAdmin } from "../../context/AdminContext";
import { useOrders } from "../../context/OrderContext";
import { useAlert } from "../../context/AlertContext";
import { useNotifications } from "../../context/NotificationContext";
import { formatShortId, formatDateTimeIST } from "../../utils/formatId";
import { cleanProductImage } from "../../utils/productImage";
import { orderQtyText } from "../../utils/tmtCart";
import { rupees } from "../../utils/priceDisplay";
import TmtRateSummary from "../../components/tmt/TmtRateSummary";
import LoadMoreButton from "../../components/LoadMoreButton";
import WalletSettingsTab from "./WalletSettingsTab";
import MasterProducts from "./MasterProducts";
import CategoriesTab from "./CategoriesTab";
import RegionsTab from "./RegionsTab";
import CouponsTab from "./CouponsTab";
import BannersTab from "./BannersTab";
import CustomersTab from "./CustomersTab";
import useSaveAction from "../../utils/useSaveAction";
import AdminShell from "./AdminShell";
import WaitingOrdersNotice from "../../components/WaitingOrdersNotice";
import { statusConfirm } from "../../utils/orderActions";
import {
  AlertIcon,
  PlusIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  ChevronRightIcon,
  CloseIcon,
  MegaphoneIcon,
  PinIcon,
  ReceiptIcon,
  RefreshIcon,
  RupeeIcon,
  StoreIcon,
  UsersIcon,
} from "../../components/ui/Icons";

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

// Admin yahan se DRs assign karta hai, Vendors approve/suspend karta hai, Master products manage karta hai, aur Categories/Regions configure karta hai.
const NOTIF_CATEGORIES = [
  { id: "offer", label: "Offer & Discounts", color: "border-emerald-300 bg-emerald-50 text-emerald-800" },
  { id: "price", label: "Price Drop / Rates", color: "border-blue-300 bg-blue-50 text-blue-800" },
  { id: "info", label: "General Announcement", color: "border-slate-300 bg-slate-50 text-slate-800" },
];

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
    regions = [],
    products = [],
    productsLoading,
    usersPage,
    ordersSummary: syncOrdersSummary,
    addDr,
    updateDr,
    removeDr,
    toggleDrActive,
    addVendor,
    updateVendor,
    setVendorStatus,
    removeVendor,
    updateListingApprovalStatus,
    updateOrderStatus,
    fetchCloudData,
    fetchWalletSettings,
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
  const [listingFilter, setListingFilter] = useState("ALL");
  const [vendorStatusTabFilter, setVendorStatusTabFilter] = useState("ALL");

  // Modals state (Naya DR, Vendor, Category, Region, Product add karne ke liye)
  const [showDrForm, setShowDrForm] = useState(false);
  const [showVendorForm, setShowVendorForm] = useState(false);

  // Modals state (Existing DR, Vendor, Product, Category, Region EDIT karne ke liye)
  const [editingDr, setEditingDr] = useState(null);
  const [editingVendor, setEditingVendor] = useState(null);

  // One save at a time; a failed one shows the server's message
  const { busy, run } = useSaveAction();
  const saveVendorStatus = (v, status) => run(`${status} ${v.id}`, () => setVendorStatus(v.id, status));
  const handleToggleVendorStatus = (v, status) => {
    if (status !== "SUSPENDED") return saveVendorStatus(v, status);
    showConfirm({
      title: "Suspend this vendor?",
      message: `${v.shopName} can't sign in and customers stop seeing its products until you approve it again.`,
      confirmText: "Suspend",
      onConfirm: () => saveVendorStatus(v, status),
    });
  };
  const reviewListing = (id, status) => run(`${status} ${id}`, () => updateListingApprovalStatus(id, status));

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

    // Cancelled, delivered and completed can't be undone
    const question = statusConfirm(nextSt);
    if (question) showConfirm({ ...question, onConfirm: execute });
    else execute();
  };

  // Forms
  const [drForm, setDrForm] = useState({ name: "", phone: "", regionId: "" });
  const [vendorForm, setVendorForm] = useState({ shopName: "", ownerName: "", phone: "", password: "", regionId: "", commissionRate: 10 });
  useEffect(() => {
    if (fetchWalletSettings) fetchWalletSettings();
  }, []);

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
  const [deletingNotifId, setDeletingNotifId] = useState(null);
  const [isClearingAllNotifs, setIsClearingAllNotifs] = useState(false);

  const handleSendBroadcast = (e) => {
    e.preventDefault();
    const notice = { title: notifTitle.trim(), message: notifMessage.trim(), type: notifCategory };
    if (!notice.title || !notice.message) {
      showAlert({ title: "Missing Information", message: "Please provide both a Title and Message for the broadcast.", type: "warning" });
      return;
    }
    const category = NOTIF_CATEGORIES.find((c) => c.id === notifCategory).label;
    showConfirm({
      title: "Send to every customer?",
      message: `${category}\n\n"${notice.title}"\n${notice.message}`,
      confirmText: "Send to everyone",
      cancelText: "Go back",
      onConfirm: async () => {
        if (!(await run("broadcast", () => sendBroadcastNotification(notice), "Not sent"))) return;
        setNotifTitle("");
        setNotifMessage("");
        showAlert({ title: "Sent", message: "Customers will see it in their BuildCity notifications the next time they open the app or website.", type: "success" });
      },
    });
  };

  const [isSubmittingVendor, setIsSubmittingVendor] = useState(false);
  const [isSubmittingEditVendor, setIsSubmittingEditVendor] = useState(false);
  const [deletingVendorId, setDeletingVendorId] = useState(null);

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
  const handleDeleteDr = (d) => showConfirm({
    title: "Delete District Representative?",
    message: `${d.name} (${d.phone}) will no longer be able to sign in as a DR.`,
    type: "error",
    confirmText: "Delete DR",
    onConfirm: async () => {
      if (await run(`delete ${d.id}`, () => removeDr(d.id), "Not deleted")) showAlert({ title: "DR deleted", message: `${d.name} is removed.`, type: "success" });
    },
  });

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

            <WaitingOrdersNotice orders={displayOrders} onOpen={() => setTab("Orders")} />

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
        {tab === "Users" && <CustomersTab />}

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
              <table className="admin-table w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                    <th className="whitespace-nowrap py-3 px-3">DR Representative</th>
                    <th className="whitespace-nowrap py-3 px-3">Assigned Mobile</th>
                    <th className="whitespace-nowrap py-3 px-3">Assigned District</th>
                    <th className="whitespace-nowrap py-3 px-3">Status</th>
                    <th className="whitespace-nowrap py-3 px-3">Onboarded Stats</th>
                    <th className="whitespace-nowrap py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                {productsLoading ? (
                  renderTableSkeleton(6)
                ) : (
                  <tbody className="divide-y divide-slate-100">
                    {drs.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/80 transition-colors duration-150">
                        <td className="py-3.5 px-3 font-bold text-navy-900">{d.name}</td>
                        <td className="py-3.5 px-3 font-semibold text-slate-700" data-label="Mobile">{d.phone}</td>
                        <td className="py-3.5 px-3" data-label="District">
                          <span className="bg-slate-100 text-slate-800 font-bold px-2.5 py-0.5 rounded text-[11px]">
                            {d.regionName}
                          </span>
                        </td>
                        <td className="py-3.5 px-3" data-label="Status">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${STATUS_STYLE[d.status]}`}>
                            {d.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-slate-600" data-label="Onboarded">
                          {d.vendorCount || 0} Vendors · {d.productCount || 0} Products
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setEditingDr({ ...d })}
                              className="text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              disabled={busy === d.id}
                              onClick={() => run(d.id, () => toggleDrActive(d))}
                              className={`min-w-[90px] text-xs font-semibold px-3 py-1.5 rounded-lg border active:scale-[0.98] transition-all duration-200 flex items-center justify-center gap-1.5 ${
                                busy === d.id
                                  ? "bg-slate-100 text-slate-500 border-slate-300 cursor-wait pointer-events-none"
                                  : d.status === "ACTIVE"
                                  ? "bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100 cursor-pointer"
                                  : "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 shadow-2xs cursor-pointer"
                              }`}
                            >
                              {busy === d.id ? (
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
                              disabled={busy === `delete ${d.id}`}
                              onClick={() => handleDeleteDr(d)}
                              className="text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-50 flex items-center gap-1"
                            >
                              {busy === `delete ${d.id}` ? (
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
                    <table className="admin-table w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/90 bg-slate-50/90 text-[11px] font-semibold text-slate-500">
                          <th className="whitespace-nowrap py-3 px-3">Shop Name</th>
                          <th className="whitespace-nowrap py-3 px-3">Owner & Mobile</th>
                          <th className="whitespace-nowrap py-3 px-3">District</th>
                          <th className="whitespace-nowrap py-3 px-3">Products Added</th>
                          <th className="whitespace-nowrap py-3 px-3">Status</th>
                          <th className="whitespace-nowrap py-3 px-3">Commission Rate</th>
                          <th className="whitespace-nowrap py-3 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      {productsLoading ? (
                        renderTableSkeleton(7)
                      ) : filteredVendors.length === 0 ? (
                        <tbody>
                          <tr>
                            <td data-empty colSpan={7} className="py-12 text-center text-slate-400 font-medium">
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
                          <td className="py-3.5 px-3 font-bold text-navy-900">{v.shopName}</td>
                          <td className="py-3.5 px-3" data-label="Owner">
                            <p className="font-semibold text-slate-800">{v.ownerName}</p>
                            <p className="text-[11px] text-slate-500">{v.phone}</p>
                          </td>
                          <td className="py-3.5 px-3" data-label="District">
                            <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px] font-semibold">
                              {v.regionName}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-navy-900" data-label="Products">
                            <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[11px]">
                              {vItemCount} Items
                            </span>
                          </td>
                          <td className="py-3.5 px-3" data-label="Status">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${STATUS_STYLE[v.status]}`}>
                              {v.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 font-bold text-navy-900" data-label="Commission">{v.commissionRate ?? 10}%</td>
                          <td className="py-3.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => setEditingVendor({ ...v })}
                                className="text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer"
                              >
                                Edit
                              </button>
                              {v.status !== "APPROVED" && (
                                <button
                                  disabled={busy !== null}
                                  onClick={() => handleToggleVendorStatus(v, "APPROVED")}
                                  className="text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-2.5 py-1.5 shadow-2xs active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1 min-w-[75px] justify-center"
                                >
                                  {busy === `APPROVED ${v.id}` ? (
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
                                  disabled={busy !== null}
                                  onClick={() => handleToggleVendorStatus(v, "SUSPENDED")}
                                  className="text-[11px] font-semibold border border-amber-300 text-amber-700 hover:bg-amber-50 rounded-lg px-2.5 py-1.5 active:scale-[0.98] transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1 min-w-[75px] justify-center"
                                >
                                  {busy === `SUSPENDED ${v.id}` ? (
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
        {tab === "Products" && <MasterProducts />}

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
                <table className="admin-table w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="whitespace-nowrap py-3 px-3">Vendor Shop</th>
                      <th className="whitespace-nowrap py-3 px-3">Product Name</th>
                      <th className="whitespace-nowrap py-3 px-3">Category & Brand</th>
                      <th className="whitespace-nowrap py-3 px-3">Selling Price</th>
                      <th className="whitespace-nowrap py-3 px-3">Stock Qty</th>
                      <th className="whitespace-nowrap py-3 px-3">Approval Status</th>
                      <th className="whitespace-nowrap py-3 px-3 text-right">Actions</th>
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
                          <td className="py-3.5 px-3 font-bold text-navy-900" data-label="Shop">
                            {p.vendorName || "Shree Cement Traders"}
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-slate-800">
                            <div className="flex items-center gap-2">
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
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-slate-600" data-label="Category">
                            {p.categoryName || "Category"} · {p.brand} ({p.grade})
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-navy-900" data-label="Price">
                            {p.tmt ? <TmtRateSummary tmt={p.tmt} /> : `₹${rupees(p.price)}`}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-slate-700" data-label="Stock">{p.stockQty} {p.unit || "units"}</td>
                          <td className="py-3.5 px-3" data-label="Status">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${stBadge}`}>
                              {st === "APPROVED" ? "APPROVED" : st === "REJECTED" ? "REJECTED" : "PENDING REVIEW"}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-2 xl:flex-col xl:items-end">
                              <button
                                disabled={busy !== null || st === "APPROVED"}
                                onClick={() => reviewListing(p.id, "APPROVED")}
                                className={`min-w-[100px] text-[11px] font-semibold px-3 py-1.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 select-none ${
                                  st === "APPROVED"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default opacity-90 pointer-events-none"
                                    : busy === `APPROVED ${p.id}`
                                    ? "bg-emerald-600 text-white cursor-wait pointer-events-none"
                                    : busy !== null
                                    ? "opacity-40 cursor-not-allowed bg-emerald-600 text-white"
                                    : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs active:scale-[0.98] cursor-pointer"
                                }`}
                              >
                                {busy === `APPROVED ${p.id}` ? (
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
                                disabled={busy !== null || st === "REJECTED"}
                                onClick={() => reviewListing(p.id, "REJECTED")}
                                className={`min-w-[95px] text-[11px] font-semibold px-3 py-1.5 rounded-xl transition-all duration-200 flex items-center justify-center gap-1.5 select-none ${
                                  st === "REJECTED"
                                    ? "bg-rose-50 text-rose-600 border border-rose-200 cursor-default opacity-90 pointer-events-none"
                                    : busy === `REJECTED ${p.id}`
                                    ? "bg-rose-100 text-rose-700 border border-rose-300 cursor-wait pointer-events-none"
                                    : busy !== null
                                    ? "opacity-40 cursor-not-allowed bg-white text-rose-600 border border-rose-200"
                                    : "bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 active:scale-[0.98] cursor-pointer"
                                }`}
                              >
                                {busy === `REJECTED ${p.id}` ? (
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
                <p className="text-xs text-slate-500">Every customer order across all districts. Change an order's status here.</p>
              </div>
            </div>

            <WaitingOrdersNotice orders={displayOrders} />

            {displayOrders.length === 0 ? (
              <div className="text-center py-12 text-xs text-slate-500 font-medium">
                No customer orders recorded in system yet.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="admin-table w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="whitespace-nowrap py-3 px-3">Order ID & Date</th>
                      <th className="whitespace-nowrap py-3 px-3">Customer Info</th>
                      <th className="whitespace-nowrap py-3 px-3">Delivery Address</th>
                      <th className="whitespace-nowrap py-3 px-3">Ordered Items & Vendor</th>
                      <th className="whitespace-nowrap py-3 px-3">Total Amount</th>
                      <th className="whitespace-nowrap py-3 px-3">Status & Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayOrders.map((o) => {
                      const displayAmt = Number(o.totalAmount || o.total || o.amount || 0);
                      const custName = o.customer?.name || o.customerName || "Verified Customer";
                      const custPhone = o.customer?.phone || o.customerPhone || "";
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
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className="font-mono font-medium text-navy-950 block text-xs">{formatShortId(o.id || o.orderNumber, "ORD")}</span>
                            <span className="text-[11px] text-slate-500">{dateStr}</span>
                          </td>
                          <td className="py-3.5 px-3" data-label="Customer">
                            <span className="font-bold text-navy-900 block">{custName}</span>
                            <span className="text-[11px] text-slate-500 font-semibold">{custPhone || "No phone"}</span>
                          </td>
                          <td className="py-3.5 px-3" data-label="Address">
                            <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                              <p className="font-bold text-navy-900 leading-snug whitespace-normal break-words">{streetAddr}</p>
                              <p className="text-[11px] text-slate-600 font-medium mt-0.5">{cityAddr} {pincodeAddr ? `- ${pincodeAddr}` : ""}</p>
                            </div>
                          </td>
                          <td className="py-3.5 px-3" data-label="Items">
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
                          <td className="py-3.5 px-3" data-label="Total">
                            <span className="font-semibold text-navy-900 text-sm">₹{displayAmt.toLocaleString("en-IN")}</span>
                            <span className="block text-[11px] font-medium text-slate-500">COD</span>
                            {o.couponCode && (
                              <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                                {o.couponCode} {Number(o.discountAmount) > 0 ? `(-₹${Number(o.discountAmount).toLocaleString("en-IN")})` : ""}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 admin-table-top" data-label="Status">
                            {(() => {
                              const stUpper = (o.status || "PENDING").toUpperCase();
                              const isLocked = stUpper === "COMPLETED";
                              const isUpdatingThis = updatingOrderStatusId === o.id;

                              return (
                                <div className="flex flex-wrap items-center gap-2">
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
        {tab === "Categories" && <CategoriesTab />}

        {/* REGIONS TAB */}
        {tab === "Regions" && <RegionsTab />}

        {/* COUPONS TAB */}
        {tab === "Coupons" && <CouponsTab />}

        {/* BANNERS TAB */}
        {tab === "Banners" && <BannersTab />}

        {/* NOTIFICATIONS BROADCAST TAB */}
        {tab === "Notifications" && (
          <div className="space-y-5 font-sans">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
              <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-5">
                <span className="h-10 w-10 shrink-0 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-center text-xl shadow-2xs">
                  <MegaphoneIcon className="h-[1em] w-[1em]" />
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-950 ">
                    Send a notification
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every customer sees it in their notifications in the app and on the website. It does not ring their phone.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSendBroadcast} className="space-y-4 max-w-2xl">
                <div>
                  <label className="block text-xs font-bold text-navy-900 mb-1.5">
                    Notification Category / Section *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {NOTIF_CATEGORIES.map((cat) => (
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
                  No active broadcast notifications sent yet. Use the form above to send the first one.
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

    </AdminShell>
  );
}